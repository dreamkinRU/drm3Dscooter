import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { mergeGeometries, splitGeometryByComponents } from '../../src/mesh-split';

function makeGeometry(positions: number[], index?: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  if (index) g.setIndex(index);
  return g;
}

/** Два несвязанных треугольника в одной геометрии (крыло + колесо, слитые в один mesh). */
const TWO_ISLANDS = [
  0, 0, 0, 1, 0, 0, 0, 1, 0, // треугольник 1
  5, 0, 0, 6, 0, 0, 5, 1, 0, // треугольник 2 (далеко, общих вершин нет)
];

describe('splitGeometryByComponents', () => {
  it('два несвязанных треугольника -> 2 компоненты, все вершины сохранены', () => {
    const parts = splitGeometryByComponents(makeGeometry(TWO_ISLANDS));
    expect(parts).toHaveLength(2);
    const totalVerts = parts.reduce((n, p) => n + (p.getAttribute('position')?.count ?? 0), 0);
    expect(totalVerts).toBe(6);
    for (const p of parts) {
      expect(p.getIndex()?.count).toBe(3);
      expect(p.boundingBox).not.toBeNull();
    }
  });

  it('индексированный quad (общие вершины) -> 1 компонента', () => {
    const g = makeGeometry([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], [0, 1, 2, 2, 1, 3]);
    expect(splitGeometryByComponents(g)).toHaveLength(1);
  });

  it('неиндексированные треугольники, сваренные по позиции (общая вершина) -> 1 компонента', () => {
    // второй треугольник переиспользует координаты (0,0,0) и (1,0,0) — вершины склеиваются по позиции
    const g = makeGeometry([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0]);
    expect(splitGeometryByComponents(g)).toHaveLength(1);
  });

  it('атрибуты (uv) сохраняются с ремапом вершин', () => {
    const g = makeGeometry(TWO_ISLANDS);
    const uv = new Float32Array(12); // 6 вершин * 2
    uv[6] = 0.5; // uv первой вершины второго острова
    uv[7] = 0.25;
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const parts = splitGeometryByComponents(g);
    expect(parts).toHaveLength(2);
    const withUv = parts.find((p) => (p.getAttribute('uv') as THREE.BufferAttribute).getX(0) === 0.5);
    expect(withUv).toBeDefined();
    expect(withUv?.getAttribute('uv')?.count).toBe(3);
  });

  it('сваренный мост из одной общей вершины, но с зазором -> dbscan делит на 2 части', () => {
    // два квадрата далеко друг от друга, но с общей вершиной (индекс 3) — одна компонента по вершинам
    const g = makeGeometry(
      [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 11, 0, 0, 11, 1, 0, 10, 1, 0],
      [0, 1, 2, 0, 2, 3, 3, 4, 5, 3, 5, 6],
    );
    const parts = splitGeometryByComponents(g);
    expect(parts).toHaveLength(2);
  });

  it('без position -> клон одной геометрии', () => {
    const g = new THREE.BufferGeometry();
    const parts = splitGeometryByComponents(g);
    expect(parts).toHaveLength(1);
  });

  it('пустая геометрия -> одна геометрия', () => {
    const g = makeGeometry([]);
    expect(splitGeometryByComponents(g)).toHaveLength(1);
  });
});

describe('splitGeometryByComponents: interleaved-атрибуты (meshopt/квантизация)', () => {
  it('interleaved position+normal: 2 острова -> 2 части, атрибуты de-interleaved', () => {
    const g = new THREE.BufferGeometry();
    // interleaved [px,py,pz, nx,ny,nz] * 6 вершин
    const data = new Float32Array([
      0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1,
      5, 0, 0, 0, 0, 1, 6, 0, 0, 0, 0, 1, 5, 1, 0, 0, 0, 1,
    ]);
    const inter = new THREE.InterleavedBuffer(data, 6);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(inter, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(inter, 3, 3));
    const parts = splitGeometryByComponents(g);
    expect(parts).toHaveLength(2);
    for (const p of parts) {
      const pa = p.getAttribute('position') as THREE.BufferAttribute;
      const na = p.getAttribute('normal') as THREE.BufferAttribute;
      expect(pa).toBeInstanceOf(THREE.BufferAttribute);
      expect(na).toBeInstanceOf(THREE.BufferAttribute);
      expect(pa.count).toBe(3);
      expect(na.getZ(0)).toBe(1);
    }
  });
});

describe('mergeGeometries', () => {
  it('объединяет две геометрии: вершины и индекс склеены с offset', () => {
    const a = makeGeometry([0, 0, 0, 1, 0, 0, 0, 1, 0], [0, 1, 2]);
    const b = makeGeometry([5, 0, 0, 6, 0, 0, 5, 1, 0], [0, 1, 2]);
    const merged = mergeGeometries([a, b]);
    expect(merged.getAttribute('position').count).toBe(6);
    expect(merged.getIndex()?.count).toBe(6);
    expect(merged.getIndex()?.getX(3)).toBe(3); // offset второго треугольника
  });

  it('работает с interleaved-атрибутами', () => {
    const g = new THREE.BufferGeometry();
    const data = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1]);
    const inter = new THREE.InterleavedBuffer(data, 6);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(inter, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(inter, 3, 3));
    const merged = mergeGeometries([g, g]);
    expect(merged.getAttribute('position').count).toBe(6);
    expect(merged.getAttribute('normal')).toBeInstanceOf(THREE.BufferAttribute);
  });
});
