import * as T from 'three';
import { Assembly, pi, tau, type P } from './geometry';
import { brushedDisc, paint, trim, soft, cap, orange, steel, satin, gold } from './surfaces';

export function wheel(a: Assembly, rubber: T.MeshStandardMaterial) {
  // Rounded shoulders, reinforced sidewall and recessed rim. Profile is sampled from one bead to the other.
  const profile = [
    [83, -29],
    [86, -35],
    [90, -40],
    [98, -43],
    [106, -44],
    [116, -43],
    [125, -40],
    [132, -34],
    [136, -26],
    [139, -14],
    [140, 0],
    [139, 14],
    [136, 26],
    [132, 34],
    [125, 40],
    [116, 43],
    [106, 44],
    [98, 43],
    [90, 40],
    [86, 35],
    [83, 29],
  ];
  const tire = new T.LatheGeometry(
    profile.map((p) => new T.Vector2(...p)),
    144,
  );
  tire.rotateX(pi / 2);
  a.mesh(tire, rubber);
  a.disc(0, 0, 0, 86, 75, trim, 96);
  a.disc(0, 0, 0, 9, 210, steel);
  for (const s of [-1, 1]) {
    a.ring(0, 0, 42 * s, 98, 0.54, soft, 112);
    a.ring(0, 0, 43.3 * s, 101, 0.44, soft, 112);
    a.ring(0, 0, 38 * s, 86, 2.4, cap);
    a.ring(0, 0, 38.2 * s, 82, 1, satin);
    a.disc(0, 0, 38 * s, 80, 3, paint, 96);
    a.disc(0, 0, 40 * s, 67, 3, cap, 96);
    a.ring(0, 0, 41 * s, 64, 0.55, paint);
    a.tube([0, 0, 41 * s], [0, 0, 45 * s], 53, paint, 72, 48);
    a.disc(0, 0, 45 * s, 31, 2, trim);
    a.disc(0, 0, 47 * s, 20, 4, cap);
    a.disc(0, 0, 50 * s, 13, 7, satin);
    for (let i = 0; i < 12; i++) {
      const u = (tau * i) / 12;
      a.bolt(74 * Math.cos(u), 74 * Math.sin(u), 40 * s, 2.65, s);
      if (i % 2 === 0) a.bolt(25 * Math.cos(u), 25 * Math.sin(u), 46 * s, 2.6, s);
    }
    for (let i = 0; i < 10; i++) a.ring(0, 0, s * (90 + i * 1.5), 9, 0.61, satin, 28);
  }
  a.tube([0, -84, 30], [0, -90, 51], 3.1, gold);
  a.tube([0, -90, 51], [0, -92, 58], 3.6, trim);
}
export function rotor(a: Assembly, z: number) {
  const disc = new T.Shape();
  for (let i = 0; i <= 192; i++) {
    const angle = (tau * i) / 192,
      r = 78 + 1.4 * Math.cos(12 * angle);
    const x = r * Math.cos(angle),
      y = r * Math.sin(angle);
    if (!i) disc.moveTo(x, y);
    else disc.lineTo(x, y);
  }
  function hole(x: number, y: number, r: number) {
    const path = new T.Path();
    path.absarc(x, y, r, 0, tau, true);
    disc.holes.push(path);
  }
  hole(0, 0, 17);
  for (let i = 0; i < 48; i++) {
    const u = (tau * i) / 48;
    hole(71 * Math.cos(u), 71 * Math.sin(u), i % 4 ? 2.45 : 3.65);
  }
  for (let i = 0; i < 6; i++) {
    const u = (i * pi) / 3;
    // Curved cut-outs leave six swept braking spokes.
    const slot = new T.Path();
    const polar = (r: number, angle: number): [number, number] => [
      Math.cos(u + angle) * r,
      Math.sin(u + angle) * r,
    ];
    slot.moveTo(...polar(35, 0.12));
    slot.bezierCurveTo(...polar(42, 0.45), ...polar(55, 0.55), ...polar(58, 0.94));
    slot.quadraticCurveTo(...polar(63, 1.08), ...polar(63, 0.91));
    slot.absarc(0, 0, 63, u + 0.91, u + 0.18, true);
    slot.quadraticCurveTo(...polar(60, 0.02), ...polar(54, 0.05));
    slot.quadraticCurveTo(...polar(27, -0.03), ...polar(35, 0.12));
    disc.holes.push(slot);
    const [x, y] = polar(25, 0);
    a.bolt(x, y, z + 1, 3.8, 1, cap);
  }
  const rotor = a.plate(disc, z, 2.2, brushedDisc(), 0, 6);
  const { position, uv } = rotor.geometry.attributes;
  for (let i = 0; i < position.count; i++)
    uv.setXY(i, 0.5 + position.getX(i) / 161, 0.5 + position.getY(i) / 161);
  for (let i = 0; i < 4; i++) a.ring(0, 0, z + 1.1, 65 + 3 * i, 0.105, satin, 112);
}
export function arm(a: Assembly, d: number, z: number) {
  const shape = new T.Shape();
  shape.moveTo(-12 * d, -1);
  shape.quadraticCurveTo(-11 * d, 15, 12 * d, 21);
  shape.bezierCurveTo(58 * d, 36, 68 * d, 91, 178 * d, 82);
  shape.quadraticCurveTo(197 * d, 79, 187 * d, 58);
  shape.lineTo(152 * d, 21);
  shape.quadraticCurveTo(145 * d, 15, 127 * d, 16);
  shape.lineTo(10 * d, -9);
  shape.quadraticCurveTo(-7 * d, -16, -12 * d, -1);
  const cut = new T.Path();
  cut.moveTo(55 * d, 16);
  cut.bezierCurveTo(37 * d, 18, 70 * d, 58, 124 * d, 62);
  cut.bezierCurveTo(147 * d, 62, 121 * d, 26, 105 * d, 23);
  cut.lineTo(55 * d, 16);
  shape.holes.push(cut);
  a.plate(shape, z, 13, orange, 3.8, 12);
  a.disc(0, 0, z, 15, 25, orange);
  a.disc(d * 173, 68, z, 15.5, 26, orange);
  a.bolt(173 * d, 68, z + 13, 9);
  a.disc(0, 0, z + 12, 12, 4, cap);
  a.disc(0, 0, z + 14, 11, 3, steel);
  a.disc(0, 0, z + 16, 8.5, 2, cap);
  a.ring(0, 0, z + 17, 8.8, 0.85, satin, 32);
  // Hydraulic caliper, bridge and hose fitting.
  a.box([51, 34, 32], [44 * d, 55, z - 17], trim, 8).rotation.z = -d * 0.78;
  a.disc(49 * d, 53, z, 13, 10, paint);
  a.box([62, 17, 9], [40 * d, 49, z + 1], orange, 5).rotation.z = d * 0.72;
  for (const [x, y] of [
    [21, 34],
    [59, 65],
  ])
    a.bolt(x * d, y, z + 6, 4.2, 1, cap);
  a.tube([129 * d, 54, z], [129 * d, 54, z - 78], 8, paint);
  a.disc(129 * d, 54, z, 12, 23, orange);
  a.bolt(129 * d, 54, z + 12, 6);
  a.tube([173 * d, 68, z], [173 * d, 68, z - 22], 11, paint);
  a.tube([58 * d, 65, z - 8], [72 * d, 76, z - 7], 4.7, steel);
  const hose: P[] = [
    [70 * d, 75, z - 7],
    [113 * d, 94, z - 6],
    [162 * d, 104, z - 3],
    [200 * d, 114, z + 16],
  ];
  a.pipe(hose, 3.5, soft);
  const curve = new T.CatmullRomCurve3(hose.map((p) => new T.Vector3(...p)));
  for (let i = 0; i < 37; i++) {
    const t = i / 37;
    const ring = a.mesh(new T.TorusGeometry(3.55, 0.65, 5, 12), trim);
    ring.position.copy(curve.getPointAt(t));
    ring.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), curve.getTangentAt(t));
  }
}
export function shock(a: Assembly) {
  a.tube([0, -57, 0], [0, 57, 0], 10, steel);
  a.tube([0, -55, 0], [0, 12, 0], 15, cap);
  for (const s of [-1, 1]) {
    a.disc(0, s * 57, 0, 12, 40, paint);
    a.bolt(0, s * 57, 20, 6);
    a.tube([0, 42 * s, 0], [0, 49 * s, 0], 22, cap);
    a.tube([0, 38 * s, 0], [0, 42 * s, 0], 27, paint);
    a.tube([0, 36 * s, 0], [0, 38 * s, 0], 25, satin);
  }
  const pts: P[] = Array.from({ length: 145 }, (_, i) => [
    22 * Math.cos((i * pi) / 12),
    -36 + i * 0.5,
    22 * Math.sin((i * pi) / 12),
  ]);
  a.pipe(pts, 4.4, paint, 144);
}
export function fender(a: Assembly, d: number) {
  // Crown and side flanges share a swept, closed cross-section.
  const profile = [
    [52, 150],
    [52, 155],
    [44, 160],
    [31, 163],
    [24, 164],
    [21, 162],
    [0, 164],
    [-21, 162],
    [-24, 164],
    [-31, 163],
    [-44, 160],
    [-52, 155],
    [-52, 150],
    [-38, 156],
    [0, 159],
    [38, 156],
    [52, 150],
  ];
  const coords: number[] = [],
    triangles: number[] = [],
    uv: number[] = [];
  const count = profile.length;
  for (let i = 0; i <= 48; i++)
    profile.forEach(([z, r], j) => {
      const t = i / 48;
      const angle = (t - 0.5) * 1.62 - 0.28;
      coords.push(Math.sin(angle) * r * d, Math.cos(angle) * r, z);
      uv.push(t, j / count);
      if (j && i) {
        const k = i * count + j;
        const face = [k - count - 1, k - count, k, k, k - 1, k - count - 1];
        triangles.push(...(d > 0 ? face.reverse() : face));
      }
    });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(triangles);
  g.computeVertexNormals();
  a.mesh(g, trim);
  for (const i of [0, 48]) {
    const end = profile.slice(0, -1).map(([z, r]) => new T.Vector2(z, r));
    const rim = new T.BufferGeometry();
    const positions = coords.slice(i * count * 3, (i * count + count - 1) * 3);
    rim.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    rim.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(end.length * 2), 2));
    const idx = T.ShapeUtils.triangulateShape(end, []).flat();
    rim.setIndex((i === 0) === d > 0 ? idx : idx.reverse());
    rim.computeVertexNormals();
    a.mesh(rim, trim);
  }
  for (const s of [-1, 1]) {
    const line: P[] = Array.from({ length: 30 }, (_, i) => {
      const t = (i / 29 - 0.5) * 1.62 - 0.28;
      return [Math.sin(t) * 163 * d, Math.cos(t) * 163, 21 * s];
    });
    a.pipe(line, 1.4, cap, 36);
  }
  for (const s of [-1, 1]) {
    const bracket = new T.Shape();
    bracket.moveTo(-6 * d, 9);
    bracket.lineTo(-56 * d, 44);
    bracket.quadraticCurveTo(-73 * d, 55, -57 * d, 80);
    bracket.lineTo(-13 * d, 148);
    bracket.lineTo(8 * d, 151);
    bracket.lineTo(-35 * d, 76);
    bracket.quadraticCurveTo(-42 * d, 64, -27 * d, 54);
    bracket.lineTo(7 * d, 12);
    bracket.quadraticCurveTo(12 * d, -5, -6 * d, -9);
    bracket.closePath();
    const b = a.plate(bracket, 0, 4, paint, 1.2);
    b.rotation.x = -s * 0.252;
    b.position.z = s * 94;
    for (const x of [-14, 0]) a.bolt(d * x, 146, 59 * s, 3.3, s);
  }
}
export function nut(a: Assembly, z = 0) {
  a.disc(0, 0, z, 13.3, 3, satin);
  a.disc(0, 0, z + 7, 12, 12, cap, 6);
  a.disc(0, 0, z + 13, 9, 1.5, paint);
  a.disc(0, 0, z + 14, 6, 1, trim, 6);
}
