import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ids, type Id } from './parts';

// Approximate presentation geometry in metres. Not a source of fit or manufacturing dimensions.
type Point = [number, number, number];
const graphite = 0x343940,
  tire = 0x17191e,
  alloy = 0xb1b5b9,
  orange = 0xff690d;
const pi = Math.PI;
export function buildModel() {
  const root = new T.Group();
  const components = {} as Record<Id, { node: T.Group; origin: T.Vector3; spread: T.Vector3 }>;
  function part(id: Id, origin: Point, offset: Point) {
    const node = new T.Group();
    node.name = id;
    node.position.set(...origin);
    components[id] = { node, origin: node.position.clone(), spread: new T.Vector3(...offset) };
    root.add(node);
    return node;
  }
  function shape(parent: T.Group, g: T.BufferGeometry, color: number, at: Point = [0, 0, 0]) {
    const mesh = new T.Mesh(
      g,
      new T.MeshStandardMaterial({
        color,
        roughness: color === tire ? 0.85 : 0.45,
        metalness: color === alloy ? 0.72 : 0.12,
      }),
    );
    mesh.position.set(...at);
    mesh.name = parent.name;
    parent.add(mesh);
    return mesh;
  }
  function box(p: T.Group, size: Point, pos: Point, color: number, r = 0.005) {
    return shape(p, new RoundedBoxGeometry(...size, 2, r), color, pos);
  }
  function tube(p: T.Group, a: Point, b: Point, r: number, c: number, n = 32) {
    const p1 = new T.Vector3(...a),
      p2 = new T.Vector3(...b);
    const m = shape(p, new T.CylinderGeometry(r, r, p1.distanceTo(p2), n), c);
    m.position.lerpVectors(p1, p2, 0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), p2.sub(p1).normalize());
    return m;
  }
  function ring(p: T.Group, r: number, width: number, z: number, c: number) {
    return shape(p, new T.TorusGeometry(r, width, 10, 72), c, [0, 0, z]);
  }
  function brake(p: T.Group, z: number) {
    const disc = new T.Shape();
    disc.absarc(0, 0, 0.079, 0, pi * 2, false);
    function hole(x: number, y: number, r: number) {
      const cut = new T.Path();
      cut.absarc(x, y, r, 0, pi * 2, true);
      disc.holes.push(cut);
    }
    hole(0, 0, 0.017);
    for (let i = 0; i < 32; i++) {
      const a = (i * pi) / 16;
      hole(0.072 * Math.cos(a), 0.072 * Math.sin(a), 0.003);
      if (i % 4 === 0) hole(0.047 * Math.cos(a), 0.047 * Math.sin(a), 0.015);
    }
    shape(
      p,
      new T.ExtrudeGeometry(disc, { depth: 0.003, bevelEnabled: false, curveSegments: 18 }),
      alloy,
      [0, 0, z],
    );
  }
  for (const s of [-1, 1]) {
    const front = s > 0,
      x = s * 0.502;
    const wheel = part(front ? 'front_wheel' : 'rear_wheel', [x, 0.14, 0], [s * 0.07, 0, -0.045]);
    ring(wheel, 0.102, 0.038, 0, tire);
    tube(wheel, [0, 0, -0.04], [0, 0, 0.04], 0.094, graphite, 72);
    tube(wheel, [0, 0, -0.106], [0, 0, 0.106], 0.01, alloy);
    for (const side of [-1, 1]) {
      ring(wheel, 0.088, 0.003, side * 0.04, alloy);
      tube(wheel, [0, 0, 0.04 * side], [0, 0, 0.044 * side], 0.074, 0x24272b, 64);
      ring(wheel, 0.035, 0.002, side * 0.045, graphite);
      for (let i = 0; i < 10; i++) {
        const a = (i * pi) / 5,
          u = 0.081 * Math.cos(a),
          v = 0.081 * Math.sin(a);
        tube(wheel, [u, v, 0.04 * side], [u, v, 0.044 * side], 0.0035, alloy, 6);
      }
    }
    const tread = new T.BoxGeometry(0.012, 0.002, 0.034);
    for (let i = 0; i < 60; i++) {
      const a = (i * pi) / 30;
      for (const side of [-1, 1]) {
        const m = shape(wheel, tread, 0x202227, [
          0.136 * Math.cos(a),
          0.136 * Math.sin(a),
          side * 0.015,
        ]);
        m.rotation.set(0, side * 0.46, a - pi / 2, 'ZYX');
      }
    }
    const guard = part(front ? 'front_fender' : 'rear_fender', [x, 0.14, 0], [0, 0.25, 0]);
    const cover = new T.CylinderGeometry(0.163, 0.163, 0.098, 52, 1, true, -0.96, 1.92);
    cover.rotateX(-pi / 2);
    const shield = shape(guard, cover, graphite);
    shield.material.side = T.DoubleSide;
    for (const side of [-1, 1]) {
      tube(guard, [0, 0, 0.092 * side], [s * 0.052, 0.15, 0.051 * side], 0.006, graphite);
      shape(guard, new T.TorusGeometry(0.163, 0.004, 8, 40, 1.92), graphite, [
        0,
        0,
        side * 0.048,
      ]).rotation.z = pi / 2 - 0.96;
    }
    const suspension = part(
      front ? 'front_suspension' : 'rear_suspension',
      [x - s * 0.108, 0.23, 0],
      [0, 0.13, -0.19],
    );
    tube(suspension, [0, -0.064, 0], [0, 0.063, 0], 0.016, alloy);
    const coil = Array.from(
      { length: 161 },
      (_, i) =>
        new T.Vector3(
          0.025 * Math.cos((i * pi) / 10),
          -0.055 + (i * 0.11) / 160,
          0.025 * Math.sin((i * pi) / 10),
        ),
    );
    shape(suspension, new T.TubeGeometry(new T.CatmullRomCurve3(coil), 160, 0.0055, 8), graphite);
    const arm = front ? suspension : part('swingarm', [x, 0.14, 0.08], [0, -0.02, 0.37]);
    const ox = front ? 0.108 : 0,
      oy = front ? -0.09 : 0;
    for (const z of front ? [0.08, -0.08] : [0]) {
      const a: Point = [ox, oy, z],
        b: Point = [ox - s * 0.175, oy + 0.064, z],
        c: Point = [ox - s * 0.113, oy + 0.024, z],
        d: Point = [ox - s * 0.087, oy + 0.08, z];
      for (const [from, to] of [
        [a, c],
        [c, b],
        [b, d],
        [d, a],
      ])
        tube(arm, from, to, 0.019, orange, 8);
      for (const [u, v] of [a, b]) tube(arm, [u, v, z - 0.015], [u, v, z + 0.015], 0.022, orange);
    }
    if (front) brake(wheel, 0.054);
  }
  brake(part('rotor', [-0.502, 0.14, 0.054], [0, 0, 0.18]), 0);
  const nut = part('axle_nut', [-0.502, 0.14, 0.103], [0, -0.03, 0.5]);
  tube(nut, [0, 0, -0.01], [0, 0, 0.01], 0.017, alloy, 6);
  ring(nut, 0.017, 0.003, -0.012, graphite);
  const deck = part('deck', [0, 0.212, 0], [0, 0.035, 0]);
  box(deck, [0.72, 0.094, 0.24], [0, 0, 0], graphite, 0.018);
  box(deck, [0.69, 0.008, 0.22], [0, 0.048, 0], tire);
  for (const side of [-1, 1]) {
    box(deck, [0.58, 0.007, 0.004], [0, 0, side * 0.121], orange);
    for (const u of [-0.314, 0.314])
      box(deck, [0.026, 0.061, 0.01], [u, 0, side * 0.12], orange).rotation.z = u > 0 ? -0.5 : 0.5;
  }
  box(deck, [0.13, 0.043, 0.15], [-0.348, 0.068, 0], graphite).rotation.z = -0.42;
  box(part('battery_pack', [-0.061, 0.21, 0], [0, -0.21, 0]), [0.5, 0.073, 0.193], [0, 0, 0], 0x24649b);
  box(
    part('controller', [0.258, 0.21, 0], [0.03, -0.19, 0.17]),
    [0.114, 0.062, 0.157],
    [0, 0, 0],
    alloy,
  );
  const stem = part('stem', [0.356, 0.75, 0], [0.2, 0.03, 0]);
  tube(stem, [-0.06, -0.53, 0], [0.066, -0.39, 0], 0.045, graphite);
  tube(stem, [0.066, -0.39, 0], [-0.057, 0.51, 0], 0.033, graphite, 8);
  tube(stem, [0.064, -0.38, 0], [0.051, -0.293, 0], 0.04, tire);
  box(stem, [0.03, 0.085, 0.044], [0.09, -0.34, 0], orange);
  const bar = part('handlebar', [0.299, 1.258, 0], [0, 0.19, 0]);
  tube(bar, [0, 0, -0.34], [0, 0, 0.34], 0.014, graphite);
  for (const side of [-1, 1]) {
    tube(bar, [0, 0, 0.21 * side], [0, 0, 0.344 * side], 0.022, tire);
    tube(bar, [0, 0, 0.344 * side], [0, 0, 0.35 * side], 0.023, orange);
    tube(bar, [0, 0, 0.203 * side], [0.055, -0.02, 0.29 * side], 0.006, graphite);
    const cable = new T.CatmullRomCurve3([
      new T.Vector3(0, 0, 0.2 * side),
      new T.Vector3(0.12, -0.07, 0.15 * side),
      new T.Vector3(0.04, -0.2, 0),
    ]);
    shape(bar, new T.TubeGeometry(cable, 24, 0.004, 8), tire);
  }
  box(bar, [0.088, 0.028, 0.106], [0, 0.021, 0], tire).rotation.z = 0.22;
  const light = part('front_light', [0.384, 1.075, 0], [0.25, 0, 0.12]);
  box(light, [0.088, 0.059, 0.11], [0, 0, 0], graphite);
  for (const z of [-0.025, 0.025]) tube(light, [0.043, 0, z], [0.049, 0, z], 0.021, 0xf6faff);
  for (const id of ids) if (!components[id]) throw new Error(id);
  return { root, components };
}
