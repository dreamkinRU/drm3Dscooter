import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { computeExplodeOffset, EXPLODED_SPREAD } from '../../src/exploded-view';

describe('computeExplodeOffset', () => {
  const modelCenter = new THREE.Vector3(0, 0.5, 0);

  it('factor = 0 -> нулевое смещение', () => {
    const offset = computeExplodeOffset(new THREE.Vector3(1, 1, 0), modelCenter, 0);
    expect(offset.length()).toBe(0);
  });

  it('factor = 1 -> длина EXPLODED_SPREAD в направлении от центра модели', () => {
    const partCenter = new THREE.Vector3(1, 0.5, 0);
    const offset = computeExplodeOffset(partCenter, modelCenter, 1);
    expect(offset.length()).toBeCloseTo(EXPLODED_SPREAD, 5);
    expect(offset.x).toBeGreaterThan(0);
    expect(offset.y).toBeCloseTo(0, 5);
  });

  it('factor зажимается в [0, 1]', () => {
    const over = computeExplodeOffset(new THREE.Vector3(0, 2, 0), modelCenter, 5);
    expect(over.length()).toBeCloseTo(EXPLODED_SPREAD, 5);
    const under = computeExplodeOffset(new THREE.Vector3(0, 2, 0), modelCenter, -3);
    expect(under.length()).toBe(0);
  });

  it('вырожденный случай (центр детали = центру модели) -> вверх, без NaN', () => {
    const offset = computeExplodeOffset(modelCenter.clone(), modelCenter, 1);
    expect(offset.y).toBeCloseTo(EXPLODED_SPREAD, 5);
    for (const v of [offset.x, offset.y, offset.z]) expect(Number.isFinite(v)).toBe(true);
  });

  it('не мутирует входные векторы', () => {
    const partCenter = new THREE.Vector3(1, 2, 3);
    computeExplodeOffset(partCenter, modelCenter, 0.5);
    expect(partCenter.equals(new THREE.Vector3(1, 2, 3))).toBe(true);
    expect(modelCenter.equals(new THREE.Vector3(0, 0.5, 0))).toBe(true);
  });
});
