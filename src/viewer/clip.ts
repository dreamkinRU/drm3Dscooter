import * as THREE from 'three';
import { computeClipConstant } from '../clipping';
import type { Viewer } from './index';

/**
 * Глобальная clipping-плоскость (сверху вниз) для t=0 ничего не режет,
 * t=1 — отрезана вся модель. Возвращает [plane] либо []; plane переиспользуется.
 */
export function computeGlobalClipPlanes(clipT: number, modelBox: THREE.Box3, plane: THREE.Plane): THREE.Plane[] {
  if (clipT <= 0 || modelBox.isEmpty()) return [];
  plane.constant = computeClipConstant(clipT, modelBox.min.y, modelBox.max.y);
  return [plane];
}

/** Per-part плоскость секущей: null когда секция выключена (t<=0) или bbox пустой. */
export function resolvePartClipPlane(t: number, bbox: THREE.Box3, plane?: THREE.Plane): THREE.Plane | null {
  if (t <= 0 || bbox.isEmpty()) return null;
  const p = plane ?? new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  p.constant = computeClipConstant(t, bbox.min.y, bbox.max.y);
  return p;
}

/** Сечение модели: глобальная plane + per-part плоскости для отдельных деталей. */
export class ClipModule {
  constructor(private readonly v: Viewer) {}

  /**
   * Сечение модели горизонтальной плоскостью сверху вниз: t=0 — выключено,
   * t=1 — отрезана вся модель. Глобальная clipping-плоскость режет все материалы.
   */
  setClipping(t: number): void {
    const s = this.v.state;
    s.clipT = Math.min(Math.max(t, 0), 1);
    this.applyClipPlanes();
  }

  getClipping(): number {
    return this.v.state.clipT;
  }

  /**
   * Общий срез (глобальная plane) + per-part доп. плоскости: материалы деталей
   * кланируются в registerParts, поэтому каждая деталь может иметь свою плоскость
   * (локальные planes суммируются с глобальной).
   */
  applyClipPlanes(): void {
    const s = this.v.state;
    this.v.renderer.clippingPlanes = computeGlobalClipPlanes(s.clipT, s.modelBox, s.clipPlane);
    for (const [partId, part] of s.parts) {
      const t = s.clipPartOverrides.get(partId) ?? 0;
      const plane = resolvePartClipPlane(t, part.bbox, s.clipPartPlanes.get(partId) ?? undefined);
      if (plane) s.clipPartPlanes.set(partId, plane);
      const planes = plane ? [plane] : null;
      for (const mesh of part.meshes) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of mats) material.clippingPlanes = planes;
      }
    }
    this.v.requestRender();
  }

  /** Срез только для одной детали: t 0..1 повышает bbox детали. */
  setPartClipOverride(partId: string, t: number): void {
    this.v.state.clipPartOverrides.set(partId, Math.min(Math.max(t, 0), 1));
    this.applyClipPlanes();
  }

  getPartClipOverrides(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [k, v] of this.v.state.clipPartOverrides) out[k] = v;
    return out;
  }

  setPartClipOverrides(overrides: Record<string, number>): void {
    const s = this.v.state;
    s.clipPartOverrides.clear();
    for (const [k, v] of Object.entries(overrides)) {
      if (Number.isFinite(v)) s.clipPartOverrides.set(k, Math.min(Math.max(v, 0), 1));
    }
    this.applyClipPlanes();
  }
}
