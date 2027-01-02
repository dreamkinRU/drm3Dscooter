import { collar, steeringDamper } from './steering';
import { brakeLight, footrest, rebound } from './tail';
import * as T from 'three';
import { ids, type Id } from './parts';
import { Assembly, outline, pi, v, type P } from './geometry';
import {
  paint,
  trim,
  soft,
  cap,
  orange,
  steel,
  satin,
  glass,
  tail,
  powderCoat,
  white,
  blue,
  tyre,
  grip,
  decal,
} from './surfaces';
import { wheel, fender, arm, shock, rotor, nut } from './running-gear';

// Visual reconstruction from reference photos. These dimensions are not service data.
export function buildModel() {
  powderCoat();
  const root = new T.Group();
  root.name = 'Blade GT II';
  root.userData.drmModel = 'teverun-blade-gt-ii';
  const components = {} as Record<Id, { node: T.Group; origin: T.Vector3; spread: T.Vector3 }>;
  const batches: Assembly[] = [];
  const adjusters: { parent: T.Group; meshes: T.Object3D[] }[] = [];
  function part(id: Id, origin: P, spread: P) {
    const a = new Assembly(),
      node = a.group;
    batches.push(a);
    node.name = id;
    node.position.copy(v(origin)).multiplyScalar(0.001);
    components[id] = { node, origin: node.position.clone(), spread: v(spread).multiplyScalar(0.001) };
    root.add(node);
    return a;
  }
  const rubber = tyre(),
    branding = decal('B L A D E   G T   I I');
  for (const s of [-1, 1]) {
    const front = s > 0,
      x = s * 532;
    const rim = part(front ? 'front_wheel' : 'rear_wheel', [x, 140, 0], [s * 32, 0, -s * 102]);
    wheel(rim, rubber);
    const shield = part(front ? 'front_fender' : 'rear_fender', [x, 140, 0], [0, 212, 0]);
    fender(shield, -s);
    const spring = part(
      front ? 'front_suspension' : 'rear_suspension',
      [x - s * 150, 251, 0],
      [-s * 32, 90, 245],
    );
    shock(spring);
    const knob = new Assembly();
    rebound(knob);
    for (const mesh of knob.group.children) {
      mesh.position.x *= 1.17;
      mesh.position.y -= front ? 9 : 4;
      mesh.scale.multiplyScalar(1.16);
      if (front) {
        const up = new T.Vector3(0, 1, 0);
        mesh.position.applyAxisAngle(up, 2.74);
        mesh.rotateOnWorldAxis(up, 2.74);
      }
    }
    knob.finish();
    const meshes = [...knob.group.children];
    meshes.forEach((m) => (m.name = spring.group.name));
    adjusters.push({ parent: spring.group, meshes });
    // Opposite disc sides at the two axles. Build in right-handed local coordinates
    // and turn the rear assembly around Y so normals and lettering stay correct.
    const brake = part(front ? 'front_arm' : 'swingarm', [x, 140, s * 76], [0, -38, s * 445]);
    const drive = part(
      front ? 'front_drive_arm' : 'rear_drive_arm',
      [x, 140, -s * 76],
      [0, -54, -s * 375],
    );
    arm(brake, -1, true);
    arm(drive, 1, false);
    nut(drive, 22);
    function reverse(a: Assembly) {
      for (const mesh of a.group.children) {
        mesh.position.applyAxisAngle(new T.Vector3(0, 1, 0), pi);
        mesh.rotateOnWorldAxis(new T.Vector3(0, 1, 0), pi);
      }
    }
    if (front) {
      rotor(rim, 56);
      brake.section = 'nut';
      nut(brake, 22);
      brake.section = '';
      reverse(drive);
    } else {
      reverse(brake);
      const disc = part('rotor', [x, 140, -56], [0, 0, -159]);
      const fastener = part('axle_nut', [x, 140, -98], [0, -43, -586]);
      rotor(disc, 0);
      nut(fastener);
      reverse(disc);
      reverse(fastener);
    }
  }
  const deck = part('deck', [0, 212, 0], [0, 42, 0]);
  deck.box([698, 91, 226], [0, 0, 0], paint, 10);
  deck.box([706, 10, 233], [0, -44, 0], trim, 4);
  deck.box([714, 9, 241], [0, 46, 0], cap, 4);
  // Replace the flat top of the rounded rubber block, keeping its bevel and underside.
  // Stacking a pad and a separate decal here causes depth flicker at viewing distance.
  const width = 700,
    depth = 229,
    thickness = 5,
    bevel = 2;
  const pad = deck.box([width, thickness, depth], [0, 52, 0], soft, bevel);
  const position = pad.geometry.getAttribute('position');
  const onTop = (i: number) => position.getY(i) === thickness / 2;
  const rim: number[] = [];
  for (let i = 0; i < position.count; i += 3) {
    if (onTop(i) && onTop(i + 1) && onTop(i + 2)) continue;
    rim.push(i, i + 1, i + 2);
  }
  pad.geometry.setIndex(rim);
  const top = new T.PlaneGeometry(width - 2 * bevel, depth - 2 * bevel);
  const rubberTop = grip(top.parameters.width, top.parameters.height);
  deck.mesh(top, rubberTop, [0, pad.position.y + thickness / 2, 0]).rotation.x = -pi / 2;
  for (const s of [-1, 1]) {
    deck.box([684, 7, 5], [0, 12, 113 * s], trim);
    for (const d of [-1, 1]) deck.box([161, 2, 5], [193 * d, 12, 115 * s], satin);
    deck.box([680, 3, 3], [0, -28, 113 * s], cap);
    const name = deck.mesh(new T.PlaneGeometry(191, 20), branding, [0, 11, 118 * s]);
    name.rotation.y = s < 0 ? pi : 0;
    for (const d of [-1, 1]) {
      const edge = outline([
        [358 * d, 43],
        [285 * d, 43],
        [264 * d, 18],
        [292 * d, -39],
        [358 * d, -39],
      ]);
      deck.plate(edge, s * 108, 21, trim, 3);
      const accent = outline([
        [345 * d, 40],
        [286 * d, 37],
        [253 * d, 17],
        [254 * d, 7],
        [314 * d, -36],
        [331 * d, -36],
        [284 * d, 10],
        [285 * d, 22],
      ]);
      deck.plate(accent, s * 121, 5, orange, 1.8);
      deck.bolt(270 * d, 14, s * 125, 6, s);
      deck.bolt(345 * d, -27, s * 119, 4, s);
      deck.section = (d > 0 ? 'front_signal' : 'rear_signal') + s;
      deck.disc(330 * d, 17, s * 122, 12, 6, cap);
      deck.disc(330 * d, 17, s * 126, 8, 2, orange);
      deck.ring(330 * d, 17, 126 * s, 8.5, 0.8, steel, 28);
      deck.section = '';
      deck.disc(352 * d, 26, 97 * s, 7.4, 11, trim);
      deck.box([45, 73, 180], [337 * d, -1, 0], trim, 5);
      for (let i = 0; i < 5; i++) {
        const x = (i * 68 + 32) * d;
        deck.tube([x, 54, 104 * s], [x, 56, 104 * s], 3.7, steel, 6);
      }
    }
  }
  footrest(part('footrest', [-385, 331, 0], [152, 369, 175]));
  brakeLight(part('tail_lamp', [-409, 331, 0], [-86, 223, -389]));
  deck.box([39, 29, 25], [-256, -46, -85], trim);
  deck.tube([-256, -53, -85], [-308, -204, -157], 9, paint);
  deck.box([60, 9, 34], [-308, -207, -157], trim);
  deck.bolt(-256, -53, -99, 5, -1);
  deck.tube([-266, -80, -98], [-280, -122, -119], 12, trim, 16, 10);
  deck.box([53, 5, 29], [-308, -210, -157], soft);
  const battery = part('battery_pack', [-61, 212, 0], [0, -212, 0]);
  battery.box([493, 76, 188], [0, 0, 0], blue, 12);
  for (const s of [-1, 1]) {
    battery.box([28, 79, 192], [231 * s, 0, 0], trim, 8);
    battery.box([16, 77, 190], [144 * s, 0, 0], soft);
    battery.pipe(
      [
        [242, 9 * s, 0],
        [266, 5 * s, 0],
        [286, 4 * s, 12],
      ],
      3,
      s > 0 ? tail : trim,
    );
  }
  battery.box([16, 21, 12], [288, 0, 13], orange);
  battery.mesh(new T.PlaneGeometry(127, 19), decal('60 V    30 Ah'), [0, 0, 94.5]);
  const controller = part('controller', [258, 212, 0], [26, -186, 169]);
  controller.box([111, 59, 157], [0, 0, 0], satin, 3);
  for (let i = -5; i <= 5; i++) controller.box([4, 9, 147], [i * 9, 33, 0], steel, 1);
  for (const s of [-1, 1]) controller.box([112, 61, 6], [0, 0, 78 * s], trim);
  const stem = part('stem', [352, 750, 0], [155, 52, 0]);
  const neck = new T.Shape();
  neck.moveTo(-49, -545);
  neck.quadraticCurveTo(-31, -387, 103, -366);
  neck.lineTo(107, -425);
  neck.quadraticCurveTo(22, -442, 13, -547);
  neck.closePath();
  for (const s of [-1, 1]) {
    stem.plate(neck, s * 45, 17, paint, 4);
    stem.bolt(2, -508, s * 56, 6, s);
    stem.bolt(74, -401, s * 56, 6, s);
  }
  stem.tube([85, -423, 0], [72, -323, 0], 42, paint);
  stem.tube([85, -419, 0], [82, -400, 0], 44, cap);
  stem.tube([83, -405, 0], [82, -399, 0], 44.5, satin);
  const axis = (height: number): P => [72 - (height + 323) * 0.154, height, 0];
  stem.tube(axis(-336), axis(472), 31, paint, 12);
  for (const h of [-323, -304, -216, 431, 455]) {
    stem.tube(axis(h), axis(h + 11), 35, cap, 32);
  }
  for (const s of [-1, 1]) {
    const stripe = stem.mesh(new T.PlaneGeometry(310, 23), branding, [15, 45, 31.4 * s]);
    stripe.rotation.z = -pi / 2 + 0.152;
    if (s === -1) stripe.rotateY(pi);

    stem.bolt(88, -298, 36 * s, 4, s);
    stem.bolt(-46, 419, 29 * s, 5, s);
  }
  stem.box([25, 94, 34], [97, -263, 0], orange, 6).rotation.z = 0.152;
  stem.box([17, 39, 39], [102, -212, 0], trim, 6).rotation.z = 0.152;
  stem.box([23, 24, 35], [102, -317, 0], cap, 4);
  collar(stem);
  steeringDamper(part('damper', [373, 365, 86], [65, 45, 265]));
  const bar = part('handlebar', [299, 1224, 0], [0, 154, 0]);
  bar.box([47, 52, 75], [0, 2, 0], paint, 6);
  bar.tube([0, 0, -60], [0, 0, 60], 15, cap);
  for (const s of [-1, 1]) {
    bar.pipe(
      [
        [0, 0, 39 * s],
        [1, 8, 90 * s],
        [-16, 48, 153 * s],
        [-32, 51, 246 * s],
      ],
      13,
      paint,
    );
    bar.tube([-32, 51, 208 * s], [-32, 51, 350 * s], 21, soft);
    bar.tube([-32, 51, 209 * s], [-32, 51, 219 * s], 22, orange);
    bar.tube([-32, 51, 338 * s], [-32, 51, 348 * s], 22, orange);
    bar.tube([-32, 51, 348 * s], [-32, 51, 354 * s], 20, trim, 32, 15);
    for (let i = 0; i < 18; i++) bar.ring(-32, 51, (223 + i * 6.4) * s, 21, 0.78, trim, 32);
    bar.box([54, 36, 39], [-18, 51, 187 * s], trim, 7);
    bar.tube([-1, 69, 185 * s], [-1, 73, 185 * s], 6, steel, 6);
    bar.pipe(
      [
        [3, 54, 186 * s],
        [29, 51, 207 * s],
        [38, 50, 253 * s],
        [42, 50, 293 * s],
        [48, 50, 310 * s],
      ],
      4.8,
      cap,
    );
    const harness: P[] = [
      [10, 48, 182 * s],
      [74, 28, 149 * s],
      [78, -13, 82 * s],
      [41, -90, 26 * s],
      [37, -145, 20 * s],
    ];
    bar.pipe(harness, 6, soft);
    const conduit = new T.CatmullRomCurve3(harness.map(v));
    for (let i = 0; i < 45; i++) {
      const t = i / 46;
      const band = bar.mesh(new T.TorusGeometry(6, 0.99, 5, 12), trim);
      band.position.copy(conduit.getPointAt(t));
      band.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), conduit.getTangentAt(t));
    }
    const loom: P[] = [
      [-19, 329, 20 * s],
      [5, 193, 25 * s],
      [34, 0, 21 * s],
      [31, -225, 43 * s],
      [8, -333, 61 * s],
      [-6, -394, 62 * s],
      [16, -448, 89 * s],
      [-1, -500, 99 * s],
    ];
    stem.pipe(loom, 5.3, trim, 60);
    const sheath = new T.CatmullRomCurve3(loom.map(v));
    for (let i = 0; i < 58; i++) {
      const t = 0.67 + (0.33 * i) / 58;
      const rib = stem.mesh(new T.TorusGeometry(5.2, 1.08, 5, 12), cap);
      rib.position.copy(sheath.getPointAt(t));
      rib.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), sheath.getTangentAt(t));
    }
  }
  const brakeLine: P[] = [
    [32, -209, 45],
    [8, -279, 68],
    [30, -336, 75],
    [58, -387, 64],
    [98, -468, 68],
    [105, -510, 67],
  ];
  stem.pipe(brakeLine, 4, trim, 64);
  const coil = new T.CatmullRomCurve3(brakeLine.map(v));
  for (let i = 0; i < 72; i++) {
    const rib = stem.mesh(new T.TorusGeometry(4.1, 1.3, 6, 12), cap);
    rib.position.copy(coil.getPointAt(i / 72));
    rib.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), coil.getTangentAt(i / 72));
  }
  bar.tube([0, 5, 0], [-4, 39, 0], 16, paint);
  bar.box([80, 21, 103], [-2, 33, 0], trim, 7).rotation.z = 0.3;
  bar.box([71, 6, 94], [-6, 46, 0], glass, 3).rotation.z = 0.3;
  const display = bar.mesh(new T.PlaneGeometry(56, 24), decal('00'), [-7, 49.8, 0]);
  display.rotation.set(-pi / 2, pi / 2, 0.3, 'ZXY');
  const light = part('front_light', [384, 1075, 0], [221, 0, 100]);
  light.box([74, 53, 106], [0, 0, 0], trim, 9);
  light.box([77, 48, 102], [0, 0, 0], paint, 7);
  light.box([61, 18, 30], [-39, -28, 0], cap);
  for (const s of [-1, 1]) {
    light.tube([37, 0, 24 * s], [42, 0, 24 * s], 21, cap);
    light.tube([42, 0, 24 * s], [43, 0, 24 * s], 18, steel);
    light.tube([43, 0, 24 * s], [45, 0, 24 * s], 15, white);
    for (const side of [-1, 1])
      light.tube([38, 18 * side, 42 * s], [40, 18 * side, 42 * s], 2.7, satin, 6);
  }
  batches.forEach((b) => b.finish());
  for (const id of ids) if (!components[id]) throw new Error(id);
  function setKit(adjustable: boolean) {
    root.userData.suspension = adjustable ? 'rebound' : 'standard';
    for (const { parent, meshes } of adjusters) {
      if (adjustable) parent.add(...meshes);
      else parent.remove(...meshes);
    }
  }
  setKit(false);
  return { root, components, setKit };
}
