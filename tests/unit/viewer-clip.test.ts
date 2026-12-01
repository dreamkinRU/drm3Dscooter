import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { computeGlobalClipPlanes, resolvePartClipPlane } from '../../src/viewer/clip';
import { computeClipConstant } from '../../src/clipping';

describe('computeGlobalClipPlanes', () => {
  const plane = () => new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const box = () => new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 1.6, 1));

  it('t<=0 или пустой bbox -> без плоскостей', () => {
    expect(computeGlobalClipPlanes(0, box(), plane())).toEqual([]);
    expect(computeGlobalClipPlanes(-1, box(), plane())).toEqual([]);
    expect(computeGlobalClipPlanes(0.5, new THREE.Box3(), plane())).toEqual([]);
  });

  it('t>0 -> одна плоскость с constant от bbox', () => {
    const p = plane();
    const out = computeGlobalClipPlanes(0.5, box(), p);
    expect(out).toHaveLength(1);
    expect(out[0]).toBe(p);
    expect(p.constant).toBeCloseTo(computeClipConstant(0.5, 0, 1.6), 10);
  });
});

describe('resolvePartClipPlane', () => {
  const bbox = new THREE.Box3(new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0.3, 0.8, 0.3));

  it('t<=0 или пустой bbox -> null', () => {
    expect(resolvePartClipPlane(0, bbox)).toBeNull();
    expect(resolvePartClipPlane(0.5, new THREE.Box3())).toBeNull();
  });

  it('t>0 -> новая плоскость с constant в пределах bbox', () => {
    const p = resolvePartClipPlane(1, bbox);
    expect(p).not.toBeNull();
    expect(p!.constant).toBeLessThan(0.2);
    const p2 = resolvePartClipPlane(0, bbox, p!);
    expect(p2).toBeNull();
  });

  it('переиспользует переданную плоскость', () => {
    const existing = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    const p = resolvePartClipPlane(0.5, bbox, existing);
    expect(p).toBe(existing);
    expect(existing.constant).toBeCloseTo(computeClipConstant(0.5, 0.2, 0.8), 10);
  });
});
