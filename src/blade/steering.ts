import * as T from 'three';
import { Assembly, outline, pi, tau } from './geometry';
import { cap, paint, trim, steel, satin, gold, finish, canvas, map, orange } from './surfaces';

// Front of the scooter is +X. The damper spans the fixed neck and steering collar.
export function steeringDamper(a: Assembly) {
  const chrome = finish('Polished piston rod', 0xe8edfa, 0.96, 0.145);
  const black = finish('Turned black alloy', 0x222328, 0.74, 0.265);
  const sleeve = (l: number, r: number, radius: number, material: T.MeshStandardMaterial, y = 0) =>
    a.tube([l, y, 0], [r, y, 0], radius, material, 48);
  sleeve(-115, 143, 4.8, chrome);
  sleeve(119, 140, 6.6, orange);
  sleeve(138, 142, 6.8, orange);
  sleeve(-118, -99, 7, orange);
  a.disc(-121, 0, 0, 12.5, 17, orange);
  a.disc(-121, 0, 9, 10, 2, gold);
  a.disc(-121, 0, 11, 8.5, 2, chrome);
  a.bolt(-121, 0, 12, 5.6);
  a.disc(-121, 0, -18, 9, 21, satin);
  a.plate(
    outline([
      [-132, 5],
      [-118, 10],
      [-82, -31],
      [-14, -42],
      [-14, -66],
      [-39, -61],
      [-121, -30],
    ]),
    -33,
    11,
    paint,
    2,
  );
  a.box([70, 26, 21], [-34, -53, -37], paint, 4).rotation.z = 0.15;
  a.bolt(-83, -40, -25, 4.8);
  a.bolt(-20, -49, -25, 5.4);
  sleeve(-80, 65, 13.4, black);
  sleeve(-82, -45, 15, cap);
  sleeve(-85, -79, 11, steel);
  sleeve(-46, -43, 14.4, trim);
  sleeve(50, 66, 14, black);
  for (let i = 0; i < 6; i++) {
    const t = (tau * i) / 6;
    const y = 10 * Math.sin(t),
      z = 10 * Math.cos(t);
    a.tube([65, y, z], [66.3, y, z], 1.85, trim, 12);
  }
  for (let i = 0; i < 58; i++) {
    a.ring(-41 + i * 1.52, 0, 0, 13.4, 0.18, cap, 36).rotation.y = pi / 2;
  }
  // Split clamp, retaining screws and the bracket returning to the head tube.
  sleeve(14, 32, 16, paint);
  a.box([22, 32, 32], [23, 0, -21], cap, 4);
  a.box([45, 25, 24], [41, 0, -41], paint, 4);
  for (const s of [-1, 1]) {
    a.box([16, 8, 17], [23, 5 * s, 15], cap, 3);
    a.tube([23, 9 * s, 17], [23, 11 * s, 17], 4, satin, 16);
    a.tube([23, 11 * s, 17], [23, 11.3 * s, 17], 2, trim, 6);
  }
  // Piggyback cylinder and scalloped adjustment wheel.
  a.box([23, 24, 16], [-65, 16, 0], black, 4);
  sleeve(-77, -27, 10.6, black, 23);
  sleeve(-28, -26, 9.5, cap, 23);
  sleeve(-27, -24, 3.8, chrome, 23);
  a.tube([-66, 29, 0], [-66, 36, 0], 10, steel);
  a.tube([-66, 35, 0], [-66, 42, 0], 12, orange, 36);
  a.tube([-66, 42, 0], [-66, 45, 0], 12, orange, 36, 6);
  for (let i = 0; i < 12; i++) {
    const u = (tau * i) / 12;
    a.box([4, 5, 3], [-66 + 12 * Math.sin(u), 38.5, 12 * Math.cos(u)], orange, 0.8).rotation.y = u;
  }
}

function reflector(amber: boolean) {
  const c = canvas(128, 256);
  c.fillStyle = '#777';
  c.fillRect(0, 0, 128, 256);
  for (let j = 0; j < 21; j++)
    for (let i = 0; i < 11; i++) {
      const x = i * 13 + 6 * (j % 2),
        y = j * 13;
      const gr = c.createLinearGradient(x - 6, y - 6, x + 6, y + 6);
      gr.addColorStop(0, '#444');
      gr.addColorStop(0.55, '#fff');
      gr.addColorStop(1, '#686868');
      c.fillStyle = gr;
      c.fillRect(x - 6, y - 6, 12, 12);
    }
  const lens = finish(
    amber ? 'Amber reflector' : 'Front reflector',
    amber ? 0xff9700 : 0xcad3e1,
    0.32,
    0.21,
  );
  lens.map = map(c, true);
  lens.emissive.setHex(amber ? 0x8c3702 : 0x434956);
  lens.emissiveMap = lens.map;
  return lens;
}
export function collar(a: Assembly) {
  const amber = reflector(true);
  for (const s of [-1, 1]) {
    a.box([25, 48, 8], [77, -356, 42 * s], cap, 4).rotation.z = 0.15;
    a.box([21, 44, 6], [77, -356, 47 * s], amber, 3).rotation.z = 0.15;
    a.box([26, 23, 9], [84, -264, 30 * s], orange, 4);
    a.bolt(84, -264, 35 * s, 4, s, cap);
    a.bolt(87, -280, 35 * s, 3.8, s);
  }
  a.box([13, 49, 32], [108, -292, 0], cap, 4).rotation.z = 0.15;
  a.box([8, 45, 26], [115, -292, 0], reflector(false), 3).rotation.z = 0.15;
  a.box([45, 58, 68], [64, -279, 0], paint, 8);
  const c = canvas(256, 256);
  c.fillStyle = '#ffbd19';
  c.strokeStyle = '#171718';
  c.lineWidth = 12;
  c.beginPath();
  c.moveTo(128, 16);
  c.lineTo(244, 237);
  c.lineTo(12, 237);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = '#171718';
  c.fillRect(91, 113, 12, 35);
  c.beginPath();
  c.moveTo(82, 138);
  c.lineTo(112, 138);
  c.lineTo(97, 155);
  c.fill();
  c.fillRect(78, 157, 63, 7);
  c.fillRect(78, 211, 63, 7);
  c.fillRect(142, 162, 39, 39);
  for (let i = 0; i < 4; i++) c.fillRect(103 + i * 3, 167 + i * 10, 53, 7);
  const sign = finish('Pinch warning', 0xffffff, 0.04, 0.44);
  sign.map = map(c, true);
  sign.alphaTest = 0.5;
  a.mesh(new T.PlaneGeometry(39, 44), sign, [60, -278, 38]).rotation.y = -0.17;
}
