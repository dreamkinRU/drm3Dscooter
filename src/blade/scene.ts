import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildModel } from './model';
import { ids, parts, rear, normalMotion, type Id, type Settings } from './parts';

export function createScene(host: HTMLElement, pick: (id: Id) => void) {
  const { root, components } = buildModel();
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(33, 1, 0.005, 60);
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  const pmrem = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room).texture;
  room.dispose();
  pmrem.dispose();
  const key = new T.DirectionalLight(0xfff6ef, 1.55);
  key.position.set(1, 3, 4);
  scene.add(key, new T.HemisphereLight(0xdce9ff, 0xaabbd0, 0.83), root);
  const canvas = renderer.domElement;
  canvas.setAttribute(
    'aria-label',
    'Интерактивная 3D-схема. Вращайте перетаскиванием, выбирайте детали нажатием.',
  );
  host.append(canvas);
  const orbit = new OrbitControls(camera, canvas);
  orbit.minDistance = 0.2;
  orbit.maxDistance = 9;
  const badge = document.createElement('span');
  badge.className = 'label on focus3d';
  host.append(badge);
  let selectedId: Id = 'rear_wheel';
  const anchors = ids.map((id) =>
    new T.Box3()
      .setFromObject(components[id].node)
      .getCenter(new T.Vector3())
      .sub(components[id].origin),
  );
  const render = () => {
    if (!host.clientWidth) return;
    renderer.render(scene, camera);
    const position = components[selectedId].node
      .localToWorld(anchors[ids.indexOf(selectedId)].clone())
      .project(camera);
    badge.hidden = Math.abs(position.x) > 1 || Math.abs(position.y) > 1 || Math.abs(position.z) > 1;
    badge.style.left =
      Math.max(
        8,
        Math.min(
          host.clientWidth - badge.offsetWidth - 8,
          ((position.x + 1) * host.clientWidth) / 2 - badge.offsetWidth / 2,
        ),
      ) + 'px';
    badge.style.top =
      Math.max(
        68,
        Math.min(
          host.clientHeight - 85,
          ((1 - position.y) * host.clientHeight) / 2 - Math.min(115, host.clientHeight * 0.2),
        ),
      ) + 'px';
  };
  orbit.addEventListener('change', render);
  function size() {
    if (!host.clientWidth) return;
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    render();
  }
  new ResizeObserver(size).observe(host);
  let isolated = false;
  function reset() {
    size();
    const center = isolated ? new T.Vector3(-0.5, 0.23, 0.12) : new T.Vector3(0, 0.68, 0);
    const direction = isolated ? new T.Vector3(1, 0.32, 0.72) : new T.Vector3(0.69, 0.31, 1);
    const distance = (isolated ? 1.39 : 3.26) * Math.max(1, 1 / camera.aspect);
    camera.position.copy(center).addScaledVector(direction.normalize(), distance);
    orbit.target.copy(center);
    orbit.update();
    render();
  }
  const ray = new T.Raycaster();
  let start = [0, 0];
  canvas.addEventListener('pointerdown', (e) => (start = [e.clientX, e.clientY]));
  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return;
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2),
      camera,
    );
    const hit = ray.intersectObjects(root.children.filter((c) => c.visible))[0];
    if (hit) pick(hit.object.parent!.name as Id);
  });
  let frame = 0;
  const factors = ids.map(() => 0);
  function display(
    selected: Id,
    onlyRear: boolean,
    factor: number,
    settings: Settings,
    animate = false,
  ) {
    cancelAnimationFrame(frame);
    selectedId = selected;
    badge.textContent = parts[selected].name;
    const change = isolated !== onlyRear;
    isolated = onlyRear;
    if (change) reset();
    const initial = [...factors],
      start = performance.now();
    ids.forEach((id) => {
      const node = components[id].node;
      node.visible = !isolated || rear(id);
      node.children.forEach((child) => {
        const mat = (child as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>).material;
        mat.emissive.setHex(id === selected ? 0x2d0b00 : 0);
      });
    });
    function update(now: number) {
      let more = false;
      ids.forEach((id, i) => {
        const { node, origin, spread } = components[id];
        const opts = settings[id] ?? normalMotion;
        const t =
          animate && !matchMedia('(prefers-reduced-motion: reduce)').matches
            ? Math.min(1, Math.max(0, (now - start) / opts.duration))
            : 1;
        if (t < 1 && node.visible) more = true;
        const f = (factors[i] = T.MathUtils.lerp(initial[i], factor, t * t * (3 - 2 * t)));
        const v = spread.clone();
        if (opts.mode === 'vertical') v.set(0, (spread.y < 0 ? -1 : 1) * spread.length(), 0);
        if (opts.mode === 'radial')
          v.copy(origin)
            .sub(isolated ? new T.Vector3(-0.502, 0.15, 0) : new T.Vector3(0, 0.55, 0))
            .setLength(spread.length());
        v.applyAxisAngle(new T.Vector3(0, 1, 0), T.MathUtils.degToRad(opts.yaw));
        node.position.copy(origin).addScaledVector(v, (f * opts.strength) / 100);
        node.rotation.y = f * T.MathUtils.degToRad(opts.spin);
      });
      render();
      if (more) frame = requestAnimationFrame(update);
    }
    update(start);
  }
  reset();
  return {
    display,
    reset,
    zoom(n: number) {
      const pos = camera.position.sub(orbit.target);
      pos
        .setLength(T.MathUtils.clamp(pos.length() * n, orbit.minDistance, orbit.maxDistance))
        .add(orbit.target);
      orbit.update();
    },
    async exportGLB() {
      const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
      const copy = root.clone();
      copy.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          obj.material = obj.material.clone();
          obj.material.emissive.setHex(0);
        }
      });
      const bytes = await new GLTFExporter().parseAsync(copy, { binary: true, onlyVisible: true });
      return new Blob([bytes as ArrayBuffer], { type: 'model/gltf-binary' });
    },
  };
}
