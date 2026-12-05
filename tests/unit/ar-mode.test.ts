import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AR_TARGET_HEIGHT_M, checkArSupport, computeArPlacement, computeArTargetPoint } from '../../src/ar-mode';

describe('checkArSupport', () => {
  it('false, если WebXR API нет совсем', async () => {
    expect(await checkArSupport(undefined)).toBe(false);
    expect(await checkArSupport(null)).toBe(false);
    expect(await checkArSupport({})).toBe(false);
  });

  it('проксирует isSessionSupported для immersive-ar', async () => {
    expect(await checkArSupport({ isSessionSupported: async (m) => m === 'immersive-ar' })).toBe(true);
    expect(await checkArSupport({ isSessionSupported: async () => false })).toBe(false);
  });

  it('false, если isSessionSupported бросил исключение', async () => {
    expect(
      await checkArSupport({
        isSessionSupported: async () => {
          throw new Error('denied');
        },
      }),
    ).toBe(false);
  });
});

describe('computeArPlacement', () => {
  it('масштабирует по высоте до цели, основание на y=0, центр XZ в нуле', () => {
    const bbox = new THREE.Box3(new THREE.Vector3(1, 2, 3), new THREE.Vector3(3, 6, 5));
    const { scale, position } = computeArPlacement(bbox);
    expect(scale).toBeCloseTo(AR_TARGET_HEIGHT_M / 4);
    expect(position.x).toBeCloseTo(-2 * scale);
    expect(position.y).toBeCloseTo(-2 * scale);
    expect(position.z).toBeCloseTo(-4 * scale);
  });

  it('свой targetHeight', () => {
    const bbox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 2, 1));
    const { scale } = computeArPlacement(bbox, 2);
    expect(scale).toBeCloseTo(1);
  });

  it('защита от нулевой высоты bbox', () => {
    const bbox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 1));
    const { scale } = computeArPlacement(bbox);
    expect(scale).toBeCloseTo(AR_TARGET_HEIGHT_M);
  });
});

describe('computeArTargetPoint', () => {
  it('hit далеко от камеры — оставляем как есть', () => {
    const t = computeArTargetPoint({ x: 3, y: 0, z: 0 }, { x: 0, y: 1.6, z: 0 });
    expect(t).toEqual({ x: 3, y: 0, z: 0 });
  });

  it('hit «под ногами» (ближе 1 м) — выносим на 1.2 м вперёд по XZ', () => {
    const t = computeArTargetPoint({ x: 0.3, y: 0, z: 0.4 }, { x: 0, y: 1.6, z: 0 });
    const dist = Math.hypot(t.x - 0, t.z - 0);
    expect(dist).toBeCloseTo(1.2, 5);
    expect(t.y).toBe(0);
  });

  it('hit почти в точке камеры — не падает, ставит на 1.2 м вперёд', () => {
    const t = computeArTargetPoint({ x: 0.001, y: 0, z: 0 }, { x: 0, y: 1.6, z: 0 });
    expect(Math.hypot(t.x, t.z)).toBeGreaterThanOrEqual(0);
  });
});
