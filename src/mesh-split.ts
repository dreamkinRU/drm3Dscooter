import * as THREE from 'three';

/**
 * Разделение геометрии на связные компоненты (острова треугольников, соединённые
 * общими вершинами по позиции). Нужно, когда в одном mesh слиты несколько деталей
 * (например, заднее крыло + колесо) — после split каждую часть можно назначить
 * своей детали в редакторе.
 */

const POSITION_EPS = 1e-4;

/**
 * Вернуть массив новых BufferGeometry — по одной на связную компоненту.
 * Если компонента одна (или геометрию нельзя порезать: нет position / interleaved-атрибуты),
 * возвращается [клон исходной]. Все атрибуты (position/normal/uv/…) сохраняются с ремапом вершин.
 */
export function splitGeometryByComponents(geometry: THREE.BufferGeometry): THREE.BufferGeometry[] {
  const pos = geometry.getAttribute('position');
  if (!pos || !(pos instanceof THREE.BufferAttribute)) return [geometry.clone()];
  const attrNames = Object.keys(geometry.attributes);
  for (const name of attrNames) {
    if (!(geometry.attributes[name] instanceof THREE.BufferAttribute)) return [geometry.clone()];
  }
  const index = geometry.getIndex();
  const vertCount = pos.count;
  const triCount = Math.floor((index ? index.count : vertCount) / 3);
  if (triCount === 0) return [geometry.clone()];

  // union-find по вершинам с совпадающей (с точностью до eps) позицией
  const parent = new Int32Array(vertCount);
  for (let i = 0; i < vertCount; i += 1) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  const repByKey = new Map<string, number>();
  for (let i = 0; i < vertCount; i += 1) {
    const key = `${Math.round(pos.getX(i) / POSITION_EPS)},${Math.round(pos.getY(i) / POSITION_EPS)},${Math.round(pos.getZ(i) / POSITION_EPS)}`;
    const rep = repByKey.get(key);
    if (rep === undefined) repByKey.set(key, i);
    else union(i, rep);
  }

  // связность треугольников: все 3 вершины треугольника связаны между собой (по индексу)
  for (let t = 0; t < triCount; t += 1) {
    const v0 = index ? index.getX(t * 3) : t * 3;
    const v1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const v2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    union(v0, v1);
    union(v1, v2);
  }
  // группируем треугольники по корню — строго после всех union, иначе корень мог измениться
  const groups = new Map<number, number[]>();
  for (let t = 0; t < triCount; t += 1) {
    const v0 = index ? index.getX(t * 3) : t * 3;
    const root = find(v0);
    const list = groups.get(root) ?? [];
    list.push(t);
    groups.set(root, list);
  }
  if (groups.size <= 1) return [geometry.clone()];

  const out: THREE.BufferGeometry[] = [];
  for (const tris of groups.values()) {
    const used: number[] = [];
    const usedSet = new Set<number>();
    for (const t of tris) {
      for (let k = 0; k < 3; k += 1) {
        const v = index ? index.getX(t * 3 + k) : t * 3 + k;
        if (!usedSet.has(v)) {
          usedSet.add(v);
          used.push(v);
        }
      }
    }
    const remap = new Map<number, number>();
    used.forEach((v, i) => remap.set(v, i));

    const sub = new THREE.BufferGeometry();
    for (const name of attrNames) {
      const attr = geometry.attributes[name] as THREE.BufferAttribute;
      const itemSize = attr.itemSize;
      const Ctor = attr.array.constructor as new (length: number) => typeof attr.array;
      const arr = new Ctor(used.length * itemSize);
      used.forEach((v, i) => {
        for (let c = 0; c < itemSize; c += 1) arr[i * itemSize + c] = attr.array[v * itemSize + c];
      });
      sub.setAttribute(name, new THREE.BufferAttribute(arr, itemSize, attr.normalized));
    }
    const newIndex = new Uint32Array(tris.length * 3);
    tris.forEach((t, i) => {
      for (let k = 0; k < 3; k += 1) {
        newIndex[i * 3 + k] = remap.get(index ? index.getX(t * 3 + k) : t * 3 + k) as number;
      }
    });
    sub.setIndex(new THREE.BufferAttribute(newIndex, 1));
    sub.computeBoundingBox();
    sub.computeBoundingSphere();
    out.push(sub);
  }
  // самая большая компонента — первой
  out.sort((a, b) => (b.getAttribute('position')?.count ?? 0) - (a.getAttribute('position')?.count ?? 0));
  return out;
}
