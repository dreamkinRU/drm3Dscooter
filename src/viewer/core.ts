import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';
import { computeFocusPose, FLIGHT_DURATION_MS, smoothstep } from '../camera-flight';
import {
  ensureVertexNormals,
  liftBlackMaterials,
  normalizeModelScale,
  setDoubleSided,
  splitByMaterial,
} from '../model-prepare';
import { computeSplitX } from './compare';
import { buildEnvironment, environmentBackground, environmentFog } from './environments';
import { createGround, updateGround } from './ground';
import type { EnvironmentPreset, ViewMode } from './types';
import type { LightingSettings } from './types';
import type { Viewer } from './index';

// Ускорение рейкаста через BVH: без этого клик по тяжёлой геометрии
// перебирает все треугольники и заметно теряет секунды.
const meshPrototype = THREE.Mesh.prototype as unknown as {
  raycast: (raycaster: THREE.Raycaster, intersects: THREE.Intersection[]) => void;
};
meshPrototype.raycast = acceleratedRaycast;

const geometryPrototype = THREE.BufferGeometry.prototype as unknown as {
  computeBoundsTree: typeof computeBoundsTree;
  disposeBoundsTree: typeof disposeBoundsTree;
};
geometryPrototype.computeBoundsTree = computeBoundsTree;
geometryPrototype.disposeBoundsTree = disposeBoundsTree;

/**
 * Ядро вьюера: renderer/scene/camera/controls, цикл rAF, resize,
 * renderFrame (в т.ч. scissor-split для compare), frameObject, полёт камеры,
 * освещение, снапшоты/экспорт, установка и очистка модели.
 */
export class CoreModule {
  private frames = 0;
  private lastFpsAt = 0;

  constructor(private readonly v: Viewer) {}

  /** Вторая сцена/освещение/оверлеи для compare-режима настраивает CompareModule. */
  init(): void {
    const { v } = this;
    const s = v.state;
    const container = v.container;

    v.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    v.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    v.renderer.toneMappingExposure = s.lighting.exposure;
    v.renderer.localClippingEnabled = true;
    container.appendChild(v.renderer.domElement);

    v.camera.position.set(2.0, 1.4, 2.6);

    v.controls.enableDamping = true;
    v.controls.dampingFactor = 0.08;
    v.controls.target.set(0, 0.5, 0);
    v.controls.minDistance = 1.0;
    v.controls.maxDistance = 8.0;
    v.controls.maxPolarAngle = Math.PI * 0.55;
    v.controls.addEventListener('change', () => this.requestRender());
    // Ручное управление камерой прерывает полёт, чтобы анимация не боролась с пользователем
    v.controls.addEventListener('start', () => this.cancelFlight());

    // Нейтральное студийное окружение вместо внешнего HDRI-файла
    const pmrem = new THREE.PMREMGenerator(v.renderer);
    v.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // IBL (scene.environment) освещает только PBR-материалы (MeshStandardMaterial из GLB).
    // OBJ/MTL и часть FBX дают MeshPhong/Lambert — без классических источников света чёрные.
    s.keyLight.position.set(3, 5, 2);
    s.fillLight.position.set(-4, 2.5, -3);
    v.scene.add(s.ambientLight, s.hemiLight, s.keyLight, s.fillLight);

    s.ground = createGround();
    v.scene.add(s.ground);

    s.selectionBox = new THREE.Box3Helper(new THREE.Box3(), 0x7d94ad);
    s.selectionBox.visible = false;
    v.scene.add(s.selectionBox);

    v.compare.initScene();
    v.compare.createOverlays();

    s.resizeObserver = new ResizeObserver(() => this.handleResize());
    s.resizeObserver.observe(container);
    // мобильные браузеры меняют layout при появлении/скрытии URL-bar и при повороте экрана
    window.addEventListener('orientationchange', () => this.handleResize());
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this.handleResize());
    this.handleResize();

    const dom = v.renderer.domElement;
    dom.addEventListener('pointermove', v.parts.handlePointerMove);
    dom.addEventListener('pointerdown', v.parts.handlePointerDown);
    dom.addEventListener('click', v.parts.handleClick);

