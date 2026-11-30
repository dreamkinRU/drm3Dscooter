import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { computeFocusPose, FLIGHT_DURATION_MS, smoothstep } from '../../src/camera-flight';

describe('smoothstep', () => {
  it('на концах даёт 0 и 1', () => {
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(1)).toBe(1);
  });

  it('в середине равна 0.5 и монотонна', () => {
    expect(smoothstep(0.5)).toBeCloseTo(0.5);
    expect(smoothstep(0.25)).toBeLessThan(smoothstep(0.5));
    expect(smoothstep(0.5)).toBeLessThan(smoothstep(0.75));
  });

  it('ограничивает t за пределами [0, 1]', () => {
    expect(smoothstep(-0.5)).toBe(0);
    expect(smoothstep(1.5)).toBe(1);
  });
});

describe('computeFocusPose', () => {
  const center = new THREE.Vector3(1, 2, 3);
  const size = new THREE.Vector3(0.5, 0.2, 1);
  const distance = Math.max(size.x, size.y, size.z) * 2.4 + 0.7;

  it('target совпадает с центром детали', () => {
    const pose = computeFocusPose(
      center,
      size,
      new THREE.Vector3(5, 5, 5),
      new THREE.Vector3(0, 0, 0),
    );
    expect(pose.target.equals(center)).toBe(true);
  });

  it('камера сохраняет направление обзора и отодвигается от центра на расстояние от размера детали', () => {
    const cameraPosition = new THREE.Vector3(3, 2, 3);
    const currentTarget = new THREE.Vector3(1, 2, 3);
    const pose = computeFocusPose(center, size, cameraPosition, currentTarget);

    expect(pose.position.distanceTo(center)).toBeCloseTo(distance, 5);
    const expected = center
      .clone()
      .add(cameraPosition.clone().sub(currentTarget).normalize().multiplyScalar(distance));
    expect(pose.position.distanceTo(expected)).toBeLessThan(1e-6);
  });

  it('вырожденный случай (камера в точке target) использует запасное направление без NaN', () => {
    const pose = computeFocusPose(center, size, center.clone(), center.clone());
    expect(pose.position.distanceTo(center)).toBeCloseTo(distance, 5);
    for (const v of [pose.position.x, pose.position.y, pose.position.z]) {
      expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('не мутирует входные векторы', () => {
    const cameraPosition = new THREE.Vector3(3, 2, 3);
    const currentTarget = new THREE.Vector3(1, 2, 3);
    const centerCopy = center.clone();
    computeFocusPose(center, size, cameraPosition, currentTarget);
    expect(center.equals(centerCopy)).toBe(true);
    expect(cameraPosition.equals(new THREE.Vector3(3, 2, 3))).toBe(true);
    expect(currentTarget.equals(new THREE.Vector3(1, 2, 3))).toBe(true);
  });
});

describe('FLIGHT_DURATION_MS', () => {
  it('положительная длительность анимации', () => {
    expect(FLIGHT_DURATION_MS).toBeGreaterThan(0);
  });
});
