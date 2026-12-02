import * as THREE from 'three';

/**
 * Разделение геометрии на части для редактора деталей: когда в одном mesh слиты
 * несколько деталей (например, заднее крыло + колесо + переднее крыло).
 *
 * Два этапа:
 *  1. связные компоненты по общим вершинам (по индексу; для неиндексированной
 *     геометрии — предварительная сварка по точному совпадению позиции);
 *  2. fallback для «сваренных» частей: пространственная кластеризация центроидов
 *     треугольников (single-linkage DBSCAN, eps = 2% диагонали компоненты) —
 *     разрывает части, между которыми есть зазор.
 */

const DBSCAN_EPS_RATIO = 0.02;
const MIN_COMPONENT_TRIS = 4;

interface TriRef {
  v: [number, number, number];
}

type AnyAttribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;

function readComponent(attr: AnyAttribute, v: number, c: number): number {
  if (c === 0) return attr.getX(v);
  if (c === 1) return attr.getY(v);
  if (c === 2) return attr.getZ(v);
  return attr.getW(v);
}

function buildTriangles(geometry: THREE.BufferGeometry): TriRef[] | null {
  const pos = geometry.getAttribute('position') as AnyAttribute | undefined;
  if (!pos) return null;
  const index = geometry.getIndex();
  const vertCount = pos.count;
  const triCount = Math.floor((index ? index.count : vertCount) / 3);
  const tris: TriRef[] = [];
  for (let t = 0; t < triCount; t += 1) {
    tris.push({
      v: [
        index ? index.getX(t * 3) : t * 3,
        index ? index.getX(t * 3 + 1) : t * 3 + 1,
        index ? index.getX(t * 3 + 2) : t * 3 + 2,
      ],
    });
  }
  return tris;
}

class UnionFind {
  private readonly parent: Int32Array;
  constructor(n: number) {
    this.parent = new Int32Array(n);
    for (let i = 0; i < n; i += 1) this.parent[i] = i;
  }
  find(x: number): number {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];
      x = this.parent[x];
    }
    return x;
  }
  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[ra] = rb;
  }
}

/**
 * Этап 1: компоненты поверхности — вершины свариваются по точному совпадению позиции
 * (так деталь, слитая из нескольких объектов, распадается на части по швам), затем
 * треугольники объединяются по общим (сваренным) вершинам. Возвращает группы индексов треугольников.
 */
function componentsByVertices(tris: TriRef[], geometry: THREE.BufferGeometry): number[][] {
  const pos = geometry.getAttribute('position') as AnyAttribute;
  const vertCount = pos.count;
  const uf = new UnionFind(vertCount);
  const repByKey = new Map<string, number>();
  for (let i = 0; i < vertCount; i += 1) {
    const key = `${pos.getX(i)},${pos.getY(i)},${pos.getZ(i)}`;
    const rep = repByKey.get(key);
    if (rep === undefined) repByKey.set(key, i);
    else uf.union(i, rep);
  }
  // треугольник связывает свои вершины; далее группируем треугольники по корню вершины
  const triRoot = new Int32Array(tris.length);
  tris.forEach((t, i) => {
    uf.union(t.v[0], t.v[1]);
    uf.union(t.v[1], t.v[2]);
    triRoot[i] = -1;
  });
  const groups = new Map<number, number[]>();
  tris.forEach((t, i) => {
    const root = uf.find(t.v[0]);
    triRoot[i] = root;
    const list = groups.get(root) ?? [];
    list.push(i);
    groups.set(root, list);
  });
  return [...groups.values()];
}

/** Этап 2: single-linkage кластеризация центроидов треугольников с зазором eps. */
function dbscanSplit(tris: TriRef[], group: number[], geometry: THREE.BufferGeometry, epsRatio: number): number[][] {
  const pos = geometry.getAttribute('position') as AnyAttribute;
  const sub = group.map((i) => tris[i]);
  const centroid = (t: TriRef): [number, number, number] => [
    (pos.getX(t.v[0]) + pos.getX(t.v[1]) + pos.getX(t.v[2])) / 3,
    (pos.getY(t.v[0]) + pos.getY(t.v[1]) + pos.getY(t.v[2])) / 3,
    (pos.getZ(t.v[0]) + pos.getZ(t.v[1]) + pos.getZ(t.v[2])) / 3,
  ];
  const cents = sub.map(centroid);
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const c of cents) {
    for (let k = 0; k < 3; k += 1) {
      min[k] = Math.min(min[k], c[k]);
      max[k] = Math.max(max[k], c[k]);
    }
  }
  const diag = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  // типичный зазор между соседними треугольниками (сэмпл центроидов): eps не должен
  // рвать связную поверхность, но обязан превосходить шумовую плотность внутри детали
  const SAMPLE_MAX = 1500;
  const step = Math.max(1, Math.floor(cents.length / SAMPLE_MAX));
  const sample: [number, number, number][] = [];
  for (let i = 0; i < cents.length; i += step) sample.push(cents[i]);
  let sumNn = 0;
  for (let i = 0; i < sample.length; i += 1) {
    let nn = Infinity;
    for (let j = 0; j < sample.length; j += 1) {
      if (i === j) continue;
      const d2 =
        (sample[i][0] - sample[j][0]) ** 2 +
        (sample[i][1] - sample[j][1]) ** 2 +
        (sample[i][2] - sample[j][2]) ** 2;
      if (d2 < nn) nn = d2;
    }
    sumNn += Math.sqrt(nn);
  }
  const nnDist = sumNn / sample.length;
  const eps = Math.max(diag * epsRatio, nnDist * 4, 1e-9);
  const n = sub.length;
  const uf = new UnionFind(n);
  const grid = new Map<string, number[]>();
  const key = (x: number, y: number, z: number): string =>
    `${Math.floor(x / eps)},${Math.floor(y / eps)},${Math.floor(z / eps)}`;
  cents.forEach((c, i) => {
    const k = key(c[0], c[1], c[2]);
    const list = grid.get(k) ?? [];
    list.push(i);
    grid.set(k, list);
  });
  for (let i = 0; i < n; i += 1) {
    const [x, y, z] = cents[i];
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dz = -1; dz <= 1; dz += 1) {
          for (const j of grid.get(key(x + dx * eps, y + dy * eps, z + dz * eps)) ?? []) {
            if (j <= i) continue;
            const c = cents[j];
            const d2 = (x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2;
            if (d2 <= eps * eps) uf.union(i, j);
          }
        }
      }
    }
  }
  const clusters = new Map<number, number[]>();
  for (let i = 0; i < n; i += 1) {
    const root = uf.find(i);
    const list = clusters.get(root) ?? [];
    list.push(group[i]);
    clusters.set(root, list);
  }
  return [...clusters.values()];
}

