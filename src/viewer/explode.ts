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
  if (!override || !Number.isFinite(override.strength)) return base;
  return { ...base, strength: base.strength * (override.strength ?? 1) };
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
    this.applyExploded();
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
  applyExploded(): void {
    const s = this.v.state;
    // двигаем ВСЕ меши: детали целиком (если распознаны) и каждый нераспознанный меш сам по себе
    for (const mesh of s.allMeshes) {
      const partId = mesh.userData.partId as string | undefined;
      const part = partId ? s.parts.get(partId) : undefined;
      const center = part
        ? part.baseCenter
        : (mesh.userData.baseCenter as THREE.Vector3 | undefined);
      if (!center) continue;
      const offset = computeExplodeOffset(center, s.modelCenter, s.exploded, this.effectiveExplodeSettings(partId));
      const base = mesh.userData.basePosition as THREE.Vector3 | undefined;
      if (base) mesh.position.copy(base).add(offset);
      const baseRot = mesh.userData.baseRotation as THREE.Euler | undefined;
      if (baseRot) {
        const spin = ((s.explodeSettings.spinDeg ?? 0) * Math.PI) / 180 * s.exploded;
        mesh.rotation.set(baseRot.x + spin, baseRot.y + spin, baseRot.z + spin);
      }
    }
    for (const [partId, part] of s.parts) {
      const offset = computeExplodeOffset(
        part.baseCenter,
        s.modelCenter,
        s.exploded,
        this.effectiveExplodeSettings(partId),
      );
      // bbox и center просто сдвигаем на offset — O(1) на деталь, без обхода każдого кадра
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

  /** Общие настройки взрыва + per-детальный множитель силы. */
  private effectiveExplodeSettings(partId: string | undefined): ExplodeSettings {
    if (!partId) return this.v.state.explodeSettings;
    return mergeExplodeSettings(this.v.state.explodeSettings, this.v.state.partExplodeOverrides.get(partId));
  }

  setPartExplodeOverride(partId: string, patch: PartExplodeOverride): void {
    const s = this.v.state;
    const prev = s.partExplodeOverrides.get(partId) ?? {};
    s.partExplodeOverrides.set(partId, { ...prev, ...patch });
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
      if (v && Number.isFinite(v.strength)) s.partExplodeOverrides.set(k, { strength: v.strength });
    }
    this.applyExploded();
    this.v.requestRender();
  }
}
