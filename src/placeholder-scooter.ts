import * as THREE from 'three';

/**
 * Плейсхолдер самоката из примитивов: работает, пока нет реального GLB.
 * Имена групп и мешей совпадают с ключами demoCatalog,
 * чтобы механика запчастей была идентичной настоящей модели.
 */

type PartId =
  | 'deck'
  | 'battery_pack'
  | 'stem'
  | 'handlebar'
  | 'front_wheel'
  | 'rear_wheel'
  | 'front_light'
  | 'rear_fender';

function partGroup(id: PartId): THREE.Group {
  const group = new THREE.Group();
  group.name = id;
  group.userData.partId = id;
  return group;
}

function boxMesh(
  w: number,
  h: number,
  d: number,
  color: number,
  partId: PartId,
): THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial> {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.35 }),
  );
  mesh.name = partId;
  mesh.userData.partId = partId;
  return mesh;
}

function cylinderMesh(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  color: number,
  partId: PartId,
): THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial> {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 24),
    new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.45 }),
  );
  mesh.name = partId;
  mesh.userData.partId = partId;
  return mesh;
}

export function buildPlaceholderScooter(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'scooter_placeholder';

  // Дека
  const deck = partGroup('deck');
  const deckMesh = boxMesh(0.18, 0.05, 0.9, 0x2f3542, 'deck');
  deckMesh.position.set(0, 0.28, 0.05);
  deck.add(deckMesh);

  // Батарея под декой
  const battery = partGroup('battery_pack');
  const batteryMesh = boxMesh(0.15, 0.07, 0.42, 0x273c75, 'battery_pack');
  batteryMesh.position.set(0, 0.215, 0.02);
  battery.add(batteryMesh);

  // Рулевая стойка (лёгкий наклон вперёд)
  const stem = partGroup('stem');
  const stemMesh = cylinderMesh(0.03, 0.03, 0.95, 0x8395a7, 'stem');
  stemMesh.position.set(0, 0.75, -0.42);
  stemMesh.rotation.x = -0.18;
  stem.add(stemMesh);

  // Руль
  const handlebar = partGroup('handlebar');
  const handlebarMesh = cylinderMesh(0.025, 0.025, 0.52, 0x2f3542, 'handlebar');
  handlebarMesh.rotation.z = Math.PI / 2;
  handlebarMesh.rotation.y = -0.18;
  handlebarMesh.position.set(0, 1.2, -0.51);
  handlebar.add(handlebarMesh);

  // Колёса
  const frontWheel = partGroup('front_wheel');
  const frontWheelMesh = cylinderMesh(0.18, 0.18, 0.08, 0x1e272e, 'front_wheel');
  frontWheelMesh.rotation.z = Math.PI / 2;
  frontWheelMesh.position.set(0, 0.18, -0.5);
  frontWheel.add(frontWheelMesh);

  const rearWheel = partGroup('rear_wheel');
  const rearWheelMesh = cylinderMesh(0.18, 0.18, 0.08, 0x1e272e, 'rear_wheel');
  rearWheelMesh.rotation.z = Math.PI / 2;
  rearWheelMesh.position.set(0, 0.18, 0.5);
  rearWheel.add(rearWheelMesh);

  // Фара
  const frontLight = partGroup('front_light');
  const frontLightMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 16, 16),
    new THREE.MeshStandardMaterial({
      color: 0xfff3b0,
      emissive: 0xffe57f,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    }),
  );
  frontLightMesh.name = 'front_light';
  frontLightMesh.userData.partId = 'front_light';
  frontLightMesh.position.set(0, 1.06, -0.56);
  frontLight.add(frontLightMesh);

  // Заднее крыло
  const rearFender = partGroup('rear_fender');
  const rearFenderMesh = boxMesh(0.2, 0.03, 0.24, 0x2f3542, 'rear_fender');
  rearFenderMesh.position.set(0, 0.4, 0.52);
  rearFender.add(rearFenderMesh);

  root.add(deck, battery, stem, handlebar, frontWheel, rearWheel, frontLight, rearFender);
  return root;
}
