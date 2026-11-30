import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ensureVertexNormals, setDoubleSided } from '../../src/model-prepare';

function makeMesh(withNormals: boolean): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3),
  );
  if (withNormals) {
    geometry.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3),
    );
  }
  return new THREE.Mesh(geometry, new THREE.MeshPhongMaterial());
}

describe('ensureVertexNormals', () => {
  it('вычисляет нормали, если атрибута нет (OBJ без vn)', () => {
    const root = new THREE.Group();
    const mesh = makeMesh(false);
    root.add(mesh);
    ensureVertexNormals(root);
    const normal = mesh.geometry.getAttribute('normal');
    expect(normal).toBeTruthy();
    expect(normal!.count).toBe(3);
    // нормаль треугольника в плоскости XY — ось Z
    expect(normal!.getZ(0)).toBeCloseTo(1, 5);
  });

  it('не затирает существующие нормали', () => {
    const root = new THREE.Group();
    const mesh = makeMesh(true);
    root.add(mesh);
    ensureVertexNormals(root);
    const normal = mesh.geometry.getAttribute('normal');
    expect(normal!.getX(2)).toBe(0);
    expect(normal!.getZ(2)).toBe(1);
  });
});

describe('setDoubleSided', () => {
  it('ставит DoubleSide всем материалам мешей, включая массивы', () => {
    const root = new THREE.Group();
    const single = makeMesh(true);
    const multi = new THREE.Mesh(
      makeMesh(true).geometry,
      [new THREE.MeshPhongMaterial(), new THREE.MeshPhongMaterial()],
    );
    root.add(single, multi);
    setDoubleSided(root);
    expect((single.material as THREE.Material).side).toBe(THREE.DoubleSide);
    for (const m of multi.material as THREE.Material[]) {
      expect(m.side).toBe(THREE.DoubleSide);
    }
  });
});
