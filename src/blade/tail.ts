import * as T from 'three';
import { Assembly, outline, pi, tau } from './geometry';
import { cap, paint, trim, steel, satin, gold, finish, canvas, map, relief } from './surfaces';

// Axes in the tail module are aligned with the chassis. The tail faces -X.
export function rebound(a: Assembly) {
  const red = finish('Knurled anodised red', 0xbb1019, 0.62, 0.27);
  a.tube([-10, 52, 0], [-27, 52, 0], 6.6, cap);
  a.tube([-23, 52, 0], [-27, 52, 0], 9, satin);
  a.tube([-26, 52, 0], [-33, 52, 0], 9.5, red, 64);
  for (let i = 0; i < 48; i++) {
    const t = (i * tau) / 48;
    const y = 52 + 9.55 * Math.cos(t),
      z = 9.55 * Math.sin(t);
    a.tube([-27, y, z], [-32.5, y, z], 0.46, red, 5);
  }
  const c = canvas(256, 256);
  c.translate(128, 128);
  c.textAlign = 'center';
  c.font = 'bold 33px sans-serif';
  c.fillStyle = '#fff7e6';
  const word = 'REBOUND';
  for (let i = 0; i < word.length; i++) {
    c.save();
    c.rotate((i - 3) * 0.295);
    c.fillText(word[i], 0, -82);
    c.restore();
  }
  c.font = 'bold 39px sans-serif';
  c.fillText('S', -82, 52);
  c.fillText('F', 82, 52);
  c.beginPath();
  c.arc(0, 0, 96, 0.89, 2.25);
  c.strokeStyle = 'white';
  c.lineWidth = 5;
  c.stroke();
  c.beginPath();
  c.moveTo(68, 61);
  c.lineTo(59, 89);
  c.lineTo(40, 74);
  c.fill();
  c.font = 'italic 900 29px sans-serif';
  c.fillText('GT', 0, 10);
  const ink = finish('Damping dial print', 0xfff8ea, 0, 0.5);
  ink.map = map(c, true);
  ink.alphaTest = 0.4;
  a.mesh(new T.PlaneGeometry(19, 19), ink, [-33.12, 52, 0]).rotation.y = -pi / 2;
}

export function brakeLight(a: Assembly) {
  a.box([33, 39, 81], [8, 0, 0], trim, 8);
  a.box([12, 36, 77], [-7, 0, 0], cap, 8);
  const c = canvas(512, 256);
  c.fillStyle = '#777';
  c.fillRect(0, 0, 512, 256);
  for (let j = 0; j < 20; j++) {
    for (let i = -1; i < 34; i++) {
      const x = i * 16 + (j % 2) * 8,
        y = j * 13;
      for (let f = 0; f < 3; f++) {
        c.fillStyle = ['#fff', '#999', '#484848'][f];
        c.beginPath();
        c.moveTo(x, y);
        for (let k = f; k <= f + 1; k++)
          c.lineTo(x + 10 * Math.sin((tau * k) / 3), y - 10 * Math.cos((tau * k) / 3));
        c.closePath();
        c.fill();
      }
    }
  }
  const lens = relief(c, 230, 0.1);
  lens.name = 'Red prismatic lens';
  lens.color.setHex(0xf2090c);
  lens.emissive.setHex(0x870002);
  lens.emissiveMap = lens.map;
  lens.roughness = 0.22;
  lens.normalScale.setScalar(0.33);
  a.box([76, 34, 11], [-14, 0, 0], lens, 5.4).rotation.y = -pi / 2;
  const edge = finish('Lens rim', 0xc4070f, 0.16, 0.17);
  for (const sign of [-1, 1]) {
    a.tube([-19, sign * 14, -28], [-19, sign * 14, 28], 1.2, edge, 12);
    a.tube([-19, -10, sign * 33], [-19, 10, sign * 33], 1, edge, 12);
    a.bolt(8, 0, 41 * sign, 4.2, sign);
  }
  a.box([1, 7, 23], [-19.6, 0, 0], edge, 0.48);
  for (let i = -2; i <= 2; i++) a.tube([-20, 0, i * 4], [-20.4, 0, i * 4], 1.35, lens, 12);
}

