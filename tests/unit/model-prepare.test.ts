import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  ensureVertexNormals,
  liftBlackMaterials,
  normalizeModelScale,
  setDoubleSided,
  splitByMaterial,
  TARGET_MAX_SIZE,
  tightMeshBox,
} from '../../src/model-prepare';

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

describe('normalizeModelScale', () => {
  function meshAt(scale: number): THREE.Group {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, scale, 0, 0, 0, scale, 0], 3));
    const root = new THREE.Group();
    root.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()));
    return root;
  }

  it('уменьшает FBX в сантиметрах (122 ед.) до целевого размера', () => {
    const root = meshAt(122);
    normalizeModelScale(root);
    const bbox = new THREE.Box3().setFromObject(root);
    const size = bbox.getSize(new THREE.Vector3());
    expect(Math.max(size.x, size.y, size.z)).toBeCloseTo(TARGET_MAX_SIZE, 5);
  });

  it('не трогает модель нормального масштаба (1.5 м)', () => {
    const root = meshAt(1.5);
    normalizeModelScale(root);
    expect(root.scale.x).toBe(1);
  });
});

describe('splitByMaterial', () => {
  it('режет меш с массивом материалов на дочерние по materialIndex с именем материала', () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1], 3),
    );
    geometry.setIndex([0, 1, 2, 3, 4, 5]);
    geometry.addGroup(0, 3, 0);
    geometry.addGroup(3, 3, 1);
    const red = new THREE.MeshPhongMaterial();
    red.name = 'Red Light';
    const white = new THREE.MeshPhongMaterial();
    white.name = 'Light White';
    const mesh = new THREE.Mesh(geometry, [red, white]);
    mesh.name = 'Scooter';
    const root = new THREE.Group();
    root.add(mesh);

    splitByMaterial(root);

    const meshes: THREE.Mesh[] = [];
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    expect(meshes.length).toBe(2);
    expect(meshes.map((m) => m.name).sort()).toEqual(['Scooter Light White', 'Scooter Red Light']);
    const redChild = meshes.find((m) => m.name === 'Scooter Red Light')!;
    expect((redChild.material as THREE.Material).name).toBe('Red Light');
    expect(redChild.geometry.getIndex()!.count).toBe(3);
    // атрибуты шарятся с исходной геометрией
    expect(redChild.geometry.getAttribute('position')).toBe(geometry.getAttribute('position'));
  });

  it('не трогает меш с одним материалом', () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    const mesh = new THREE.Mesh(geometry, new THREE.MeshPhongMaterial());
    const root = new THREE.Group();
    root.add(mesh);
    splitByMaterial(root);
    expect(root.children[0]).toBe(mesh);
  });
});

describe('liftBlackMaterials', () => {
  it('поднимает чёрный diffuse без map до тёмно-серого', () => {
    const black = new THREE.MeshPhongMaterial();
    black.color.setHex(0x000000);
    const mesh = new THREE.Mesh(makeMesh(true).geometry, black);
    const root = new THREE.Group();
    root.add(mesh);
    liftBlackMaterials(root);
    expect(black.color.getHex()).toBe(0x4a5058);
  });

  it('не трогает материалы с текстурой и заметным цветом', () => {
    const withMap = new THREE.MeshPhongMaterial();
    withMap.color.setHex(0x000000);
    withMap.map = new THREE.Texture();
    const colored = new THREE.MeshPhongMaterial();
    colored.color.setHex(0x303030);
    const root = new THREE.Group();
    root.add(new THREE.Mesh(makeMesh(true).geometry, withMap));
    root.add(new THREE.Mesh(makeMesh(true).geometry, colored));
    liftBlackMaterials(root);
    expect(withMap.color.getHex()).toBe(0x000000);
    expect(colored.color.getHex()).toBe(0x303030);
  });
});

describe('tightMeshBox', () => {
  // одна общая геометрия из двух разнесённых «кубиков», два sub-меша с разными индексами — как после splitByMaterial
  function makeSplitMeshes() {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array([
      // кубик A: x в [0..1]
      0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0,
      // кубик B: x в [10..11]
      10, 0, 0, 11, 0, 0, 10, 1, 0, 11, 1, 0,
    ]);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex([0, 1, 2, 3, 4, 5, 6, 7]);
    const meshA = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
    meshA.geometry = geo.clone();
    meshA.geometry.setIndex([0, 1, 2, 3]);
    const meshB = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
    meshB.geometry = geo.clone();
    meshB.geometry.setIndex([4, 5, 6, 7]);
    const root = new THREE.Group();
    root.add(meshA, meshB);
    root.updateMatrixWorld(true);
    return { meshA, meshB };
  }

  it('bbox sub-меша — только по его индексам, не вся геометрия', () => {
    const { meshA, meshB } = makeSplitMeshes();
    const boxA = tightMeshBox(meshA);
    const boxB = tightMeshBox(meshB);
    expect(boxA.min.x).toBeCloseTo(0, 5);
    expect(boxA.max.x).toBeCloseTo(1, 5);
    expect(boxB.min.x).toBeCloseTo(10, 5);
    expect(boxB.max.x).toBeCloseTo(11, 5);
    // центр детали A — у кубика A, а не в середине всей модели (это и была «куча у руля»)
    expect(boxA.getCenter(new THREE.Vector3()).x).toBeCloseTo(0.5, 5);
  });

  it('учитывает matrixWorld меша', () => {
    const { meshA } = makeSplitMeshes();
    meshA.position.set(5, 0, 0);
    meshA.updateMatrixWorld(true);
    const box = tightMeshBox(meshA);
    expect(box.min.x).toBeCloseTo(5, 5);
    expect(box.max.x).toBeCloseTo(6, 5);
  });

  it('без position-атрибута — пустой box', () => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    expect(tightMeshBox(mesh).isEmpty()).toBe(true);
  });
});
