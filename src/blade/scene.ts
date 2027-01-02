import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ArSession } from '../ar-mode';
import { buildModel } from './model';
import { studio } from './studio';
import type { Marker, Filter } from './markers';
import { labels } from './labels';
import { ids, rear, normalMotion, type Id, type Settings } from './parts';

const up = new T.Vector3(0, 1, 0);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function createScene(
  host: HTMLElement,
  pick: (id: Id) => void,
  open: (marker: Marker) => void,
  clear: () => void,
) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(26, 1, 0.001, 80);
  const { floor, lighting } = studio(renderer, scene);
  const { root, components, setKit } = buildModel();
  scene.add(root);
  const canvas = renderer.domElement;
  canvas.setAttribute(
    'aria-label',
    'Нажмите на деталь, чтобы вращать вокруг неё. Двойное нажатие приближает деталь.',
  );
  host.append(canvas);
  const orbit = new OrbitControls(camera, canvas);
  orbit.minDistance = 0.048;
  orbit.maxDistance = 12;
  orbit.rotateSpeed = 0.75;
  orbit.zoomSpeed = 0.84;
  orbit.zoomToCursor = true;
  const annotate = labels(host, open);
  const bounds = Object.fromEntries(
    ids.map((id) => {
      const box = new T.Box3();
      for (const mesh of components[id].node.children) box.union((mesh as T.Mesh).geometry.boundingBox!);
      return [id, box];
    }),
  ) as Record<Id, T.Box3>;
  let selected: Id = 'rear_wheel',
    onlyRear = false,
    solo = false,
    editor = false,
    auto = false;
  let first = true,
    manual = false,
    turn = 0,
    flight = 0,
    frame = 0,
    drawId = 0;
  let immersive = false;
  let activeAR: ArSession | undefined;
  let switchCamera = false;
  let pinned = false;
  let filter: Filter = 'off',
    section: string | undefined;
  const snapshot = () => ({
    position: camera.position.clone(),
    target: orbit.target.clone(),
    manual,
    pinned,
    pivot: pivotPoint.clone(),
  });
  let signalSide = 1;
  let saved: ReturnType<typeof snapshot> | undefined;
  let picked = false;
  const pivotPoint = new T.Vector3();
  const partCenter = () =>
    components[selected].node.localToWorld(bounds[selected].getCenter(new T.Vector3()));
  const previousRotation = camera.quaternion.clone();
  // OrbitControls always looks at its target. Translate both points by the
  // difference between rotation about that target and about the off-axis part.
  orbit.addEventListener('change', () => {
    if (pinned && !previousRotation.equals(camera.quaternion)) {
      const turn = camera.quaternion.clone().multiply(previousRotation.clone().invert());
      const delta = pivotPoint.clone().sub(orbit.target);
      delta.sub(delta.clone().applyQuaternion(turn));
      camera.position.add(delta);
      orbit.target.add(delta);
    }
    previousRotation.copy(camera.quaternion);
    invalidate();
  });
  const highlights = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>();
  function renderSelection() {
    const originals = new Map<T.Mesh, T.MeshStandardMaterial>();
    if (picked && !solo)
      for (const child of components[selected].node.children) {
        const mesh = child as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
        const base = mesh.material;
        let tint = highlights.get(base);
        if (!tint) {
          tint = base.clone();
          tint.emissive.add(new T.Color(0x9b4916));
          highlights.set(base, tint);
        }
        originals.set(mesh, base);
        mesh.material = tint;
      }
    try {
      renderer.render(scene, camera);
    } finally {
      originals.forEach((base, mesh) => (mesh.material = base));
    }
  }
  function releasePivot() {
    pinned = false;
    orbit.zoomToCursor = true;
  }
  function pivot() {
    cancelAnimationFrame(flight);
    manual = pinned = true;
    orbit.zoomToCursor = false;
    pivotPoint.copy(partCenter());
    previousRotation.copy(camera.quaternion);
    invalidate();
  }
  let shot = 'all';
  function closeup() {
    cancelAnimationFrame(flight);
    const tail = shot === 'tail';
    const direction = tail ? new T.Vector3(-1, 0.65, -0.57) : new T.Vector3(0.7, 0.36, 1);
    const distance = (tail ? 0.675 : 0.91) * Math.max(1, 1.1 / camera.aspect);
    if (tail) orbit.target.set(-0.387, 0.269, 0);
    else orbit.target.set(0.372, 0.335, 0.05);
    camera.position.copy(orbit.target).addScaledVector(direction.normalize(), distance);
    orbit.update();
    invalidate();
  }
  const factors = ids.map(() => 0);
  function draw() {
    drawId = 0;
    if (immersive || !host.clientWidth || !host.clientHeight) return;
    renderSelection();
    annotate(picked && !solo ? selected : null, solo ? 'off' : filter, ({ id, section }) => {
      if (!components[id].node.visible) return null;
      const anchor = bounds[id].getCenter(new T.Vector3());
      if (id === 'rear_fender' || id === 'front_fender') anchor.set(0, 0.162, 0);
      if (id === 'handlebar') anchor.set(0, 0.024, 0);
      if (id === 'rotor') anchor.y += 0.07;
      if (id === 'footrest') anchor.set(0, 0.021, 0);
      if (id === 'deck') anchor.set(0, 0.055, 0);
      if (id === 'front_wheel' || id === 'rear_wheel')
        anchor.set(0, -0.105, Math.sign(camera.position.z) * 0.044);
      if (id === 'rear_drive_arm' || id === 'swingarm') anchor.set(0.137, 0.046, 0);
      if (section) {
        const side = camera.position.z < 0 ? -1 : 1;
        switch (section) {
          case 'front_signal':
          case 'rear_signal':
            anchor.set(section === 'front_signal' ? 0.33 : -0.33, 0.017, side * 0.126);
            break;
          case 'nut':
            anchor.set(0, 0, 0.03);
            break;
          case 'tire':
            anchor.set(0.128, 0, 0.026 * side);
            break;
          case 'bolts':
            anchor.set(-0.064, 0.037, 0.04 * side);
            break;
          case 'motor':
            anchor.set(0, 0.028, 0.042 * side);
            break;
        }
      }
      const p = components[id].node.localToWorld(anchor).project(camera);
      if (p.z < -1 || p.z > 1) return null;
      return { x: ((1 + p.x) * host.clientWidth) / 2, y: ((1 - p.y) * host.clientHeight) / 2 };
    });
  }
  function invalidate() {
    if (!drawId) drawId = requestAnimationFrame(draw);
  }

  orbit.addEventListener('start', () => {
    cancelAnimationFrame(flight);
  });
  canvas.addEventListener(
    'wheel',
    () => {
      manual = true;
    },
    { passive: true },
  );
  canvas.addEventListener('pointermove', (e) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) start = undefined;
    if (e.buttons && !start) manual = true;
  });
  const facing = () => camera.position.clone().sub(orbit.target).normalize();
  function defaultDirection() {
    return (
      onlyRear
        ? new T.Vector3(1, 0.32, -0.94)
        : host.clientWidth < 650 && host.clientHeight > host.clientWidth * 1.6
          ? new T.Vector3(1.7, 0.42, 1)
          : new T.Vector3(0.69, 0.235, 1)
    ).normalize();
  }
  // Fit transformed geometry into the area clear of the toolbars, keeping a stable orbit pivot.
  function fit(direction: T.Vector3, focus = false, animate = false) {
    if (!host.clientWidth || !host.clientHeight) return;
    cancelAnimationFrame(flight);
    const h = host.clientHeight,
      w = host.clientWidth;
    const right = up.clone().cross(direction).normalize(),
      vertical = direction.clone().cross(right);
    const horizontalMargin = solo ? 24 : w < 650 ? (h > w * 1.6 && !focus ? 44 : 34) : 82;
    const top = w < 650 ? 56 : 30,
      bottom = editor ? (w < 650 ? 56 : 94) : w < 650 ? 42 : 40;
    const yScale =
      Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * Math.max(0.32, 1 - (top + bottom) / h);
    const xScale =
      Math.tan(T.MathUtils.degToRad(camera.fov / 2)) *
      camera.aspect *
      Math.max(0.45, 1 - (horizontalMargin * 2) / w);
    const box = new T.Box3();
    const points: T.Vector3[] = [];
    for (const id of ids) {
      const { node } = components[id];
      if (!node.visible || (focus && id !== selected)) continue;
      node.updateMatrix();
      for (const child of node.children) {
        if (!child.visible) continue;
        const mesh = child as T.Mesh;
        const pos = mesh.geometry.attributes.position;
        const stride = solo ? 1 : Math.max(1, Math.floor(pos.count / 480));
        for (let i = 0; i < pos.count; i += stride) {
          const v = new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(node.matrix);
          box.expandByPoint(v);
          points.push(v);
        }
      }
    }
    const center =
      focus && !solo
        ? components[selected].node.localToWorld(bounds[selected].getCenter(new T.Vector3()))
        : box.getCenter(new T.Vector3());
    let distance = 0.08;
    for (const p of points) {
      p.sub(center);
      distance = Math.max(
        distance,
        p.dot(direction) + Math.max(Math.abs(p.dot(right)) / xScale, Math.abs(p.dot(vertical)) / yScale),
      );
    }
    if (solo) {
      // A sphere keeps the whole component inside the viewport through a full turn.
      let radius = 0;
      for (const p of points) radius = Math.max(radius, p.length());
      distance = Math.max(distance, radius / Math.sin(Math.atan(Math.min(xScale, yScale))));
    }
    distance *= focus ? 1.18 : 1.034;
    const start = camera.position.clone(),
      previous = orbit.target.clone(),
      end = center.clone().addScaledVector(direction, distance);
    const now = performance.now();
    function move(t: number) {
      const r = animate && !reduced() ? Math.min(1, Math.max(0, (t - now) / 370)) : 1;
      const f = r * r * (3 - 2 * r);
      orbit.target.lerpVectors(previous, center, f);
      camera.position.lerpVectors(start, end, f);
      orbit.update();
      invalidate();
      if (r < 1) flight = requestAnimationFrame(move);
    }
    move(now);
  }
  function reset() {
    releasePivot();
    manual = false;
    fit(defaultDirection());
  }
  function resize() {
    if (immersive) return;
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    // Use the same projection in the catalogue and exploded view.
    const offset = w < 650 ? 0 : 5;
    camera.setViewOffset(w, h, !solo && w < 650 ? 18 : 0, solo ? 0 : offset, w, h);
    renderer.setPixelRatio(Math.min(2, Math.max(1.25, devicePixelRatio), Math.sqrt(3600000 / (w * h))));
    renderer.setSize(w, h, false);
    if (!first && !manual) {
      if (solo || shot === 'all') fit(facing());
      else closeup();
    }
    invalidate();
  }
  new ResizeObserver(resize).observe(host);
  function focus() {
    pivot();
    fit(facing(), true, true);
  }

  const ray = new T.Raycaster();
  const pointers = new Set<number>();
  let start: T.Vector2 | undefined;
  canvas.addEventListener('pointerdown', (e) => {
    pointers.add(e.pointerId);
    start = pointers.size === 1 && e.button === 0 ? new T.Vector2(e.clientX, e.clientY) : undefined;
  });
  canvas.addEventListener('pointercancel', (e) => {
    pointers.delete(e.pointerId);
    start = undefined;
  });
  canvas.addEventListener('pointerup', (e) => {
    pointers.delete(e.pointerId);
  });
  canvas.addEventListener('click', (e) => {
    // The second click is handled by the explicit double-click zoom.
    if (!start || e.detail > 1 || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) return;
    start = undefined;
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2),
      camera,
    );
    const hit = ray.intersectObjects(root.children.filter((c) => c.visible))[0];
    if (!hit) clear();
    else if (!solo) pick(hit.object.parent!.name as Id);
  });
  canvas.ondblclick = () => {
    if (picked && !solo) focus();
  };
  function display(
    id: Id,
    rearOnly: boolean,
    factor: number,
    settings: Settings,
    animate = false,
    editing = true,
    alone = false,
    preset = 'all',
    kit = false,
    show: Filter,
    hasSelection = false,
    choosing = false,
    sub?: string,
  ) {
    filter = show;
    if (!hasSelection && pinned) releasePivot();
    if (alone && !solo) {
      signalSide = camera.position.z < 0 ? -1 : 1;
      if (!first) saved = snapshot();
    }
    const restore = solo && !alone ? saved : undefined;
    if (!alone) saved = undefined;
    picked = hasSelection;
    cancelAnimationFrame(frame);
    if (kit !== (root.userData.suspension === 'rebound')) setKit(kit);
    const switching = !first && editor !== editing;
    const change =
      solo !== alone ||
      (alone && (section !== sub || selected !== id)) ||
      (!(choosing && !first) && !switching && (first || shot !== preset || onlyRear !== rearOnly));
    if (switching) cancelAnimationFrame(flight);
    shot = preset;
    selected = id;
    onlyRear = rearOnly;
    editor = editing;
    solo = alone;
    section = sub;

    if (change) {
      releasePivot();
      first = true;
      resize();
      first = false;
      manual = false;
    }
    const initial = [...factors],
      start = performance.now();
    if (change) cancelAnimationFrame(flight);
    const signal = section?.endsWith('_signal');
    const meshSection = signal ? section + String(signalSide) : section;
    ids.forEach((key) => {
      const node = components[key].node;
      node.visible = solo ? key === id : !onlyRear || rear(key);
      for (const mesh of node.children)
        mesh.visible = !solo || !section || mesh.userData.section === meshSection;
    });
    const direction = solo
      ? new T.Vector3(0.58, 0.32, signal ? signalSide : 1).normalize()
      : defaultDirection();
    function update(now: number) {
      let more = false;
      ids.forEach((key, i) => {
        const { node, origin, spread } = components[key];
        const opts = settings[key] ?? normalMotion;
        const t = animate && !reduced() ? T.MathUtils.clamp((now - start) / opts.duration, 0, 1) : 1;
        if (t < 1 && node.visible) more = true;
        const f = (factors[i] = T.MathUtils.lerp(initial[i], factor, t * t * (3 - 2 * t)));
        const v = spread.clone();
        if (opts.mode === 'vertical') v.set(0, (spread.y < 0 ? -1 : 1) * spread.length(), 0);
        if (opts.mode === 'radial')
          v.copy(origin)
            .sub(onlyRear ? new T.Vector3(-0.532, 0.15, 0) : new T.Vector3(0, 0.55, 0))
            .setLength(spread.length());
        v.applyAxisAngle(up, T.MathUtils.degToRad(opts.yaw));
        node.position.copy(origin).addScaledVector(v, (f * opts.strength) / 100);
        node.rotation.y = f * T.MathUtils.degToRad(opts.spin);
      });
      floor.visible = !onlyRear && !solo && factor === 0 && !more;
      renderer.shadowMap.needsUpdate = true;
      if (pinned && !solo) {
        const center = partCenter();
        if (!switching && !choosing) {
          const motion = center.clone().sub(pivotPoint);
          camera.position.add(motion);
          orbit.target.add(motion);
        }
        pivotPoint.copy(center);
      } else if (change && !manual) {
        if (solo || shot === 'all') fit(direction);
        else closeup();
      }
      invalidate();
      if (more) frame = requestAnimationFrame(update);
    }
    update(start);
    if (restore) {
      releasePivot();
      camera.position.copy(restore.position);
      orbit.target.copy(restore.target);
      orbit.update();
      manual = restore.manual;
      if (restore.pinned && picked) {
        pinned = true;
        orbit.zoomToCursor = false;
        pivotPoint.copy(restore.pivot);
        previousRotation.copy(camera.quaternion);
      }
      invalidate();
    }
  }
  function spin(enabled: boolean) {
    cancelAnimationFrame(turn);
    auto = enabled;
    let last = performance.now();
    function tick(now: number) {
      if (!auto || immersive) return;
      if (host.clientWidth && !document.hidden && !pointers.size) {
        const delta = Math.min(0.05, (now - last) / 1000);
        camera.position
          .sub(orbit.target)
          .applyAxisAngle(up, delta * 0.34)
          .add(orbit.target);
        orbit.update();
      }
      last = now;
      turn = requestAnimationFrame(tick);
    }
    if (auto) tick(last);
  }
  return {
    display,
    pivot,
    stopAR() {
      if (!activeAR) return;
      switchCamera = true;
      activeAR.stop();
    },
    async startAR(onError: (error: unknown) => void, overlay: HTMLElement, openCamera: () => void) {
      if (immersive) return false;
      const arCamera = new T.PerspectiveCamera(60, camera.aspect, 0.01, 40);
      arCamera.position.y = 1.5;
      const showFloor = floor.visible;
      const shadows = renderer.shadowMap.enabled;
      const session = new ArSession(renderer, scene, arCamera, () => root, {
        // Blade geometry is already in metres. Match the native GLB/USDZ scale.
        targetHeight: new T.Box3().setFromObject(root).getSize(new T.Vector3()).y,
        onError,
        overlay: navigator.mediaDevices ? overlay : undefined,
        onStart() {
          immersive = true;
          activeAR = session;
          overlay.hidden = false;
          cancelAnimationFrame(turn);
          cancelAnimationFrame(flight);
          cancelAnimationFrame(frame);
          orbit.enabled = false;
          root.visible = floor.visible = renderer.shadowMap.enabled = false;
        },
        onEnd() {
          immersive = false;
          activeAR = undefined;
          overlay.hidden = true;
          orbit.enabled = root.visible = true;
          floor.visible = showFloor;
          renderer.shadowMap.enabled = shadows;
          renderer.shadowMap.needsUpdate = true;
          resize();
          spin(auto);
          if (switchCamera) {
            switchCamera = false;
            openCamera();
          }
        },
      });
      return session.start();
    },
    reset,
    focus,
    spin,
    lighting(preset: Parameters<typeof lighting>[0]) {
      lighting(preset);
      invalidate();
    },
    side() {
      releasePivot();
      manual = false;
      const n = facing();
      const direction = Math.abs(n.z) > 0.999 ? -Math.sign(n.z) : n.z < 0 ? -1 : 1;
      fit(new T.Vector3(0, 0, direction));
    },
    async exportGLB() {
      const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
      const bytes = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true });
      return new Blob([bytes as ArrayBuffer], { type: 'model/gltf-binary' });
    },
  };
}
