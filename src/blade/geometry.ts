import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cap, steel, trim, orange } from './surfaces';

export type P = [number, number, number];
type Material = T.MeshStandardMaterial;
export const pi = Math.PI,
  tau = 2 * pi;
export const v = (p: P) => new T.Vector3(...p);
// Build each part in millimetres. Batch equal finishes before converting to metres.
export class Assembly {
  section = '';
  readonly group = new T.Group();
  mesh(geometry: T.BufferGeometry, material: Material, pos: P = [0, 0, 0]) {
    const obj = new T.Mesh(geometry, material);
    obj.userData.section = this.section;
    obj.position.set(...pos);
    this.group.add(obj);
    return obj;
  }
  box(size: P, at: P, m: Material, r = 2) {
    return this.mesh(new RoundedBoxGeometry(...size, 2, r), m, at);
  }
  tube(a: P, b: P, r: number, m: Material, n = 24, r2 = r) {
    const p = v(a),
      q = v(b);
    const mesh = this.mesh(new T.CylinderGeometry(r2, r, p.distanceTo(q), n), m);
    mesh.position.lerpVectors(p, q, 0.5);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.sub(p).normalize());
    return mesh;
  }
  pipe(points: P[], radius: number, m: Material, n = 28) {
    return this.mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v)), n, radius, 10), m);
  }
  disc(x: number, y: number, z: number, r: number, d: number, m: Material, n = 48) {
    return this.tube([x, y, z - d / 2], [x, y, z + d / 2], r, m, n);
  }
  ring(x: number, y: number, z: number, r: number, w: number, m: Material, n = 72) {
    return this.mesh(new T.TorusGeometry(r, w, 8, n), m, [x, y, z]);
  }
  bolt(x: number, y: number, z: number, r = 4, sign = 1, metal = steel) {
    this.disc(x, y, z, r * 1.27, 1.4, cap, 16);
    this.disc(x, y, z + sign * 1.1, r, 1.9, metal, 18);
    this.disc(x, y, z + sign * 2.15, r * 0.53, 0.35, trim, 6);
  }
  plate(path: T.Shape, z: number, depth: number, m: Material, bevel = 1, segments = 8) {
    const g = new T.ExtrudeGeometry(path, {
      depth,
      bevelEnabled: bevel > 0,
      bevelSegments: 3,
      bevelSize: bevel,
      bevelThickness: bevel,
      curveSegments: segments,
    });
    if (!bevel) return this.mesh(g, m, [0, 0, z - depth / 2]);
    // Smooth only the bevelled castings; keep the stamped disc edges sharp.
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    const smooth = mergeVertices(g, 0.0001);
    smooth.computeVertexNormals();
    smooth.setAttribute(
      'uv',
      new T.BufferAttribute(new Float32Array(smooth.attributes.position.count * 2), 2),
    );
    g.dispose();
    return this.mesh(smooth, m, [0, 0, z - depth / 2]);
  }
  // Preserve hard edges and authored UVs, indexing components before batching.
  finish() {
    const byMaterial = new Map<
      string,
      { material: Material; section: string; geometries: T.BufferGeometry[] }
    >();
    for (const child of this.group.children) {
      const mesh = child as T.Mesh<T.BufferGeometry, Material>;
      mesh.updateMatrix();
      const g = mesh.geometry.applyMatrix4(mesh.matrix);
      if (mesh.material === orange) {
        const { position: p, uv } = g.attributes;
        for (let i = 0; i < p.count; i++) {
          const z = p.getZ(i);
          uv.setXY(i, (p.getX(i) + 0.58 * z) / 68, (p.getY(i) + 0.73 * z) / 68);
        }
      }
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
      const section = mesh.userData.section as string;
      const key = mesh.material.uuid + '/' + section;
      const batch = byMaterial.get(key) ?? {
        material: mesh.material,
        section,
        geometries: [] as T.BufferGeometry[],
      };
      batch.geometries.push(g);
      byMaterial.set(key, batch);
    }
    this.group.clear();
    for (const { material: m, section, geometries: gs } of byMaterial.values()) {
      const g = mergeGeometries(gs, false);
      g.scale(0.001, 0.001, 0.001);
      g.computeBoundingBox();
      g.computeBoundingSphere();
      const mesh = this.mesh(g, m);
      mesh.name = this.group.name;
      if (section) mesh.userData.section = section;
      else delete mesh.userData.section;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      gs.forEach((g) => g.dispose());
    }
  }
}
export function outline(points: [number, number][]) {
  return new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
}
