import * as THREE from 'three';

/**
 * Лёгкий «пол» под моделью: диск + мягкая контактная тень (canvas-текстура).
 * Намеренно без shadow map и лишней геометрии — окружение «комната» убирали из-за лагов.
 */
export function createGround(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ground';

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(1, 72),
    new THREE.MeshStandardMaterial({ color: 0x151a23, roughness: 0.95, metalness: 0 }),
  );
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.26)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  group.add(shadow);

  // сетка-перекрестие для пресета «Сетка» (видимость переключает environment)
  const grid = new THREE.GridHelper(10, 20, 0x2a3442, 0x1a2230);
  grid.position.y = 0.001;
  grid.visible = false;
  group.add(grid);

  group.visible = false;
  return group;
}

/** Ставит грунт под модель: y = нижняя грань bbox, радиус и тень от размеров модели. */
export function updateGround(group: THREE.Group, root: THREE.Object3D): void {
  const bbox = new THREE.Box3().setFromObject(root);
  if (bbox.isEmpty()) return;
  const size = bbox.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.z);
  const floor = group.children[0] as THREE.Mesh;
  floor.scale.setScalar(span * 1.8 + 0.6);
  const shadow = group.children[1] as THREE.Mesh;
  shadow.scale.setScalar(span * 0.8 + 0.2);
  const grid = group.children[2] as THREE.GridHelper | undefined;
  if (grid) grid.scale.setScalar(span * 0.9 + 0.3);
  group.position.y = bbox.min.y + 0.001;
  group.visible = true;
}
