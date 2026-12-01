import * as THREE from 'three';
import {
  computeExplodeOffset,
  DEFAULT_EXPLODE_SETTINGS,
  type ExplodeMode,
  type ExplodeSettings,
} from '../exploded-view';
import { smoothstep } from '../camera-flight';
import type { PartExplodeOverride } from './types';
import type { Viewer } from './index';

/** Нормализует настройки взрыв-схемы: mode валиден, strength конечен, углы/длительность зажаты. */
export function normalizeExplodeSettings(next: ExplodeSettings): ExplodeSettings {
  if (next.mode !== 'radial' && next.mode !== 'proportional' && next.mode !== 'vertical') {
    next.mode = 'radial';
  }
  if (!Number.isFinite(next.strength)) next.strength = DEFAULT_EXPLODE_SETTINGS.strength;
  next.yawDeg = Math.min(Math.max(next.yawDeg ?? DEFAULT_EXPLODE_SETTINGS.yawDeg ?? 0, -180), 180);
  next.spinDeg = Math.min(Math.max(next.spinDeg ?? DEFAULT_EXPLODE_SETTINGS.spinDeg ?? 0, 0), 360);
  next.durationMs = Math.min(
    Math.max(next.durationMs ?? DEFAULT_EXPLODE_SETTINGS.durationMs ?? 600, 50),
    5000,
  );
  return next;
}

/** Слияние общих настроек с пер-детальным override: strength перемножается. */
export function mergeExplodeSettings(
  base: ExplodeSettings,
  override: PartExplodeOverride | undefined,
): ExplodeSettings {
  if (!override) return base;
  const out: ExplodeSettings = { ...base };
  let changed = false;
  if (Number.isFinite(override.strength)) {
    out.strength = base.strength * (override.strength as number);
    changed = true;
  }
  if (override.mode === 'radial' || override.mode === 'proportional' || override.mode === 'vertical') {
    out.mode = override.mode;
    changed = true;
  }
  if (Number.isFinite(override.yawDeg)) {
    out.yawDeg = override.yawDeg;
    changed = true;
  }
  if (Number.isFinite(override.spinDeg)) {
    out.spinDeg = override.spinDeg;
    changed = true;
  }
  if (Number.isFinite(override.durationMs)) {
    out.durationMs = override.durationMs;
    changed = true;
  }
  return changed ? normalizeExplodeSettings(out) : base;
}

/** Взрыв-схема: плавное разведение деталей (0..1) и per-part override силы. */
export class ExplodeModule {
  constructor(private readonly v: Viewer) {}

  /** Взрыв-схема: целевое значение 0..1, плавно доводится в rAF-цикле за ~600 мс (time-based, не зависит от FPS). */
  setExploded(target: number): void {
    const s = this.v.state;
    const clamped = Math.min(Math.max(target, 0), 1);
    if (clamped === s.explodedTarget) return;
    s.explodedFrom = s.exploded;
    s.explodedTarget = clamped;
    s.explodedStart = performance.now();
    this.v.requestRender();
  }

  advanceExplosion(now: number): void {
    const s = this.v.state;
    const duration = Math.max(50, s.explodeSettings.durationMs || 600);
    const t = smoothstep((now - s.explodedStart) / duration);
    s.exploded = s.explodedFrom + (s.explodedTarget - s.explodedFrom) * t;
    if (t >= 1) s.exploded = s.explodedTarget;
    this.applyExploded(now);
    this.v.requestRender();
  }

  getExploded(): number {
    return this.v.state.exploded;
  }

  /** Ручные настройки взрыв-схемы: режим направления и множитель силы (применяются сразу). */
  setExplodeSettings(settings: Partial<ExplodeSettings>): void {
    const s = this.v.state;
    const next: ExplodeSettings = normalizeExplodeSettings({ ...s.explodeSettings, ...settings });
    s.explodeSettings = next;
    this.applyExploded();
    this.v.requestRender();
  }

  getExplodeSettings(): ExplodeSettings {
    return { ...this.v.state.explodeSettings };
  }

  /** Текущий утверждённый режим взрыв-схемы (для UI/tests). */
  getExplodeMode(): ExplodeMode {
    return this.v.state.explodeSettings.mode;
  }

