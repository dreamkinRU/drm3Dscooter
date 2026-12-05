import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { sanitizeAnchorOverrides } from '../../src/viewer/hotspots';
import type { RegisteredPart } from '../../src/viewer/types';

function makePart(min: [number, number, number], max: [number, number, number]): RegisteredPart {
  return {
    id: 'p1',
    name: 'Деталь',
    meshes: [],
    center: new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)).getCenter(new THREE.Vector3()),
    bbox: new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)),
    baseCenter: new THREE.Vector3(),
    baseBBox: new THREE.Box3(),
  } as unknown as RegisteredPart;
}

describe('sanitizeAnchorOverrides', () => {
  const parts = new Map<string, RegisteredPart>([['p1', makePart([-0.5, 0, -0.5], [0.5, 1, 0.5])]]);

  it('сохраняет валидную привязку рядом с деталью', () => {
    const { kept, dropped } = sanitizeAnchorOverrides({ p1: [0.2, 1.05, 0.1] }, parts);
    expect(dropped).toBe(0);
    expect(kept.p1).toEqual([0.2, 1.05, 0.1]);
  });

  it('отбрасывает мусорную привязку в чужом масштабе (метры вместо см и т.п.)', () => {
    const { kept, dropped } = sanitizeAnchorOverrides({ p1: [1200, 800, -450] }, parts);
    expect(dropped).toBe(1);
    expect(kept.p1).toBeUndefined();
  });

  it('отбрасывает невалидные значения (NaN, не тройка)', () => {
    const { dropped } = sanitizeAnchorOverrides(
      { p1: [NaN, 0, 0], p2: [1, 2] as unknown as [number, number, number] },
      parts,
    );
    expect(dropped).toBe(2);
  });

  it('при пустой карте деталей не дропает валидные finite-значения', () => {
    const { kept, dropped } = sanitizeAnchorOverrides({ pX: [10, 20, 30] }, new Map());
    expect(dropped).toBe(0);
    expect(kept.pX).toEqual([10, 20, 30]);
  });
});