/**
 * Вернуть массив новых BufferGeometry — по одной на часть. Если поделить нечего
 * (одна компонента без зазоров), возвращается [клон исходной].
 */
export function splitGeometryByComponents(geometry: THREE.BufferGeometry): THREE.BufferGeometry[] {
  const tris = buildTriangles(geometry);
  if (!tris || tris.length === 0) return [geometry.clone()];

  let groups = componentsByVertices(tris, geometry);
  // этап 2: если вся геометрия — одна «сваренная» компонента, пробуем разорвать её
  // по зазору между частями (dbscan центроидов); уже разделённые компоненты не трогаем
  if (groups.length === 1 && groups[0].length >= MIN_COMPONENT_TRIS) {
    groups = dbscanSplit(tris, groups[0], geometry, DBSCAN_EPS_RATIO);
  }
  if (groups.length <= 1) return [geometry.clone()];

  const attrNames = Object.keys(geometry.attributes);
  const out: THREE.BufferGeometry[] = [];
  for (const group of groups) {
    const used: number[] = [];
    const usedSet = new Set<number>();
    for (const ti of group) {
      for (const v of tris[ti].v) {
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
      const attr = geometry.attributes[name] as AnyAttribute;
      const itemSize = attr.itemSize;
      // de-interleave: читаем через getX/getY/..., чтобы работало и с InterleavedBufferAttribute
      const arr = new Float32Array(used.length * itemSize);
      used.forEach((v, i) => {
        for (let c = 0; c < itemSize; c += 1) arr[i * itemSize + c] = readComponent(attr, v, c);
      });
      sub.setAttribute(name, new THREE.BufferAttribute(arr, itemSize, attr.normalized));
    }
    const newIndex = new Uint32Array(group.length * 3);
    group.forEach((ti, i) => {
      for (let k = 0; k < 3; k += 1) newIndex[i * 3 + k] = remap.get(tris[ti].v[k]) as number;
    });
    sub.setIndex(new THREE.BufferAttribute(newIndex, 1));
    sub.computeBoundingBox();
    sub.computeBoundingSphere();
    out.push(sub);
  }
  // самая большая часть — первой
  out.sort((a, b) => (b.getAttribute('position')?.count ?? 0) - (a.getAttribute('position')?.count ?? 0));
  return out;
}

/**
 * Объединить несколько BufferGeometry в одну (для «объединения деталей» в редакторе).
 * Все атрибуты de-interleave (работает и с InterleavedBufferAttribute), индекс собирается с offset.
 */
export function mergeGeometries(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  if (geoms.length === 0) return out;
  const attrNames = Object.keys(geoms[0].attributes);
  for (const name of attrNames) {
    const itemSize = (geoms[0].attributes[name] as AnyAttribute).itemSize;
    let total = 0;
    for (const g of geoms) total += g.getAttribute(name)?.count ?? 0;
    const arr = new Float32Array(total * itemSize);
    let offset = 0;
    for (const g of geoms) {
      const attr = g.getAttribute(name) as AnyAttribute | undefined;
      if (!attr) continue;
      for (let i = 0; i < attr.count; i += 1) {
        for (let c = 0; c < itemSize; c += 1) arr[(offset + i) * itemSize + c] = readComponent(attr, i, c);
      }
      offset += attr.count;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, itemSize));
  }
  const indexParts: number[] = [];
  let vertOffset = 0;
  for (const g of geoms) {
    const idx = g.getIndex();
    const posCount = g.getAttribute('position')?.count ?? 0;
    if (idx) {
      for (let i = 0; i < idx.count; i += 1) indexParts.push(idx.getX(i) + vertOffset);
    } else {
      for (let i = 0; i < posCount; i += 1) indexParts.push(vertOffset + i);
    }
    vertOffset += posCount;
  }
  if (indexParts.length > 0) out.setIndex(indexParts);
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}
