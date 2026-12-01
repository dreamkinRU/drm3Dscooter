import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { classifyPartByPosition, POSITIONAL_MAX_SHARE } from '../../src/part-position';

// модель 2x2x2: min (0,0,0), max (2,2,2)
const modelBox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(2, 2, 2));

function partBoxAt(cx: number, cy: number, cz: number, half = 0.1): THREE.Box3 {
  return new THREE.Box3(
    new THREE.Vector3(cx - half, cy - half, cz - half),
    new THREE.Vector3(cx + half, cy + half, cz + half),
  );
}

describe('classifyPartByPosition', () => {
  it('верх модели -> handlebar', () => {
    expect(classifyPartByPosition(partBoxAt(1, 1.9, 1), modelBox)).toBe('handlebar');
  });
  it('верхняя середина -> stem', () => {
    expect(classifyPartByPosition(partBoxAt(1, 1.3, 1), modelBox)).toBe('stem');
  });
  it('низ спереди (+Z) -> front_wheel', () => {
    expect(classifyPartByPosition(partBoxAt(1, 0.2, 1.8), modelBox)).toBe('front_wheel');
  });
  it('низ сзади -> rear_wheel', () => {
    expect(classifyPartByPosition(partBoxAt(1, 0.2, 0.2), modelBox)).toBe('rear_wheel');
  });
  it('низ в середине -> deck', () => {
    expect(classifyPartByPosition(partBoxAt(1, 0.2, 1), modelBox)).toBe('deck');
  });
  it('середина спереди -> front_light', () => {
    expect(classifyPartByPosition(partBoxAt(1, 0.8, 1.8), modelBox)).toBe('front_light');
  });
  it('середина сзади -> rear_fender', () => {
    expect(classifyPartByPosition(partBoxAt(1, 0.8, 0.2), modelBox)).toBe('rear_fender');
  });
  it('середина в центре -> battery_pack', () => {
    expect(classifyPartByPosition(partBoxAt(1, 0.8, 1), modelBox)).toBe('battery_pack');
  });
  it('деталь размером с модель (корпус) -> null', () => {
    const big = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(2, 2, 2));
    expect(classifyPartByPosition(big, modelBox)).toBeNull();
    const almostBig = new THREE.Box3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(2 * POSITIONAL_MAX_SHARE + 0.01, 2, 2),
    );
    expect(classifyPartByPosition(almostBig, modelBox)).toBeNull();
  });
  it('вырожденная модель (нулевой размер) -> null', () => {
    const zero = new THREE.Box3(new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1));
    expect(classifyPartByPosition(partBoxAt(1, 1, 1), zero)).toBeNull();
  });
  it('плоская модель (нулевая глубина) не падает', () => {
    const flat = new THREE.Box3(new THREE.Vector3(0, 0, 1), new THREE.Vector3(2, 2, 1));
    expect(classifyPartByPosition(partBoxAt(1, 1.9, 1), flat)).toBe('handlebar');
  });
});
