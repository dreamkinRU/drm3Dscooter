import * as THREE from 'three';

const UP_AXIS = new THREE.Vector3(0, 1, 0);

/** Базовая дистанция разведения деталей при factor = 1 (в единицах сцены, модель нормирована до ~1.6 м). */
export const EXPLODED_SPREAD = 0.55;

/** Режим направления разведения деталей взрыв-схемы. */
export type ExplodeMode = 'radial' | 'proportional' | 'vertical';

/** Ручные настройки взрыв-схемы (панель «Взрыв-схема»). */
export interface ExplodeSettings {
  mode: ExplodeMode;
  /** Множитель силы разведения (1 = 100%). */
  strength: number;
  /** Угол отлёта: поворот вектора разведения вокруг оси Y (градусы, 0 = от центра). */
  yawDeg?: number;
  /** Поворот деталей при разлёте вокруг их центра (градусы при factor=1). */
  spinDeg?: number;
  /** Длительность анимации разведения (мс). */
  durationMs?: number;
}

export const DEFAULT_EXPLODE_SETTINGS: ExplodeSettings = {
  mode: 'radial',
  strength: 1,
  yawDeg: 0,
  spinDeg: 0,
  durationMs: 600,
};

/**
 * Вектор смещения детали при взрыв-схеме:
 * - radial — от центра модели, нормализованное направление, длина factor * EXPLODED_SPREAD * strength;
 * - proportional — пропорционально вектору от центра модели (далёкие детали улетают дальше, центральные почти стоят);
 * - vertical — строго по оси Y: выше центра — вверх, ниже — вниз.
 * factor задаётся в [0, 1] и клампится.
 */
export function computeExplodeOffset(
  partCenter: THREE.Vector3,
  modelCenter: THREE.Vector3,
  factor: number,
  settings: ExplodeSettings = DEFAULT_EXPLODE_SETTINGS,
): THREE.Vector3 {
  const clamped = Math.min(Math.max(factor, 0), 1);
  const rawStrength = settings.strength;
  const strength = Number.isFinite(rawStrength)
    ? Math.min(Math.max(rawStrength as number, 0), 4)
    : 1;
  const delta = partCenter.clone().sub(modelCenter);
  // угол отлёта: поворачиваем вектор от центра вокруг Y на yawDeg
  const yaw = ((settings.yawDeg ?? 0) * Math.PI) / 180;
  if (yaw !== 0) delta.applyAxisAngle(UP_AXIS, yaw);
  if (settings.mode === 'proportional') {
    // без нормализации: половина размера модели ~ 0.8, поэтому коэффициент 1.2 для сопоставимости с radial
    return delta.multiplyScalar(clamped * 1.2 * strength);
  }
  const spread = clamped * EXPLODED_SPREAD * strength;
  if (settings.mode === 'vertical') {
    return new THREE.Vector3(0, delta.y >= 0 ? 1 : -1, 0).multiplyScalar(spread);
  }
  const dir = delta;
  if (dir.lengthSq() < 1e-8) dir.set(0, 1, 0);
  dir.normalize();
  return dir.multiplyScalar(spread);
}