export function footrest(a: Assembly) {
  // Swept pad with a high central crown, rounded back corners and a narrow lip.
  const stations = [
    // x, height, half width, edge drop
    [66, -51, 62, 2],
    [60, -50, 68, 4],
    [49, -41, 69, 6],
    [38, -23, 68, 7],
    [23, 1, 65, 8],
    [9, 17, 64, 9],
    [-6, 27, 64, 10],
    [-22, 35, 64, 10],
    [-39, 37, 63, 10],
    [-44, 36, 61, 9],
    [-47, 35, 56, 8],
    [-49, 34, 51, 7],
  ];
  const c = canvas(512, 512);
  c.fillStyle = '#f0f0f0';
  c.fillRect(0, 0, 512, 512);
  c.strokeStyle = '#bbb';
  c.lineWidth = 1.3;
  for (let j = -1; j < 45; j++)
    for (let i = -1; i < 40; i++) {
      const x = i * 13.85 + (j % 2) * 6.925,
        y = j * 12;
      c.beginPath();
      for (let k = 0; k < 6; k++)
        c.lineTo(x + 8 * Math.sin((k * pi) / 3), y + 8 * Math.cos((k * pi) / 3));
      c.closePath();
      c.stroke();
    }
  const rubber = relief(c, 43, 0.33);
  rubber.name = 'Honeycomb heel pad';
  rubber.normalScale.setScalar(0.52);
  rubber.roughness = 0.51;
  const coords: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const profile = [
    [-1, -10],
    [-1, -2],
    [-0.985, 0],
    [-0.94, 1],
    [-0.76, 1],
    [-0.55, 0],
    [0, 0],
    [0.55, 0],
    [0.76, 1],
    [0.94, 1],
    [0.985, 0],
    [1, -2],
    [1, -10],
    [0, -13],
  ];
  const n = profile.length;
  stations.forEach(([x, y, w, drop], i) => {
    profile.forEach(([u, dy], j) => {
      coords.push(x, y + dy - drop * Math.pow(Math.abs(u), 3.3), w * u);
      uv.push((x - 66) / 142, u * 0.49 + 0.5);
      if (!i) return;
      const k = i * n + j,
        l = i * n + ((j + 1) % n);
      indices.push(k - n, k, l, l, l - n, k - n);
    });
  });
  const ends = T.ShapeUtils.triangulateShape(
    profile.map(([u, dy]) => new T.Vector2(u, dy - 8 * Math.pow(Math.abs(u), 3.3))),
    [],
  ).flat();
  indices.push(...ends.slice().reverse(), ...ends.map((i) => i + (stations.length - 1) * n));
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  a.mesh(g, rubber);
  const cheek = outline([
    [52, -55],
    [47, -47],
    [35, -27],
    [17, 0],
    [2, 13],
    [-13, 20],
    [-40, 17],
    [-41, -8],
    [-12, -14],
    [-9, -33],
    [5, -41],
    [7, -115],
    [22, -129],
    [39, -127],
    [43, -105],
    [41, -59],
  ]);
  for (const s of [-1, 1]) {
    a.plate(cheek, s * 37, 9, paint, 2);
    a.bolt(-3, -25, 44 * s, 5.4, s);
    a.bolt(23, -22, 44 * s, 4.5, s);
    a.disc(26, -123, s * 46, 15, 12, gold);
    a.disc(26, -123, s * 41, 18, 8, cap);
    a.bolt(26, -123, s * 52, 7, s);
    a.box([48, 12, 8], [-14, 2, s * 41], trim, 3);
  }
  a.box([44, 12, 75], [-9, -5, 0], trim, 4);
  a.box([47, 19, 78], [39, -62, 0], paint, 3);
  a.disc(26, -123, 0, 10, 142, steel);
}