    requestAnimationFrame(this.loop);
  }

  /** Просит перерисовать кадр при следующем rAF. */
  requestRender(): void {
    this.v.state.needsRender = true;
  }

  setLighting(patch: Partial<LightingSettings>): void {
    const s = this.v.state;
    s.lighting = { ...s.lighting, ...patch };
    s.keyLight.intensity = s.lighting.key;
    s.fillLight.intensity = s.lighting.fill;
    s.hemiLight.intensity = s.lighting.hemi;
    s.ambientLight.intensity = s.lighting.ambient;
    this.v.renderer.toneMappingExposure = s.lighting.exposure;
    s.compareKeyLight.intensity = s.lighting.key;
    s.compareFillLight.intensity = s.lighting.fill;
    s.compareHemiLight.intensity = s.lighting.hemi;
    s.compareAmbientLight.intensity = s.lighting.ambient;
    this.requestRender();
  }

  getLighting(): LightingSettings {
    return { ...this.v.state.lighting };
  }

  /** Сброс камеры на обзор всей модели. */
  resetCamera(): void {
    this.cancelFlight();
    if (this.v.state.modelRoot) this.frameObject(this.v.state.modelRoot);
    this.requestRender();
  }

  setAutoRotate(on: boolean): void {
    this.v.controls.autoRotate = on;
    this.v.controls.autoRotateSpeed = 1.5;
    this.requestRender();
  }

  isAutoRotate(): boolean {
    return this.v.controls.autoRotate;
  }

  /** Показать/скрыть подписи-hotspot поверх модели. */
  setLabelsVisible(visible: boolean): void {
    this.v.container.classList.toggle('hotspots-hidden', !visible);
  }

  /** Снимок текущего кадра (dataURL PNG). */
  captureSnapshot(): string | null {
    this.renderFrame();
    const src = this.v.renderer.domElement;
    if (!src.width || !src.height) return null;
    return src.toDataURL('image/png');
  }

  /**
   * Превью текущего кадра (для каталога моделей): рендерит синхронно и
   * копирует в 2D-canvas — будет валиден в рамках одной задачи.
   */
  captureThumbnail(maxSize = 160): string | null {
    this.renderFrame();
    const src = this.v.renderer.domElement;
    if (!src.width || !src.height) return null;
    const scale = maxSize / Math.max(src.width, src.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(src.width * scale));
    canvas.height = Math.max(1, Math.round(src.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  }

  /**
   * Экспорт текущей модели в .glb (binary) — для скачивания в каталоге.
   * Перед экспортом сбрасываем взрыв-схему и позы мешей в базовые.
   */
  async exportGLB(options: { keepExploded?: boolean } = {}): Promise<Blob> {
    const s = this.v.state;
    if (!s.modelRoot) throw new Error('Нет загруженной модели');
    const savedExploded = s.exploded;
    const savedTarget = s.explodedTarget;
    if (!options.keepExploded) {
      s.exploded = 0;
      s.explodedTarget = 0;
      this.v.explode.applyExploded();
    }
    try {
      const exporter = new GLTFExporter();
      const buffer = (await exporter.parseAsync(s.modelRoot, { binary: true })) as ArrayBuffer;
      return new Blob([buffer], { type: 'model/gltf-binary' });
    } finally {
      if (!options.keepExploded) {
        s.exploded = savedExploded;
        s.explodedTarget = savedTarget;
        this.v.explode.applyExploded();
        this.requestRender();
      }
    }
  }

  /** Добавляет объект в сцену и наводит камеру. */
  addObject(root: THREE.Object3D): void {
    this.v.scene.add(root);
    this.frameObject(root);
    if (this.v.state.ground) updateGround(this.v.state.ground, root);
    this.setViewMode(this.v.state.viewMode);
    this.setEnvironment(this.v.state.environment);
  }

  private readonly envGroups = new Map<EnvironmentPreset, THREE.Group>();

  /** Пресет фона-окружения: «Только модель» / «Грунт» / «Сетка» / «Студия» / «Ночь» / «Улица» / «Гараж» / «Дом». */
  setEnvironment(preset: EnvironmentPreset): void {
    const s = this.v.state;
    s.environment = preset;
    const scene = this.v.scene;
    // доп. группы окружения (улица/гараж/дом) — ленивая сборка, показываем только активную
    for (const [key, group] of this.envGroups) group.visible = key === preset;
    if (!this.envGroups.has(preset)) {
      const group = buildEnvironment(preset);
      if (group) {
        group.visible = false;
        scene.add(group);
        this.envGroups.set(preset, group);
      }
    }
    const activeEnv = this.envGroups.get(preset);
    if (activeEnv) activeEnv.visible = true;
    // «пол»-диск показываем только для пресетов без своего пола
    const hasOwnFloor = preset === 'street' || preset === 'garage' || preset === 'room';
    const ground = s.ground;
    if (ground) {
      ground.visible = preset !== 'none' && !hasOwnFloor;
      const grid = ground.children[2] as THREE.GridHelper | undefined;
      if (grid) grid.visible = preset === 'grid';
    }
    scene.background = environmentBackground(preset);
    scene.fog = environmentFog(preset);
    this.requestRender();
  }

  /** Режим отображения модели: заливка / каркас / рентген. Базовые значения материалов сохраняются в userData. */
  setViewMode(mode: ViewMode): void {
    const s = this.v.state;
    s.viewMode = mode;
    const root = s.modelRoot;
    if (!root) return;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        const mat = material as THREE.MeshStandardMaterial;
        if (mode === 'wireframe') {
          if (mesh.userData.baseWireframe === undefined) mesh.userData.baseWireframe = mat.wireframe;
          mat.wireframe = true;
        } else if (mesh.userData.baseWireframe !== undefined) {
          mat.wireframe = mesh.userData.baseWireframe as boolean;
        }
        if (mode === 'xray') {
          if (mesh.userData.baseOpacity === undefined) {
            mesh.userData.baseOpacity = mat.opacity;
            mesh.userData.baseTransparent = mat.transparent;
            mesh.userData.baseDepthWrite = mat.depthWrite;
          }
          mat.transparent = true;
          mat.opacity = 0.35;
          mat.depthWrite = false;
        } else if (mesh.userData.baseOpacity !== undefined) {
          mat.opacity = mesh.userData.baseOpacity as number;
          mat.transparent = mesh.userData.baseTransparent as boolean;
          mat.depthWrite = mesh.userData.baseDepthWrite as boolean;
        }
      }
    });
    this.requestRender();
  }

  /**
   * Заменяет текущую модель: прежний корень удаляется из сцены вместе
   * с геометрией, материалами, текстурами и хотспотами, затем камера наводится на новую.
   */
  setModel(root: THREE.Object3D): void {
    this.clearModel();
    normalizeModelScale(root);
    splitByMaterial(root);
    ensureVertexNormals(root);
    setDoubleSided(root);
    liftBlackMaterials(root);
    this.v.state.modelRoot = root;
    this.v.scene.add(root);
    this.frameObject(root);
    if (this.v.state.ground) updateGround(this.v.state.ground, root);
    this.setViewMode(this.v.state.viewMode);
    this.setEnvironment(this.v.state.environment);
  }

  /** Убирает текущую модель и освобождает GPU-ресурсы, не трогая окно рендера. */
  clearModel(): void {
    const s = this.v.state;
    this.v.selectPart(null);
    s.exploded = 0;
    s.explodedTarget = 0;
    if (s.modelRoot) {
      this.v.scene.remove(s.modelRoot);
      this.disposeObject(s.modelRoot);
      s.modelRoot = null;
    }
    if (s.ground) s.ground.visible = false;
    for (const hotspot of s.hotspots) hotspot.element.remove();
    s.hotspots.length = 0;
    s.pickables.length = 0;
    this.v.measure.clearMeasurements();
    s.anchorOverrides.clear();
    s.parts.clear();
    s.allMeshes = [];
    s.clipT = 0;
    this.v.renderer.clippingPlanes = [];
    s.partExplodeOverrides.clear();
    s.clipPartOverrides.clear();
    s.clipPartPlanes.clear();
    this.requestRender();
  }

  private readonly loop = (): void => {
    const { v } = this;
    const s = v.state;
    if (s.disposed) return;
    requestAnimationFrame(this.loop);
    // при демпфере update() взбуждает 'change' -> requestRender()
    v.controls.update();
    // FPS для статус-бара (~2 раза в секунду)
    this.frames += 1;
    if (this.lastFpsAt === 0) this.lastFpsAt = performance.now();
    const elapsed = performance.now() - this.lastFpsAt;
    if (elapsed >= 500) {
      this.v.state.fps = Math.round((this.frames * 1000) / elapsed);
      this.frames = 0;
      this.lastFpsAt = performance.now();
    }
    // в AR-сессии кадры рендерит сам WebXR (session.requestAnimationFrame внутри ArSession)
    if (v.ar.isArActive()) return;
    if (s.flight) this.advanceFlight(performance.now());
    if (s.exploded !== s.explodedTarget) v.explode.advanceExplosion(performance.now());
    if (s.needsRender) {
      s.needsRender = false;
      this.renderFrame();
    }
    // метки и замеры перепроецируем каждый кадр (не только при рендере):
    // на мобильном layout меняется без события рендера (URL-bar, шит) — метки не должны «залипать»
    if (!s.compareMode) {
      v.hotspots.updateHotspots();
      v.measure.updateMeasurementLabels();
    }
  };

  handleResize(): void {
    const { v } = this;
    const s = v.state;
    // В AR (WebXR) размер канваса и матрицы камеры принадлежат XR-фреймворку:
    // ручной setSize/aspect здесь ломал AR-картинку и проекции (кольца/clamp) — пропускаем
    if (s.arSession?.isActive()) return;
    const width = v.container.clientWidth || 1;
    const height = v.container.clientHeight || 1;
    const leftW = s.compareMode ? width * s.compareSplit : width;
    const rightW = s.compareMode ? width * (1 - s.compareSplit) : width;
    v.camera.aspect = leftW / height;
    s.compareCamera.aspect = rightW / height;
    v.camera.updateProjectionMatrix();
    s.compareCamera.updateProjectionMatrix();
    v.renderer.setSize(width, height);
    v.compare.layoutCompareOverlays();
    this.requestRender();
  }

  frameObject(object: THREE.Object3D): void {
    const bbox = new THREE.Box3().setFromObject(object);
    if (bbox.isEmpty()) return;
    const center = bbox.getCenter(new THREE.Vector3());
    const size = bbox.getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.y, size.z) * 1.1 + 0.4;
    // подстраиваем near/far и лимиты OrbitControls под размер модели (FBX в см и т.п.)
    this.v.camera.near = Math.max(radius * 0.01, 0.001);
    this.v.camera.far = radius * 50;
    this.v.camera.updateProjectionMatrix();
    this.v.controls.minDistance = radius * 0.15;
    this.v.controls.maxDistance = radius * 8;
    this.v.controls.target.copy(center);
    this.v.camera.position.copy(center).add(new THREE.Vector3(radius, radius * 0.7, radius));
    this.v.controls.update();
    this.requestRender();
  }

  /** Рекурсивно освобождает геометрию, материалы и текстуры объекта. */
  disposeObject(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const geometry = mesh.geometry as THREE.BufferGeometry & {
        disposeBoundsTree?: () => void;
      };
      geometry.disposeBoundsTree?.();
      geometry.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        for (const value of Object.values(material)) {
          if (value && (value as THREE.Texture).isTexture) {
            (value as THREE.Texture).dispose();
          }
        }
        material.dispose();
      }
    });
  }

  /** Плавный fly-to камеры к детали: lerp позиции и target в rAF-цикле вместо мгновенного прыжка. */
  focusPart(partId: string): void {
    const s = this.v.state;
    const part = s.parts.get(partId);
    if (!part) return;
    const size = part.bbox.getSize(new THREE.Vector3());
    const pose = computeFocusPose(part.center, size, this.v.camera.position, this.v.controls.target);
    s.flight = {
      fromPosition: this.v.camera.position.clone(),
      toPosition: pose.position,
      fromTarget: this.v.controls.target.clone(),
      toTarget: pose.target,
      start: performance.now(),
      duration: FLIGHT_DURATION_MS,
    };
    this.requestRender();
  }

  advanceFlight(now: number): void {
    const s = this.v.state;
    const flight = s.flight;
    if (!flight) return;
    const t = smoothstep((now - flight.start) / flight.duration);
    this.v.camera.position.lerpVectors(flight.fromPosition, flight.toPosition, t);
    this.v.controls.target.lerpVectors(flight.fromTarget, flight.toTarget, t);
    this.v.controls.update();
    if (now - flight.start >= flight.duration) s.flight = null;
    this.requestRender();
  }

  cancelFlight(): void {
    if (!this.v.state.flight) return;
    this.v.state.flight = null;
    this.requestRender();
  }

  /** Один кадр: в режиме сравнения — два scissor-вьюпорта, иначе обычный рендер во весь canvas. */
  renderFrame(): void {
    const { v } = this;
    const s = v.state;
    const size = new THREE.Vector2();
    v.renderer.getSize(size);
    const pr = v.renderer.getPixelRatio();
    const w = Math.max(1, Math.round(size.x * pr));
    const h = Math.max(1, Math.round(size.y * pr));
    if (!s.compareMode) {
      v.renderer.setScissorTest(false);
      v.renderer.setViewport(0, 0, w, h);
      v.renderer.render(v.scene, v.camera);
      return;
    }
    v.compare.syncCompareCamera();
    const splitX = computeSplitX(w, s.compareSplit);
    v.renderer.setScissorTest(true);
    v.renderer.setViewport(0, 0, splitX, h);
    v.renderer.setScissor(0, 0, splitX, h);
    v.renderer.render(v.scene, v.camera);
    v.renderer.setViewport(splitX, 0, w - splitX, h);
    v.renderer.setScissor(splitX, 0, w - splitX, h);
    v.renderer.render(s.compareScene, s.compareCamera);
    v.renderer.setScissorTest(false);
    v.renderer.setViewport(0, 0, w, h);
  }
}
