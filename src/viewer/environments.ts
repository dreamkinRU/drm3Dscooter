import * as THREE from 'three';
import type { EnvironmentPreset } from './types';

/**
 * Процедурные «реальные» окружения: улица, гараж, комната.
 * Каждое — группа примитивов (пол, стены, «здания»), без текстур и внешних ассетов.
 */

function mat(color: number, roughness = 0.9): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
}

/** Улица: асфальтовая плоскость, небо, туман и «дома» по периметру. */
function buildStreet(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'env-street';
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), mat(0x2b2e35, 1));
  asphalt.rotation.x = -Math.PI / 2;
  g.add(asphalt);
  // разметка
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xd8d2c4 });
  for (let i = -2; i <= 2; i += 1) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 4), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(i * 4, 0.01, 0);
    g.add(line);
  }
  // «дома» вокруг
  const buildingCols = [0x4a4f5a, 0x565b66, 0x3f444e, 0x5d6470];
  const spots: [number, number, number, number, number][] = [
    [-9, -12, 6, 8, 5], [8, -14, 7, 10, 6], [12, 6, 5, 7, 4], [-11, 9, 6, 9, 5],
    [4, 14, 8, 6, 4], [-6, 16, 5, 8, 6], [15, -4, 6, 9, 5], [-16, -2, 7, 7, 5],
  ];
  spots.forEach(([x, z, w, h, d], i) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(buildingCols[i % buildingCols.length], 0.95));
    b.position.set(x, h / 2, z);
    g.add(b);
  });
  return g;
}

/** Гараж: бетонный пол, стены, приглушённый свет. */
function buildGarage(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'env-garage';
  const W = 7, H = 3.2, D = 8;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0x33363d, 1));
  floor.rotation.x = -Math.PI / 2;
  g.add(floor);
  const wallM = mat(0x454a54, 1);
  const mkWall = (w: number, h: number, x: number, y: number, z: number, ry = 0): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallM);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    return m;
  };
  g.add(mkWall(W, H, 0, H / 2, -D / 2, 0));
  g.add(mkWall(W, H, 0, H / 2, D / 2, Math.PI));
  g.add(mkWall(D, H, -W / 2, H / 2, 0, Math.PI / 2));
  g.add(mkWall(D, H, W / 2, H / 2, 0, -Math.PI / 2));
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0x2c2f36, 1));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = H;
  g.add(ceil);
  // верстак у стены
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2, 0.9, 0.8), mat(0x5a4632, 0.8));
  bench.position.set(-2.2, 0.45, -3.2);
  g.add(bench);
  return g;
}

/** Комната (дом): деревянный пол, стены, тёплое окно. */
function buildRoom(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'env-room';
  const W = 6, H = 3, D = 6;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0x6b4f35, 0.7));
  floor.rotation.x = -Math.PI / 2;
  g.add(floor);
  const wallM = mat(0x9a917f, 0.95);
  const mkWall = (w: number, h: number, x: number, y: number, z: number, ry: number): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallM);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    return m;
  };
  g.add(mkWall(W, H, 0, H / 2, -D / 2, 0));
  g.add(mkWall(W, H, 0, H / 2, D / 2, Math.PI));
  g.add(mkWall(D, H, -W / 2, H / 2, 0, Math.PI / 2));
  g.add(mkWall(D, H, W / 2, H / 2, 0, -Math.PI / 2));
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0xd8d2c4, 0.95));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = H;
  g.add(ceil);
  // «окно» со светом на задней стене
  const windowGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.2),
    new THREE.MeshBasicMaterial({ color: 0xfff2d8 }),
  );
  windowGlow.position.set(0, 1.7, -D / 2 + 0.01);
  g.add(windowGlow);
  return g;
}

const BUILDERS: Partial<Record<EnvironmentPreset, () => THREE.Group>> = {
  street: buildStreet,
  garage: buildGarage,
  room: buildRoom,
};

/** Построить (лениво) и вернуть группу окружения для пресета; null для пресетов без доп. группы. */
export function buildEnvironment(preset: EnvironmentPreset): THREE.Group | null {
  const build = BUILDERS[preset];
  return build ? build() : null;
}

/** Фон сцены для пресета (null — прозрачный, виден CSS-градиент). */
export function environmentBackground(preset: EnvironmentPreset): THREE.Color | null {
  switch (preset) {
    case 'street':
      return new THREE.Color(0x87a8c8);
    case 'garage':
      return new THREE.Color(0x14161a);
    case 'room':
      return new THREE.Color(0x1c1a17);
    case 'studio':
      return new THREE.Color(0x141a24);
    case 'night':
      return new THREE.Color(0x0a0f1a);
    default:
      return null;
  }
}

/** Туман для пресета (улица — даль). */
export function environmentFog(preset: EnvironmentPreset): THREE.Fog | null {
  return preset === 'street' ? new THREE.Fog(0x87a8c8, 18, 55) : null;
}
