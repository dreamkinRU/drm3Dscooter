import * as THREE from 'three';

/** Длительность полёта камеры к детали, мс. */
export const FLIGHT_DURATION_MS = 800;

/** Smoothstep: монотонное сглаживание t ∈ [0, 1] с нулевой производной на концах. */
export function smoothstep(t: number): number {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * (3 - 2 * x);
}

export interface FocusPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/**
 * Конечная поза камеры для фокуса на детали: сохраняет текущее направление обзора
 * и отодвигает камеру от центра детали на расстояние, зависящее от размера детали.
 */
export function computeFocusPose(
  center: THREE.Vector3,
  size: THREE.Vector3,
  cameraPosition: THREE.Vector3,
  currentTarget: THREE.Vector3,
): FocusPose {
  const distance = Math.max(size.x, size.y, size.z) * 2.4 + 0.7;
  const direction = cameraPosition.clone().sub(currentTarget);
  if (direction.lengthSq() < 1e-6) direction.set(1, 0.7, 1);
  direction.normalize();
  return {
    position: center.clone().add(direction.multiplyScalar(distance)),
    target: center.clone(),
  };
}
