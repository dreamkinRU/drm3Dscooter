import * as THREE from 'three';

/**
 * Если деталь не определилась по именам, пробуем определить её по положению в модели
 * (эвристика, «фронт» модели = +Z, как смотрит камера по умолчанию).
 * Деталь, покрывающая почти всю модель (корпус/оболочка), позицией не определяется — null.
 */
export const POSITIONAL_MAX_SHARE = 0.55;

export function classifyPartByPosition(
  partBox: THREE.Box3,
  modelBox: THREE.Box3,
): string | null {
  const partSize = partBox.getSize(new THREE.Vector3());
  const modelSize = modelBox.getSize(new THREE.Vector3());
  const modelMax = Math.max(modelSize.x, modelSize.y, modelSize.z);
  if (modelMax <= 1e-6) return null;
  if (Math.max(partSize.x, partSize.y, partSize.z) > POSITIONAL_MAX_SHARE * modelMax) return null;

  const partCenter = partBox.getCenter(new THREE.Vector3());
  const ny = modelSize.y > 1e-6 ? (partCenter.y - modelBox.min.y) / modelSize.y : 0.5;
  const nz = modelSize.z > 1e-6 ? (partCenter.z - modelBox.min.z) / modelSize.z : 0.5;

  if (ny > 0.8) return 'handlebar';
  if (ny > 0.55) return 'stem';
  if (ny < 0.32) {
    if (nz > 0.62) return 'front_wheel';
    if (nz < 0.38) return 'rear_wheel';
    return 'deck';
  }
  if (nz > 0.62) return 'front_light';
  if (nz < 0.38) return 'rear_fender';
  return 'battery_pack';
}