  /** Разводит все меши от центра модели на exploded * EXPLODED_SPREAD и обновляет хотспоты. */
  applyExploded(now: number = performance.now()): void {
    const s = this.v.state;
    // двигаем ВСЕ меши: детали целиком (если распознаны) и каждый нераспознанный меш сам по себе
    for (const mesh of s.allMeshes) {
      const partId = mesh.userData.partId as string | undefined;
      const part = partId ? s.parts.get(partId) : undefined;
      const center = part
        ? part.baseCenter
        : (mesh.userData.baseCenter as THREE.Vector3 | undefined);
      if (!center) continue;
      const eff = this.effectiveExplodeSettings(partId);
      const factor = this.factorFor(partId, now);
      const offset = computeExplodeOffset(center, s.modelCenter, factor, eff);
      const base = mesh.userData.basePosition as THREE.Vector3 | undefined;
      if (base) mesh.position.copy(base).add(offset);
      const baseRot = mesh.userData.baseRotation as THREE.Euler | undefined;
      if (baseRot) {
        const spin = ((eff.spinDeg ?? 0) * Math.PI) / 180 * factor;
        mesh.rotation.set(baseRot.x + spin, baseRot.y + spin, baseRot.z + spin);
      }
    }
    for (const [partId, part] of s.parts) {
      const eff = this.effectiveExplodeSettings(partId);
      const offset = computeExplodeOffset(
        part.baseCenter,
        s.modelCenter,
        this.factorFor(partId, now),
        eff,
      );
      // bbox и center просто сдвигаем на offset — O(1) на деталь, без обхода каждого кадра
      part.bbox.min.copy(part.baseBBox.min).add(offset);
      part.bbox.max.copy(part.baseBBox.max).add(offset);
      part.center.copy(part.baseCenter).add(offset);
    }
    for (const hotspot of s.hotspots) {
      const part = s.parts.get(hotspot.partId);
      if (!part) continue;
      const override = s.anchorOverrides.get(hotspot.partId);
      if (override) hotspot.anchor.copy(override);
      else hotspot.anchor.set(part.center.x, part.bbox.max.y + 0.06, part.center.z);
    }
    this.v.clip.applyClipPlanes();
  }

  /** Per-детальный коэффициент анимации взрыва: у детали может быть своя длительность (durationMs). */
  private factorFor(partId: string | undefined, now: number): number {
    const s = this.v.state;
    if (!partId) return s.exploded;
    const eff = this.effectiveExplodeSettings(partId);
    const globalDur = Math.max(50, s.explodeSettings.durationMs ?? 600);
    const dur = Math.max(50, eff.durationMs ?? globalDur);
    const t = smoothstep((now - s.explodedStart) / dur);
    return s.explodedFrom + (s.explodedTarget - s.explodedFrom) * t;
  }
  /** Общие настройки взрыва + per-детальный множитель силы. */
  private effectiveExplodeSettings(partId: string | undefined): ExplodeSettings {
    if (!partId) return this.v.state.explodeSettings;
    return mergeExplodeSettings(this.v.state.explodeSettings, this.v.state.partExplodeOverrides.get(partId));
  }

  setPartExplodeOverride(partId: string, patch: PartExplodeOverride): void {
    const s = this.v.state;
    const prev = s.partExplodeOverrides.get(partId) ?? {};
    const next: PartExplodeOverride = { ...prev };
    for (const [k, val] of Object.entries(patch)) {
      if (val !== undefined) (next as Record<string, unknown>)[k] = val;
    }
    s.partExplodeOverrides.set(partId, next);
    this.applyExploded();
    this.v.requestRender();
  }

  getPartExplodeOverrides(): Record<string, PartExplodeOverride> {
    const out: Record<string, PartExplodeOverride> = {};
    for (const [k, v] of this.v.state.partExplodeOverrides) out[k] = { ...v };
    return out;
  }

  setPartExplodeOverrides(overrides: Record<string, PartExplodeOverride>): void {
    const s = this.v.state;
    s.partExplodeOverrides.clear();
    for (const [k, v] of Object.entries(overrides)) {
      if (v && Object.keys(v).length > 0) s.partExplodeOverrides.set(k, { ...v });
    }
    this.applyExploded();
    this.v.requestRender();
  }
}
