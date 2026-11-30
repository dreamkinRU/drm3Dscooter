import * as THREE from 'three';

/** Дистанция разведения деталей при factor = 1 (в единицах модели). */
export const EXPLODED_SPREAD = 0.55;

/**
 * Вектор смещения детали при взрыв-схеме: направление от центра модели к центру детали,
 * нормированное, умноженное на factor * EXPLODED_SPREAD. factor зажат в [0, 1].
 */
export function computeExplodeOffset(
  partCenter: THREE.Vector3,
  modelCenter: THREE.Vector3,
  factor: number,
): THREE.Vector3 {
  const dir = partCenter.clone().sub(modelCenter);
  if (dir.lengthSq() < 1e-8) dir.set(0, 1, 0);
  dir.normalize();
  const clamped = Math.min(Math.max(factor, 0), 1);
  return dir.multiplyScalar(clamped * EXPLODED_SPREAD);
}
