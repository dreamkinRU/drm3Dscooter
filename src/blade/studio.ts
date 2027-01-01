import type { Background } from './background';
import * as T from 'three';

// A dark studio with strip lights. PMREM prefilters reflections for each finish.
export function studio(renderer: T.WebGLRenderer, scene: T.Scene) {
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const rig = new T.Scene();
  rig.background = new T.Color().setRGB(0.028, 0.03, 0.034);
  function softbox(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    intensity: number,
    tint: number,
  ) {
    const card = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ color: new T.Color(tint).multiplyScalar(intensity) }),
    );
    card.position.set(x, y, z);
    card.lookAt(0, 0, 0);
    rig.add(card);
  }
  softbox(-3, 4, 1, 1.8, 7, 5.5, 0xf2f6ff);
  softbox(4, 2, 1.5, 1.4, 6, 6, 0xfff9f1);
  softbox(-1, 4, -3, 8, 2, 6, 0xe6efff);
  softbox(-3, 0, -3, 0.5, 6, 9, 0xc0d5ff);
  softbox(0, 1, 5, 7, 1.2, 2.1, 0xfff6e8);
  softbox(-4, -1.7, 4, 4, 2.4, 0.85, 0xfffcf4);
  softbox(0, -5, 0, 10, 10, 0.21, 0xc2cbde);
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(rig, 0.035).texture;
  pmrem.dispose();
  rig.traverse((m) => {
    if (m instanceof T.Mesh) {
      m.geometry.dispose();
      m.material.dispose();
    }
  });
  const key = new T.DirectionalLight(0xfff1de, 2.1);
  key.position.set(1.7, 3.8, 1.6);
  key.target.position.set(0, 0.51, 0);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: 1, far: 7 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.normalBias = 0.001;
  key.shadow.bias = -0.00012;
  key.shadow.radius = 3;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const rim = new T.DirectionalLight(0xbcd8ff, 2.25);
  rim.position.set(-1, 2, -3);
  const hemisphere = new T.HemisphereLight(0xfffaf0, 0xacc5e0, 0.46);
  scene.add(key, key.target, rim, hemisphere);
  // Contact shadows stay on the ground when the camera moves. Hide for exploded views.
  const floor = new T.Group();
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#000');
  g.addColorStop(0.38, '#0009');
  g.addColorStop(1, '#0000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new T.CanvasTexture(c);
  function contact(x: number, length: number, width: number, opacity: number) {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(length, width),
      new T.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, -0.001, 0);
    floor.add(mesh);
  }
  contact(0, 2, 0.75, 0.73);
  for (const x of [-0.532, 0.532]) {
    contact(x, 0.29, 0.15, 0.96);
    contact(x, 0.12, 0.08, 0.91);
  }
  scene.add(floor);
  const presets = {
    studio: [1, 0.92, 0xfff1de, 2.1, 0xc5d7ff, 2.5, 0.36, 0],
    pearl: [1.12, 1.24, 0xfaffff, 1.75, 0xfffcf4, 1.5, 0.74, 0.67],
    night: [0.94, 0.74, 0xd7e9ff, 1.75, 0x9ecfff, 4.1, 0.22, -0.85],
    sand: [1.04, 1.05, 0xffd5a5, 2.65, 0xffebce, 1.85, 0.44, 1.45],
  };
  function lighting(preset: Background) {
    const [exposure, env, keyColor, k, rimColor, r, fill, angle] = presets[preset];
    renderer.toneMappingExposure = exposure;
    scene.environmentIntensity = env;
    scene.environmentRotation.y = angle;
    key.color.setHex(keyColor);
    key.intensity = k;
    rim.color.setHex(rimColor);
    rim.intensity = r;
    hemisphere.intensity = fill;
  }
  return { floor, lighting };
}
