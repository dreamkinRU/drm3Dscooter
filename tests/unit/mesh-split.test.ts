import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { splitGeometryByComponents } from '../../src/mesh-split';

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
