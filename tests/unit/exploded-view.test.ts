import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  computeExplodeOffset,
  DEFAULT_EXPLODE_SETTINGS,
  EXPLODED_SPREAD,
  type ExplodeSettings,
} from '../../src/exploded-view';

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

describe('computeExplodeOffset: режимы и сила', () => {
  const modelCenter = new THREE.Vector3(0, 0.5, 0);

  it('по умолчанию (без настроек) — radial, как раньше', () => {
    const offset = computeExplodeOffset(new THREE.Vector3(1, 0.5, 0), modelCenter, 1);
    expect(offset.length()).toBeCloseTo(EXPLODED_SPREAD, 5);
    expect(DEFAULT_EXPLODE_SETTINGS.mode).toBe('radial');
    expect(DEFAULT_EXPLODE_SETTINGS.strength).toBe(1);
    expect(DEFAULT_EXPLODE_SETTINGS.yawDeg).toBe(0);
    expect(DEFAULT_EXPLODE_SETTINGS.spinDeg).toBe(0);
    expect(DEFAULT_EXPLODE_SETTINGS.durationMs).toBe(600);
  });

  it('vertical: выше центра — вверх по Y, ниже — вниз, X/Z = 0', () => {
    const up = computeExplodeOffset(
      new THREE.Vector3(0.3, 1.2, -0.2),
      modelCenter,
      1,
      { mode: 'vertical', strength: 1 },
    );
    expect(up.x).toBe(0);
    expect(up.z).toBe(0);
    expect(up.y).toBeCloseTo(EXPLODED_SPREAD, 5);
    const down = computeExplodeOffset(
      new THREE.Vector3(0.3, 0.1, 0.2),
      modelCenter,
      1,
      { mode: 'vertical', strength: 1 },
    );
    expect(down.y).toBeCloseTo(-EXPLODED_SPREAD, 5);
  });

  it('proportional: смещение пропорционально расстоянию от центра (без нормализации)', () => {
    const near = computeExplodeOffset(new THREE.Vector3(0.1, 0.5, 0), modelCenter, 1, {
      mode: 'proportional',
      strength: 1,
    });
    const far = computeExplodeOffset(new THREE.Vector3(1, 0.5, 0), modelCenter, 1, {
      mode: 'proportional',
      strength: 1,
    });
    expect(near.x).toBeCloseTo(0.1 * 1.2, 5);
    expect(far.x).toBeCloseTo(1.2, 5);
    expect(far.length()).toBeGreaterThan(near.length() * 5);
  });

  it('strength масштабирует величину смещения во всех режимах', () => {
    const base: ExplodeSettings = { mode: 'radial', strength: 1 };
    const doubled: ExplodeSettings = { mode: 'radial', strength: 2 };
    const c = new THREE.Vector3(0.4, 1.0, 0.2);
    const a = computeExplodeOffset(c, modelCenter, 1, base);
    const b = computeExplodeOffset(c, modelCenter, 1, doubled);
    expect(b.length()).toBeCloseTo(a.length() * 2, 5);
    const v1 = computeExplodeOffset(c, modelCenter, 1, { mode: 'vertical', strength: 1 });
    const v2 = computeExplodeOffset(c, modelCenter, 1, { mode: 'vertical', strength: 0.5 });
    expect(v2.y).toBeCloseTo(v1.y * 0.5, 5);
  });

  it('factor клампится в [0,1] и в нестандартных режимах тоже', () => {
    const c = new THREE.Vector3(0.4, 1.0, 0.2);
    expect(computeExplodeOffset(c, modelCenter, 9, { mode: 'vertical', strength: 1 }).y).toBeCloseTo(
      EXPLODED_SPREAD,
      5,
    );
    expect(
      computeExplodeOffset(c, modelCenter, -1, { mode: 'proportional', strength: 1 }).length(),
    ).toBe(0);
  });
});

describe('computeExplodeOffset: угол отлёта (yawDeg)', () => {
  const modelCenter = new THREE.Vector3(0, 0.5, 0);

  it('yawDeg=90 поворачивает направление отлёта вокруг Y: +X -> -Z', () => {
    const offset = computeExplodeOffset(new THREE.Vector3(1, 0.5, 0), modelCenter, 1, {
      mode: 'radial',
      strength: 1,
      yawDeg: 90,
    });
    expect(offset.x).toBeCloseTo(0, 5);
    expect(offset.z).toBeCloseTo(-EXPLODED_SPREAD, 5);
    expect(offset.length()).toBeCloseTo(EXPLODED_SPREAD, 5);
  });

  it('yawDeg=0 — как раньше (без поворота)', () => {
    const a = computeExplodeOffset(new THREE.Vector3(1, 0.5, 0), modelCenter, 1, { mode: 'radial', strength: 1, yawDeg: 0 });
    const b = computeExplodeOffset(new THREE.Vector3(1, 0.5, 0), modelCenter, 1);
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.z).toBeCloseTo(b.z, 6);
  });
});
