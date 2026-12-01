import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';
import type { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { resolvePartFromNames, type PartsCatalog } from './parts';
import { computeFocusPose, FLIGHT_DURATION_MS, smoothstep } from './camera-flight';
import { detectModelFormat } from './model-format';
import {
  computeExplodeOffset,
  DEFAULT_EXPLODE_SETTINGS,
  type ExplodeMode,
  type ExplodeSettings,
} from './exploded-view';
import { createKTX2Loader } from './ktx2';
import {
  buildResourceLookup,
  findMaterialEntry,
  findModelEntry,
  flattenArchives,
  resolveArchiveResource,
  unpackZip,
} from './archive-model';
import {
  ensureVertexNormals,
  liftBlackMaterials,
  normalizeModelScale,
  setDoubleSided,
  splitByMaterial,
  tightMeshBox,
} from './model-prepare';
import { classifyPartByPosition } from './part-position';
import { computeClipConstant } from './clipping';
import { ArSession } from './ar-mode';

// Ускорение рейкастов через BVH: без этого клик по тяжёлой геометрии
// перебирает все треугольники и занимает сотни миллисекунд.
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

/** Персональная настройка детали для взрыв-схемы (множитель силы относительно общих настроек). */
export interface PartExplodeOverride {
  strength?: number;
}

interface RegisteredPart {
  meshes: THREE.Mesh[];
  center: THREE.Vector3;
  bbox: THREE.Box3;
  /** Исходный центр до взрыв-схемы — от него считается смещение. */
  baseCenter: THREE.Vector3;
  /** Исходный bbox до взрыв-схемы — в applyExploded он сдвигается на offset без обхода геометрии. */
  baseBBox: THREE.Box3;
}

interface Hotspot {
  partId: string;
  anchor: THREE.Vector3;
  element: HTMLButtonElement;
}

interface Measurement {
  a: THREE.Vector3;
  b: THREE.Vector3;
  line: THREE.Line;
  label: HTMLDivElement;
}

interface CameraFlight {
  fromPosition: THREE.Vector3;
  toPosition: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  start: number;
  duration: number;
}

/** Настройки освещения сцены (управляются из UI-раздела «Освещение»). */
export interface LightingSettings {
  /** основной направленный свет */
  key: number;
  /** заполняющий свет */
  fill: number;
  /** полусфера небо/земля */
  hemi: number;
  /** фоновый ambient */
  ambient: number;
  /** экспозиция тон-маппинга */
  exposure: number;
}

export const DEFAULT_LIGHTING: LightingSettings = {
  key: 2.6,
  fill: 0.9,
  hemi: 1.1,
  ambient: 0.35,
  exposure: 1.15,
};

export interface ViewerOptions {
  /** Вызывается при смене выбранной детали (null = ничего не выбрано) */
  onPartSelect?: (partId: string | null) => void;
  /** Вызывается после ручного перемещения привязки hotspot (редактор меток) */
  onAnchorsChange?: (anchors: Record<string, [number, number, number]>) => void;
  /** Уведомление о старте/завершении AR-сессии (WebXR) — для подсветки кнопки. */
  onArStateChange?: (active: boolean) => void;
}

const HIGHLIGHT_COLOR = 0x4f7396;
const HIGHLIGHT_INTENSITY = 0.3;

/**
 * Вьюер 3D-модели с рендером «по требованию»: кадр рисуется только при
 * движении камеры, интерактиве или изменении сцены. Для продуктового
 * вьюера (бюджет 30 FPS) это экономит батарею, пока пользователь читает
 * описание детали.
 */
export class Viewer {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;

  private readonly container: HTMLElement;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly resizeObserver: ResizeObserver;
  private readonly parts = new Map<string, RegisteredPart>();
  private readonly pickables: THREE.Mesh[] = [];
  /** Все меши модели — взрыв-схема разводит и нераспознанные меши по отдельности. */
  private allMeshes: THREE.Mesh[] = [];
  private readonly hotspots: Hotspot[] = [];
  private readonly onPartSelect: (partId: string | null) => void;
  private onAnchorsChange?: (anchors: Record<string, [number, number, number]>) => void;
  private onArStateChange?: (active: boolean) => void;
  private arSession: ArSession | null = null;
  private modelRoot: THREE.Object3D | null = null;
  private selectedPartId: string | null = null;
  private needsRender = true;
  private disposed = false;
  private pointerDownAt: { x: number; y: number } | null = null;
  private flight: CameraFlight | null = null;
  private archiveUrls: string[] = [];
  private exploded = 0;
  private explodedTarget = 0;
  private explodedFrom = 0;
  private explodedStart = 0;
  private explodeSettings: ExplodeSettings = { ...DEFAULT_EXPLODE_SETTINGS };
  private readonly modelCenter = new THREE.Vector3();
  private readonly modelBox = new THREE.Box3();
  private readonly clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  private clipT = 0;
  private readonly partExplodeOverrides = new Map<string, PartExplodeOverride>();
  private readonly clipPartOverrides = new Map<string, number>();
  private readonly clipPartPlanes = new Map<string, THREE.Plane>();
  private measureMode = false;
  private hotspotEditMode = false;
  private readonly anchorOverrides = new Map<string, THREE.Vector3>();
  private readonly measurePoints: THREE.Vector3[] = [];
  private readonly measurements: Measurement[] = [];
  private ktx2Loader: KTX2Loader | null = null;
  private lighting: LightingSettings = { ...DEFAULT_LIGHTING };
  private readonly keyLight = new THREE.DirectionalLight(0xffffff, DEFAULT_LIGHTING.key);
  private readonly fillLight = new THREE.DirectionalLight(0xbfd0e0, DEFAULT_LIGHTING.fill);
  private readonly hemiLight = new THREE.HemisphereLight(0xf2f5f9, 0x2a2e36, DEFAULT_LIGHTING.hemi);
  private readonly ambientLight = new THREE.AmbientLight(0xffffff, DEFAULT_LIGHTING.ambient);
  private compareMode = false;
  private compareSplit = 0.5;
  private readonly compareScene = new THREE.Scene();
  private readonly compareCamera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  private compareRoot: THREE.Object3D | null = null;
  private readonly compareCenter = new THREE.Vector3();
  private readonly compareMeshes: THREE.Mesh[] = [];
  private compareUrls: string[] = [];
  private readonly compareDivider: HTMLDivElement;
  private readonly compareTagA: HTMLDivElement;
  private readonly compareTagB: HTMLDivElement;
  private readonly compareKeyLight = new THREE.DirectionalLight(0xffffff, DEFAULT_LIGHTING.key);
  private readonly compareFillLight = new THREE.DirectionalLight(0xbfd0e0, DEFAULT_LIGHTING.fill);
  private readonly compareHemiLight = new THREE.HemisphereLight(0xf2f5f9, 0x2a2e36, DEFAULT_LIGHTING.hemi);
  private readonly compareAmbientLight = new THREE.AmbientLight(0xffffff, DEFAULT_LIGHTING.ambient);

  constructor(container: HTMLElement, options: ViewerOptions = {}) {
    this.container = container;
    this.onPartSelect = options.onPartSelect ?? (() => undefined);
    this.onAnchorsChange = options.onAnchorsChange;
    this.onArStateChange = options.onArStateChange;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.lighting.exposure;
    this.renderer.localClippingEnabled = true;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    this.camera.position.set(2.0, 1.4, 2.6);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(0, 0.5, 0);
    this.controls.minDistance = 1.0;
    this.controls.maxDistance = 8.0;
    this.controls.maxPolarAngle = Math.PI * 0.55;
    this.controls.addEventListener('change', () => this.requestRender());
    // Ручное управление камерой прерывает полёт, чтобы анимация не боролась с пользователем
    this.controls.addEventListener('start', () => this.cancelFlight());

    // Нейтральное студийное окружение вместо внешнего HDRI-файла
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // IBL (scene.environment) освещает только PBR-материалы (MeshStandardMaterial из GLB).
    // OBJ/MTL и часть FBX дают MeshPhong/Lambert — без классических источников света они чёрные.
    this.keyLight.position.set(3, 5, 2);
    this.fillLight.position.set(-4, 2.5, -3);
    this.scene.add(this.ambientLight, this.hemiLight, this.keyLight, this.fillLight);

    // Вторая сцена для режима сравнения (split-view): свои огни, та же IBL-окружение
    this.compareScene.background = new THREE.Color(0x0c0f14);
    this.compareScene.environment = this.scene.environment;
    this.compareKeyLight.position.set(3, 5, 2);
    this.compareFillLight.position.set(-4, 2.5, -3);
    this.compareScene.add(this.compareAmbientLight, this.compareHemiLight, this.compareKeyLight, this.compareFillLight);
    // Разделитель половин + теги A/B поверх canvas
    this.compareDivider = document.createElement('div');
    this.compareDivider.id = 'compare-divider';
    this.compareDivider.dataset.testid = 'compare-divider';
    this.compareDivider.title = 'Перетащите, чтобы изменить ширину половин';
    this.compareDivider.addEventListener('pointerdown', this.handleCompareDividerDown);
    this.compareTagA = document.createElement('div');
    this.compareTagA.className = 'compare-tag';
    this.compareTagA.dataset.testid = 'compare-tag-a';
    this.compareTagA.textContent = 'A';
    this.compareTagB = document.createElement('div');
    this.compareTagB.className = 'compare-tag';
    this.compareTagB.dataset.testid = 'compare-tag-b';
    this.compareTagB.textContent = 'B';
    container.append(this.compareDivider, this.compareTagA, this.compareTagB);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.handleResize();

    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('click', this.handleClick);

    requestAnimationFrame(this.loop);
  }

  /** Просит перерисовать кадр при следующем rAF. */
  requestRender(): void {
    this.needsRender = true;
  }

  /** Применяет (частично) настройки освещения и просит кадр. */
  setLighting(patch: Partial<LightingSettings>): void {
    this.lighting = { ...this.lighting, ...patch };
    this.keyLight.intensity = this.lighting.key;
    this.fillLight.intensity = this.lighting.fill;
    this.hemiLight.intensity = this.lighting.hemi;
    this.ambientLight.intensity = this.lighting.ambient;
    this.renderer.toneMappingExposure = this.lighting.exposure;
    this.compareKeyLight.intensity = this.lighting.key;
    this.compareFillLight.intensity = this.lighting.fill;
    this.compareHemiLight.intensity = this.lighting.hemi;
    this.compareAmbientLight.intensity = this.lighting.ambient;
    this.requestRender();
  }

  getLighting(): LightingSettings {
    return { ...this.lighting };
  }

  /** Сброс камеры на обзор всей модели. */
  resetCamera(): void {
    this.cancelFlight();
    if (this.modelRoot) this.frameObject(this.modelRoot);
    this.requestRender();
  }

  setAutoRotate(on: boolean): void {
    this.controls.autoRotate = on;
    this.controls.autoRotateSpeed = 1.5;
    this.requestRender();
  }

  isAutoRotate(): boolean {
    return this.controls.autoRotate;
  }

  /** Показать/скрыть подписи-hotspot поверх модели. */
  setLabelsVisible(visible: boolean): void {
    this.container.classList.toggle('hotspots-hidden', !visible);
  }

  /** Снимок вьюпорта в полном разрешении (dataURL PNG). */
  captureSnapshot(): string | null {
    this.renderFrame();
    const src = this.renderer.domElement;
    if (!src.width || !src.height) return null;
    return src.toDataURL('image/png');
  }

  /**
   * Превью текущего кадра (для каталога моделей). Рендерим синхронно и сразу
   * копируем в 2D-canvas — буфер валиден в рамках одной задачи.
   */
  captureThumbnail(maxSize = 160): string | null {
    this.renderFrame();
    const src = this.renderer.domElement;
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
   * Экспорт текущей модели в .glb (binary) — для конвертации в каталоге.
   * Перед экспортом сбрасываем взрыв-схему и позиции мешей в базовые.
   */
  async exportGLB(options: { keepExploded?: boolean } = {}): Promise<Blob> {
    if (!this.modelRoot) throw new Error('Нет загруженной модели');
    const savedExploded = this.exploded;
    const savedTarget = this.explodedTarget;
    if (!options.keepExploded) {
      this.exploded = 0;
      this.explodedTarget = 0;
      this.applyExploded();
    }
    try {
      const exporter = new GLTFExporter();
      const buffer = (await exporter.parseAsync(this.modelRoot, { binary: true })) as ArrayBuffer;
      return new Blob([buffer], { type: 'model/gltf-binary' });
    } finally {
      if (!options.keepExploded) {
        this.exploded = savedExploded;
        this.explodedTarget = savedTarget;
        this.applyExploded();
        this.requestRender();
      }
    }
  }

  /** Добавляет объект в сцену и наводит камеру. */
  addObject(root: THREE.Object3D): void {
    this.scene.add(root);
    this.frameObject(root);
  }

  /**
   * Заменяет текущую модель: прежний корень удаляется из сцены вместе
   * с геометрией, материалами и хотспотами, затем камера наводится на новую.
   */
  setModel(root: THREE.Object3D): void {
    this.clearModel();
    normalizeModelScale(root);
    splitByMaterial(root);
    ensureVertexNormals(root);
    setDoubleSided(root);
    liftBlackMaterials(root);
    this.modelRoot = root;
    this.scene.add(root);
    this.frameObject(root);
  }

  /** Убирает текущую модель и освобождает GPU-ресурсы, не трогая окружение. */
  clearModel(): void {
    this.selectPart(null);
    this.exploded = 0;
    this.explodedTarget = 0;
    if (this.modelRoot) {
      this.scene.remove(this.modelRoot);
      this.disposeObject(this.modelRoot);
      this.modelRoot = null;
    }
    for (const hotspot of this.hotspots) hotspot.element.remove();
    this.hotspots.length = 0;
    this.pickables.length = 0;
    this.clearMeasurements();
    this.anchorOverrides.clear();
    this.parts.clear();
    this.allMeshes = [];
    this.clipT = 0;
    this.renderer.clippingPlanes = [];
    this.partExplodeOverrides.clear();
    this.clipPartOverrides.clear();
    this.clipPartPlanes.clear();
    this.requestRender();
  }

  /** Режим сравнения: два scissor-вьюпорта в одном canvas, разделитель перетаскивается мышью. */
  setCompareMode(on: boolean): void {
    this.compareMode = on;
    this.container.classList.toggle('compare-mode', on);
    this.handleResize();
  }

  isCompareMode(): boolean {
    return this.compareMode;
  }

  getCompareSplit(): number {
    return this.compareSplit;
  }

  setCompareSplit(t: number): void {
    this.compareSplit = Math.min(Math.max(t, 0.2), 0.8);
    this.layoutCompareOverlays();
    this.handleResize();
  }

  /** Устанавливает модель B во вторую сцену: подготовка как у основной модели. */
  setCompareModel(root: THREE.Object3D): void {
    this.clearCompareModel();
    normalizeModelScale(root);
    splitByMaterial(root);
    ensureVertexNormals(root);
    setDoubleSided(root);
    liftBlackMaterials(root);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (!box.isEmpty()) box.getCenter(this.compareCenter);
    else this.compareCenter.set(0, 0, 0);
    this.compareRoot = root;
    this.compareScene.add(root);
    this.compareMeshes.length = 0;
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) this.compareMeshes.push(obj as THREE.Mesh);
    });
    this.requestRender();
  }

  clearCompareModel(): void {
    if (this.compareRoot) {
      this.compareScene.remove(this.compareRoot);
      this.disposeObject(this.compareRoot);
      this.compareRoot = null;
    }
    this.compareMeshes.length = 0;
    this.compareCenter.set(0, 0, 0);
    this.revokeUrls(this.compareUrls);
    this.requestRender();
  }

  hasCompareModel(): boolean {
    return this.compareRoot !== null;
  }

  getCompareMeshCount(): number {
    return this.compareMeshes.length;
  }

  private revokeUrls(urls: string[]): void {
    for (const url of urls) URL.revokeObjectURL(url);
    urls.length = 0;
  }

  private readonly handleCompareDividerDown = (event: PointerEvent): void => {
    if (!this.compareMode) return;
    event.preventDefault();
    event.stopPropagation();
    const onMove = (e: PointerEvent): void => {
      const rect = this.container.getBoundingClientRect();
      if (rect.width > 0) this.setCompareSplit((e.clientX - rect.left) / rect.width);
    };
    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  private layoutCompareOverlays(): void {
    this.compareDivider.style.left = `${Math.round(this.compareSplit * 1000) / 10}%`;
    this.compareTagA.style.left = `${Math.round((this.compareSplit / 2) * 1000) / 10}%`;
    this.compareTagB.style.left = `${Math.round(((1 + this.compareSplit) / 2) * 1000) / 10}%`;
  }

  /** Камера B = камера A, смещённая на (центр B − центр A): обе модели выглядят одинаково обрамлёнными. */
  private syncCompareCamera(): void {
    const offset = new THREE.Vector3().subVectors(this.compareCenter, this.modelCenter);
    this.compareCamera.position.copy(this.camera.position).add(offset);
    this.compareCamera.quaternion.copy(this.camera.quaternion);
    this.compareCamera.near = this.camera.near;
    this.compareCamera.far = this.camera.far;
    this.compareCamera.updateProjectionMatrix();
  }

  /** Один кадр: в режиме сравнения — два scissor-вьюпорта, иначе обычный рендер во весь canvas. */
  private renderFrame(): void {
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    const pr = this.renderer.getPixelRatio();
    const w = Math.max(1, Math.round(size.x * pr));
    const h = Math.max(1, Math.round(size.y * pr));
    if (!this.compareMode) {
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, w, h);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.syncCompareCamera();
    const splitX = Math.max(1, Math.min(w - 1, Math.round(w * this.compareSplit)));
    this.renderer.setScissorTest(true);
    this.renderer.setViewport(0, 0, splitX, h);
    this.renderer.setScissor(0, 0, splitX, h);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setViewport(splitX, 0, w - splitX, h);
    this.renderer.setScissor(splitX, 0, w - splitX, h);
    this.renderer.render(this.compareScene, this.compareCamera);
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, w, h);
  }

  /** Загружает GLB (meshopt-сжатие поддерживается из коробки) и наводит камеру. */
  async loadGLB(url: string): Promise<THREE.Group> {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.setKTX2Loader(this.getKTX2Loader());
    const gltf = await loader.loadAsync(url);
    this.setModel(gltf.scene);
    return gltf.scene;
  }

  /** KTX2Loader (basis-транскодер из public/vendor/basis) — для сжатых KTX2-текстур в GLB, ленивая инициализация. */
  private getKTX2Loader(): KTX2Loader {
    this.ktx2Loader ??= createKTX2Loader(this.renderer);
    return this.ktx2Loader;
  }

  /**
   * Загружает модель из локального файла (File API) и заменяет текущую: .glb/.gltf (meshopt),
   * .fbx и .obj. Старая модель остаётся на месте, если файл не распарсился.
   */
  async loadModelFile(file: File): Promise<THREE.Object3D> {
    const root = await this.parseModelFile(file);
    this.setModel(root);
    return root;
  }

  /** Загружает вторую модель (B) для режима сравнения — основная сцена при этом не меняется. */
  async loadCompareFile(file: File): Promise<THREE.Object3D> {
    const root = await this.parseModelFile(file, this.compareUrls);
    this.setCompareModel(root);
    return root;
  }

  /** Парсит файл модели (.glb/.gltf/.fbx/.obj/.zip) без подмены основной сцены; blob-URL архивов складываем в urlBucket. */
  private async parseModelFile(file: File, urlBucket: string[] = this.archiveUrls): Promise<THREE.Object3D> {
    const format = detectModelFormat(file.name);
    if (format === 'zip') return this.parseArchiveFile(file, urlBucket);
    this.revokeUrls(urlBucket);
    const objectUrl = URL.createObjectURL(file);
    try {
      let root: THREE.Object3D;
      if (format === 'fbx') {
        root = await new FBXLoader().loadAsync(objectUrl);
      } else if (format === 'obj') {
        root = await new OBJLoader().loadAsync(objectUrl);
      } else if (format === 'gltf') {
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        loader.setKTX2Loader(this.getKTX2Loader());
        root = (await loader.loadAsync(objectUrl)).scene;
      } else {
        throw new Error(`Неподдерживаемый формат файла: ${file.name}`);
      }
      return root;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  /**
   * Загружает zip-архив с составом (source/ + textures/, вкл. вложенный zip):
   * распаковывает, ищет модель (.glb/.gltf/.fbx/.obj) и отдаёт ресурсы архива
   * загрузчикам через LoadingManager, чтобы .gltf/.obj+MTL находили .bin и текстуры.
   */
  private async parseArchiveFile(file: File, urlBucket: string[] = this.archiveUrls): Promise<THREE.Object3D> {
    this.revokeUrls(urlBucket);
    const data = new Uint8Array(await file.arrayBuffer());
    let flat: Record<string, Uint8Array>;
    try {
      flat = flattenArchives(unpackZip(data));
    } catch {
      throw new Error(`Не удалось распаковать архив: ${file.name}`);
    }
    const paths = Object.keys(flat);
    const modelPath = findModelEntry(paths);
    if (!modelPath) {
      const sample = paths.slice(0, 5).join(', ');
      throw new Error(
        `В архиве нет модели (.glb/.gltf/.fbx/.obj); файлы: ${sample}${paths.length > 5 ? ` и ещё ${paths.length - 5}` : ''}`,
      );
    }
    const lookup = buildResourceLookup(paths);
    const blobUrls = new Map<string, string>();
    for (const path of paths) {
      const url = URL.createObjectURL(new Blob([flat[path] as BlobPart]));
      blobUrls.set(path, url);
      urlBucket.push(url);
    }
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => {
      const hit = resolveArchiveResource(url, lookup);
      return hit ? (blobUrls.get(hit) ?? url) : url;
    });

    const modelUrl = blobUrls.get(modelPath)!;
    const format = detectModelFormat(modelPath);
    let root: THREE.Object3D;
    if (format === 'fbx') {
      root = await new FBXLoader(manager).loadAsync(modelUrl);
    } else if (format === 'gltf') {
      const loader = new GLTFLoader(manager);
      loader.setMeshoptDecoder(MeshoptDecoder);
      loader.setKTX2Loader(this.getKTX2Loader());
      root = (await loader.loadAsync(modelUrl)).scene;
    } else if (format === 'obj') {
      const objLoader = new OBJLoader(manager);
      const mtlPath = findMaterialEntry(paths, modelPath);
      if (mtlPath) {
        const materials = await new MTLLoader(manager).loadAsync(blobUrls.get(mtlPath)!);
        materials.preload();
        objLoader.setMaterials(materials);
      }
      root = await objLoader.loadAsync(modelUrl);
    } else {
      throw new Error(`В архиве не найдена модель: ${modelPath}`);
    }
    return root;
  }

  private revokeArchiveUrls(): void {
    for (const url of this.archiveUrls) URL.revokeObjectURL(url);
    this.archiveUrls.length = 0;
  }

  /** id деталей, распознанных в текущей модели по каталогу. */
  getRegisteredPartIds(): string[] {
    return Array.from(this.parts.keys());
  }

  /** Уникальные непустые имена мешей текущей модели (подсказка, если детали не распознаны). */
  getMeshNames(): string[] {
    const names = new Set<string>();
    this.modelRoot?.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.name) names.add(mesh.name);
    });
    return Array.from(names);
  }

  /** Все меши модели по порядку обхода (для ручного маппинга: индекс + имя). */
  getMeshList(): { index: number; name: string }[] {
    const list: { index: number; name: string }[] = [];
    this.modelRoot?.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) list.push({ index: list.length, name: mesh.name });
    });
    return list;
  }

  /**
   * Ручной маппинг мешей (по индексу из getMeshList) на детали каталога:
   * выставляет userData.partId и перерегистрирует части с нуля.
   */
  applyPartMapping(catalog: PartsCatalog, mapping: Record<number, string>): void {
    if (!this.modelRoot) return;
    const meshes: THREE.Mesh[] = [];
    this.modelRoot.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) meshes.push(mesh);
    });
    meshes.forEach((mesh, index) => {
      const partId = mapping[index];
      if (partId) mesh.userData.partId = partId;
      else delete mesh.userData.partId;
    });
    this.parts.clear();
    this.pickables.length = 0;
    for (const hotspot of this.hotspots) hotspot.element.remove();
    this.hotspots.length = 0;
    this.registerParts(catalog, this.modelRoot, { positional: false });
    this.selectPart(null);
    this.requestRender();
  }

  /**
   * Регистрирует детали по каталогу: каждый меш с распознанным именем
   * становится кликабельным, для него строится BVH и изолируется материал.
   */
  registerParts(
    catalog: PartsCatalog,
    root: THREE.Object3D,
    options: { positional?: boolean } = {},
  ): void {
    const meshes: THREE.Mesh[] = [];
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
    });
    // общий bbox модели — нужен для позиционного распознавания нераспознанных мешей
    root.updateMatrixWorld(true);
    const modelBox = new THREE.Box3();
    for (const mesh of meshes) modelBox.union(tightMeshBox(mesh));
    this.modelBox.copy(modelBox);

    // все меши участвуют во взрыв-схеме: базовые position/center кэшируем сразу
    this.allMeshes = meshes;
    for (const mesh of meshes) {
      if (!mesh.userData.basePosition) {
        mesh.userData.basePosition = (mesh.position as THREE.Vector3).clone();
      }
      if (!mesh.userData.baseRotation) {
        mesh.userData.baseRotation = (mesh.rotation as THREE.Euler).clone();
      }
      if (!mesh.userData.baseCenter) {
        mesh.userData.baseCenter = tightMeshBox(mesh).getCenter(new THREE.Vector3());
      }
    }

    for (const mesh of meshes) {
      let partId =
        (mesh.userData.partId as string | undefined) ??
        this.detectPartId(catalog, mesh);
      // фолбэк «по модели»: деталь определяем по её положению (верх -> руль, низ спереди -> колесо, ...)
      if (!partId && options.positional !== false && catalog && !modelBox.isEmpty()) {
        const guess = classifyPartByPosition(tightMeshBox(mesh), modelBox);
        if (guess && catalog[guess]) partId = guess;
      }
      if (!partId) continue;

      mesh.userData.partId = partId;
      if (!mesh.userData.basePosition) {
        mesh.userData.basePosition = (mesh.position as THREE.Vector3).clone();
      }

      const geometry = mesh.geometry as THREE.BufferGeometry & {
        computeBoundsTree?: () => void;
      };
      geometry.computeBoundsTree?.();

      // Изолируем материал, чтобы подсветка не задевала соседние детали
      const source = mesh.material as THREE.Material | THREE.Material[];
      mesh.material = Array.isArray(source)
        ? source.map((m) => m.clone())
        : source.clone();
      this.storeBaseEmissive(mesh);

      this.pickables.push(mesh);
      const entry = this.parts.get(partId) ?? {
        meshes: [],
        center: new THREE.Vector3(),
        bbox: new THREE.Box3(),
        baseCenter: new THREE.Vector3(),
        baseBBox: new THREE.Box3(),
      };
      entry.meshes.push(mesh);
      this.parts.set(partId, entry);
    }

    for (const part of this.parts.values()) {
      part.bbox.makeEmpty();
      for (const mesh of part.meshes) part.bbox.union(tightMeshBox(mesh));
      part.bbox.getCenter(part.center);
      part.baseCenter.copy(part.center);
      part.baseBBox.copy(part.bbox);
    }
    if (!modelBox.isEmpty()) modelBox.getCenter(this.modelCenter);
    this.requestRender();
  }

  /** Взрыв-схема: целевое значение 0..1, плавно доводится в rAF-цикле за ~600 мс (time-based, не зависит от FPS). */
  setExploded(target: number): void {
    const clamped = Math.min(Math.max(target, 0), 1);
    if (clamped === this.explodedTarget) return;
    this.explodedFrom = this.exploded;
    this.explodedTarget = clamped;
    this.explodedStart = performance.now();
    this.requestRender();
  }

  private advanceExplosion(now: number): void {
    const duration = Math.max(50, this.explodeSettings.durationMs || 600);
    const t = smoothstep((now - this.explodedStart) / duration);
    this.exploded = this.explodedFrom + (this.explodedTarget - this.explodedFrom) * t;
    if (t >= 1) this.exploded = this.explodedTarget;
    this.applyExploded();
    this.requestRender();
  }

  getExploded(): number {
    return this.exploded;
  }

  /** Ручные настройки взрыв-схемы: режим направления и множитель силы (применяются сразу). */
  setExplodeSettings(settings: Partial<ExplodeSettings>): void {
    const next: ExplodeSettings = { ...this.explodeSettings, ...settings };
    if (next.mode !== 'radial' && next.mode !== 'proportional' && next.mode !== 'vertical') {
      next.mode = 'radial';
    }
    if (!Number.isFinite(next.strength)) next.strength = DEFAULT_EXPLODE_SETTINGS.strength;
    next.yawDeg = Math.min(Math.max(next.yawDeg ?? DEFAULT_EXPLODE_SETTINGS.yawDeg ?? 0, -180), 180);
    next.spinDeg = Math.min(Math.max(next.spinDeg ?? DEFAULT_EXPLODE_SETTINGS.spinDeg ?? 0, 0), 360);
    next.durationMs = Math.min(
      Math.max(next.durationMs ?? DEFAULT_EXPLODE_SETTINGS.durationMs ?? 600, 50),
      5000,
    );
    this.explodeSettings = next;
    this.applyExploded();
    this.requestRender();
  }

  getExplodeSettings(): ExplodeSettings {
    return { ...this.explodeSettings };
  }

  /** Текущий утверждённый режим взрыв-схемы (для UI/tests). */
  getExplodeMode(): ExplodeMode {
    return this.explodeSettings.mode;
  }

  /**
   * Сечение модели горизонтальной плоскостью сверху вниз: t=0 — выключено,
   * t=1 — отрезана вся модель. Глобальная clipping-плоскость режет все материалы.
   */
  setClipping(t: number): void {
    this.clipT = Math.min(Math.max(t, 0), 1);
    this.applyClipPlanes();
  }

  getClipping(): number {
    return this.clipT;
  }

  /**
   * Общий срез (глобальная plane) + per-part доп. плоскости: материалы деталей клонированы в registerParts,
   * поэтому каждой детали можно назначить свою плоскость сечения (локальные planes суммируются с глобальной).
   */
  private applyClipPlanes(): void {
    if (this.clipT <= 0 || this.modelBox.isEmpty()) this.renderer.clippingPlanes = [];
    else {
      this.clipPlane.constant = computeClipConstant(this.clipT, this.modelBox.min.y, this.modelBox.max.y);
      this.renderer.clippingPlanes = [this.clipPlane];
    }
    for (const [partId, part] of this.parts) {
      const t = this.clipPartOverrides.get(partId) ?? 0;
      let plane = this.clipPartPlanes.get(partId);
      if (t > 0 && !part.bbox.isEmpty()) {
        plane ??= new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
        plane.constant = computeClipConstant(t, part.bbox.min.y, part.bbox.max.y);
        this.clipPartPlanes.set(partId, plane);
      }
      const planes = t > 0 && plane ? [plane] : null;
      for (const mesh of part.meshes) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of mats) material.clippingPlanes = planes;
      }
    }
    this.requestRender();
  }

  /** Срез только для одной детали: t 0..1 по высоте её bbox. */
  setPartClipOverride(partId: string, t: number): void {
    this.clipPartOverrides.set(partId, Math.min(Math.max(t, 0), 1));
    this.applyClipPlanes();
  }

  getPartClipOverrides(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [k, v] of this.clipPartOverrides) out[k] = v;
    return out;
  }

  setPartClipOverrides(overrides: Record<string, number>): void {
    this.clipPartOverrides.clear();
    for (const [k, v] of Object.entries(overrides)) {
      if (Number.isFinite(v)) this.clipPartOverrides.set(k, Math.min(Math.max(v, 0), 1));
    }
    this.applyClipPlanes();
  }

  /** Режим «рулетки»: клики по модели ставят точки, каждые 2 точки дают замер (1 ед. сцены = 1 м). */
  setMeasureMode(on: boolean): void {
    this.measureMode = on;
    if (!on) this.measurePoints.length = 0;
    this.renderer.domElement.style.cursor = on ? 'crosshair' : '';
    // в режиме замеров метки не должны перехватывать клики по модели
    this.container.classList.toggle('measure-mode', on);
    this.requestRender();
  }

  isMeasureMode(): boolean {
    return this.measureMode;
  }

  getMeasurements(): { distanceMm: number }[] {
    return this.measurements.map((m) => ({ distanceMm: m.a.distanceTo(m.b) * 1000 }));
  }

  clearMeasurements(): void {
    for (const m of this.measurements) {
      this.scene.remove(m.line);
      m.line.geometry.dispose();
      (m.line.material as THREE.Material).dispose();
      m.label.remove();
    }
    this.measurements.length = 0;
    this.measurePoints.length = 0;
    this.requestRender();
  }

  private handleMeasureClick(event: MouseEvent): void {
    this.updatePointer(event);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.modelRoot
      ? this.raycaster
          .intersectObjects(this.modelRoot.children, true)
          .filter((h) => (h.object as THREE.Mesh).isMesh)
      : [];
    if (hits.length === 0) return;
    this.measurePoints.push(hits[0].point.clone());
    if (this.measurePoints.length >= 2) {
      const [a, b] = this.measurePoints.splice(0, 2);
      this.addMeasurement(a, b);
    }
    this.requestRender();
  }

  private addMeasurement(a: THREE.Vector3, b: THREE.Vector3): void {
    const geometry = new THREE.BufferGeometry().setFromPoints([a, b]);
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0x9db4cc }));
    this.scene.add(line);
    const label = document.createElement('div');
    label.className = 'measure-label';
    label.dataset.testid = 'measure-label';
    label.textContent = `${(a.distanceTo(b) * 1000).toFixed(0)} мм`;
    label.title = 'Нажмите, чтобы удалить замер';
    const measurement: Measurement = { a, b, line, label };
    label.addEventListener('click', (event) => {
      event.stopPropagation();
      this.removeMeasurement(measurement);
    });
    this.container.appendChild(label);
    this.measurements.push(measurement);
    this.requestRender();
  }

  private removeMeasurement(m: Measurement): void {
    const i = this.measurements.indexOf(m);
    if (i >= 0) this.measurements.splice(i, 1);
    this.scene.remove(m.line);
    m.line.geometry.dispose();
    (m.line.material as THREE.Material).dispose();
    m.label.remove();
    this.requestRender();
  }

  private updateMeasurementLabels(): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const mid = new THREE.Vector3();
    for (const m of this.measurements) {
      mid.addVectors(m.a, m.b).multiplyScalar(0.5).project(this.camera);
      const inFront = mid.z < 1;
      m.label.classList.toggle('hotspot-hidden', !inFront);
      if (!inFront) continue;
      const x = ((mid.x + 1) / 2) * rect.width;
      const y = ((1 - mid.y) / 2) * rect.height;
      m.label.style.transform = `translate(-50%, -120%) translate(${x}px, ${y}px)`;
    }
  }

  /** Разводит зарегистрированные детали от центра модели на exploded * EXPLODED_SPREAD и обновляет хотспоты. */
  private applyExploded(): void {
    // двигаем ВСЕ меши: деталь целиком (если распознана) или каждый нераспознанный меш сам по себе
    for (const mesh of this.allMeshes) {
      const partId = mesh.userData.partId as string | undefined;
      const part = partId ? this.parts.get(partId) : undefined;
      const center = part
        ? part.baseCenter
        : (mesh.userData.baseCenter as THREE.Vector3 | undefined);
      if (!center) continue;
      const offset = computeExplodeOffset(center, this.modelCenter, this.exploded, this.effectiveExplodeSettings(partId));
      const base = mesh.userData.basePosition as THREE.Vector3 | undefined;
      if (base) mesh.position.copy(base).add(offset);
      const baseRot = mesh.userData.baseRotation as THREE.Euler | undefined;
      if (baseRot) {
        const spin = ((this.explodeSettings.spinDeg ?? 0) * Math.PI) / 180 * this.exploded;
        mesh.rotation.set(baseRot.x + spin, baseRot.y + spin, baseRot.z + spin);
      }
    }
    for (const [partId, part] of this.parts) {
      const offset = computeExplodeOffset(
        part.baseCenter,
        this.modelCenter,
        this.exploded,
        this.effectiveExplodeSettings(partId),
      );
      // bbox и center просто сдвигаем на offset — O(1) на деталь, без обхода вершин каждый кадр
      part.bbox.min.copy(part.baseBBox.min).add(offset);
      part.bbox.max.copy(part.baseBBox.max).add(offset);
      part.center.copy(part.baseCenter).add(offset);
    }
    for (const hotspot of this.hotspots) {
      const part = this.parts.get(hotspot.partId);
      if (!part) continue;
      const override = this.anchorOverrides.get(hotspot.partId);
      if (override) hotspot.anchor.copy(override);
      else hotspot.anchor.set(part.center.x, part.bbox.max.y + 0.06, part.center.z);
    }
    this.applyClipPlanes();
  }

  /** Общие настройки взрыва + пер-детальный множитель силы. */
  private effectiveExplodeSettings(partId: string | undefined): ExplodeSettings {
    if (!partId) return this.explodeSettings;
    const override = this.partExplodeOverrides.get(partId);
    if (!override || !Number.isFinite(override.strength)) return this.explodeSettings;
    return { ...this.explodeSettings, strength: this.explodeSettings.strength * (override.strength ?? 1) };
  }

  setPartExplodeOverride(partId: string, patch: PartExplodeOverride): void {
    const prev = this.partExplodeOverrides.get(partId) ?? {};
    this.partExplodeOverrides.set(partId, { ...prev, ...patch });
    this.applyExploded();
    this.requestRender();
  }

  getPartExplodeOverrides(): Record<string, PartExplodeOverride> {
    const out: Record<string, PartExplodeOverride> = {};
    for (const [k, v] of this.partExplodeOverrides) out[k] = { ...v };
    return out;
  }

  setPartExplodeOverrides(overrides: Record<string, PartExplodeOverride>): void {
    this.partExplodeOverrides.clear();
    for (const [k, v] of Object.entries(overrides)) {
      if (v && Number.isFinite(v.strength)) this.partExplodeOverrides.set(k, { strength: v.strength });
    }
    this.applyExploded();
    this.requestRender();
  }

  /** Текущий маппинг мешей на детали (index как в getMeshList -> partId) — для сохранения. */
  getPartMapping(): Record<number, string> {
    const out: Record<number, string> = {};
    let i = 0;
    this.modelRoot?.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        const partId = mesh.userData.partId as string | undefined;
        if (partId) out[i] = partId;
        i += 1;
      }
    });
    return out;
  }

  /** Создаёт HTML-хотспот над каждой зарегистрированной деталью. */
  addHotspotsForParts(labels: Record<string, string>): void {
    for (const [partId, part] of this.parts) {
      const label = labels[partId];
      if (!label) continue;
      const override = this.anchorOverrides.get(partId);
      const anchor = override
        ? override.clone()
        : new THREE.Vector3(part.center.x, part.bbox.max.y + 0.06, part.center.z);
      this.addHotspot(partId, anchor, label);
    }
  }

  addHotspot(partId: string, anchor: THREE.Vector3, label: string): HTMLButtonElement {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'hotspot';
    element.textContent = label;
    const hotspot: Hotspot = { partId, anchor: anchor.clone(), element };
    // после drag клика не должно выбирать деталь и дергать камеру
    let suppressClick = false;
    element.addEventListener('click', (event) => {
      event.stopPropagation();
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      this.selectPart(partId, { focus: true });
    });
    // редактор меток: drag перемещает anchor, dblclick сбрасывает на авто
    element.addEventListener('pointerdown', (event) => this.handleHotspotPointerDown(event, hotspot, () => { suppressClick = true; }));
    element.addEventListener('dblclick', (event) => {
      event.stopPropagation();
      if (this.hotspotEditMode) this.clearAnchorOverride(partId);
    });
    this.container.appendChild(element);
    this.hotspots.push(hotspot);
    this.requestRender();
    return element;
  }

  /** Режим редактирования привязок hotspot: метки можно перетаскивать мышью. */
  setHotspotEditMode(on: boolean): void {
    this.hotspotEditMode = on;
    this.container.classList.toggle('hotspot-edit-mode', on);
    for (const hotspot of this.hotspots) hotspot.element.classList.toggle('hotspot-edit', on);
    this.requestRender();
  }

  isHotspotEditMode(): boolean {
    return this.hotspotEditMode;
  }

  /** Ручные привязки меток (partId -> anchor); применяются поверх авто-anchor. */
  setAnchorOverrides(overrides: Record<string, [number, number, number]>): void {
    this.anchorOverrides.clear();
    for (const [partId, v] of Object.entries(overrides)) {
      if (!Array.isArray(v) || v.length !== 3) continue;
      if (v.some((n) => !Number.isFinite(n))) continue;
      this.anchorOverrides.set(partId, new THREE.Vector3(v[0], v[1], v[2]));
    }
    this.refreshHotspotAnchors();
    this.requestRender();
  }

  getAnchorOverrides(): Record<string, [number, number, number]> {
    const out: Record<string, [number, number, number]> = {};
    for (const [partId, v] of this.anchorOverrides) out[partId] = [v.x, v.y, v.z];
    return out;
  }

  clearAnchorOverride(partId: string): void {
    if (!this.anchorOverrides.delete(partId)) return;
    this.refreshHotspotAnchors();
    this.onAnchorsChange?.(this.getAnchorOverrides());
    this.requestRender();
  }

  private refreshHotspotAnchors(): void {
    for (const hotspot of this.hotspots) {
      const part = this.parts.get(hotspot.partId);
      if (!part) continue;
      const override = this.anchorOverrides.get(hotspot.partId);
      if (override) hotspot.anchor.copy(override);
      else hotspot.anchor.set(part.center.x, part.bbox.max.y + 0.06, part.center.z);
    }
  }

  private handleHotspotPointerDown(event: PointerEvent, hotspot: Hotspot, onDragged: () => void): void {
    if (!this.hotspotEditMode) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const onMove = (e: PointerEvent): void => this.handleHotspotDrag(e, hotspot);
    const onUp = (e: PointerEvent): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      this.handleHotspotDrag(e, hotspot);
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 6) onDragged();
      this.onAnchorsChange?.(this.getAnchorOverrides());
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  private handleHotspotDrag(event: PointerEvent, hotspot: Hotspot): void {
    // сначала луч в модель (привязка к поверхности), иначе — плоскость через центр детали перпендикулярно камере
    this.updatePointer(event);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    let point: THREE.Vector3 | null = null;
    const hits = this.modelRoot
      ? this.raycaster.intersectObjects(this.modelRoot.children, true).filter((h) => (h.object as THREE.Mesh).isMesh)
      : [];
    if (hits.length > 0) point = hits[0].point;
    if (!point) {
      const part = this.parts.get(hotspot.partId);
      const normal = new THREE.Vector3();
      this.camera.getWorldDirection(normal);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, part ? part.center : hotspot.anchor);
      const hit = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(plane, hit)) point = hit;
    }
    if (!point) return;
    hotspot.anchor.copy(point);
    this.anchorOverrides.set(hotspot.partId, point.clone());
    this.requestRender();
  }

  /** Выбирает деталь (или снимает выбор, при null). */
  selectPart(partId: string | null, options: { focus?: boolean } = {}): void {
    if (this.selectedPartId === partId) return;
    this.setHighlight(this.selectedPartId, false);
    this.selectedPartId = partId;
    this.setHighlight(partId, true);
    if (partId && options.focus) this.focusPart(partId);
    this.requestRender();
    this.onPartSelect(partId);
  }

  /** Запускает AR-сессию WebXR (immersive-ar). Возвращает false, если не поддерживается. */
  async startAR(): Promise<boolean> {
    if (this.arSession?.isActive()) return true;
    const session = new ArSession(this.renderer, this.scene, this.camera, () => this.modelRoot, {
      onEnd: () => {
        this.arSession = null;
        this.container.classList.remove('ar-active');
        this.onArStateChange?.(false);
        this.requestRender();
      },
    });
    const ok = await session.start();
    if (!ok) return false;
    this.arSession = session;
    this.container.classList.add('ar-active');
    this.onArStateChange?.(true);
    return true;
  }

  stopAR(): void {
    this.arSession?.stop();
  }

  isArActive(): boolean {
    return this.arSession?.isActive() ?? false;
  }

  dispose(): void {
    this.disposed = true;
    this.stopAR();
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('click', this.handleClick);
    for (const hotspot of this.hotspots) hotspot.element.remove();
    this.hotspots.length = 0;
    this.revokeArchiveUrls();
    this.clearCompareModel();
    this.compareDivider.remove();
    this.compareTagA.remove();
    this.compareTagB.remove();
    this.renderer.dispose();
  }

  private detectPartId(catalog: PartsCatalog, mesh: THREE.Mesh): string | null {
    // Кандидаты: имя меша, имена всех родителей до корня (узлы glTF/FBX часто названы осмысленно),
    // имена материалов
    const names: string[] = [];
    let node: THREE.Object3D | null = mesh;
    while (node) {
      if (node.name) names.push(node.name);
      node = node.parent;
    }
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (material?.name) names.push(material.name);
    }
    const info = resolvePartFromNames(catalog, names);
    return info?.id ?? null;
  }

  private readonly loop = (): void => {
    if (this.disposed) return;
    requestAnimationFrame(this.loop);
    // при демпфировании update() возбуждает 'change' -> requestRender()
    this.controls.update();
    // в AR-сессии кадры рендерит сам WebXR (session.requestAnimationFrame внутри ArSession)
    if (this.isArActive()) return;
    if (this.flight) this.advanceFlight(performance.now());
    if (this.exploded !== this.explodedTarget) this.advanceExplosion(performance.now());
    if (this.needsRender) {
      this.needsRender = false;
      this.renderFrame();
      if (!this.compareMode) {
        this.updateHotspots();
        this.updateMeasurementLabels();
      }
    }
  };

  private handleResize(): void {
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    const leftW = this.compareMode ? width * this.compareSplit : width;
    const rightW = this.compareMode ? width * (1 - this.compareSplit) : width;
    this.camera.aspect = leftW / height;
    this.compareCamera.aspect = rightW / height;
    this.camera.updateProjectionMatrix();
    this.compareCamera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.layoutCompareOverlays();
    this.requestRender();
  }

  private frameObject(object: THREE.Object3D): void {
    const bbox = new THREE.Box3().setFromObject(object);
    if (bbox.isEmpty()) return;
    const center = bbox.getCenter(new THREE.Vector3());
    const size = bbox.getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.y, size.z) * 1.1 + 0.4;
    // подстраиваем near/far и лимиты OrbitControls под размер модели (FBX в см и т.п.)
    this.camera.near = Math.max(radius * 0.01, 0.001);
    this.camera.far = radius * 50;
    this.camera.updateProjectionMatrix();
    this.controls.minDistance = radius * 0.15;
    this.controls.maxDistance = radius * 8;
    this.controls.target.copy(center);
    this.camera.position.copy(center).add(new THREE.Vector3(radius, radius * 0.7, radius));
    this.controls.update();
    this.requestRender();
  }

  /** Рекурсивно освобождает геометрию, материалы и текстуры объекта. */
  private disposeObject(root: THREE.Object3D): void {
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
  private focusPart(partId: string): void {
    const part = this.parts.get(partId);
    if (!part) return;
    const size = part.bbox.getSize(new THREE.Vector3());
    const pose = computeFocusPose(part.center, size, this.camera.position, this.controls.target);
    this.flight = {
      fromPosition: this.camera.position.clone(),
      toPosition: pose.position,
      fromTarget: this.controls.target.clone(),
      toTarget: pose.target,
      start: performance.now(),
      duration: FLIGHT_DURATION_MS,
    };
    this.requestRender();
  }

  private advanceFlight(now: number): void {
    const flight = this.flight;
    if (!flight) return;
    const t = smoothstep((now - flight.start) / flight.duration);
    this.camera.position.lerpVectors(flight.fromPosition, flight.toPosition, t);
    this.controls.target.lerpVectors(flight.fromTarget, flight.toTarget, t);
    this.controls.update();
    if (now - flight.start >= flight.duration) this.flight = null;
    this.requestRender();
  }

  private cancelFlight(): void {
    if (!this.flight) return;
    this.flight = null;
    this.requestRender();
  }

  private setHighlight(partId: string | null, on: boolean): void {
    if (!partId) return;
    const part = this.parts.get(partId);
    if (!part) return;
    for (const mesh of part.meshes) {
      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const material of materials) {
        if (!('emissive' in material)) continue;
        const std = material as THREE.MeshStandardMaterial;
        const baseColor = (mesh.userData.baseEmissive as number | undefined) ?? 0x000000;
        const baseIntensity =
          (mesh.userData.baseEmissiveIntensity as number | undefined) ?? 1;
        if (on) {
          std.emissive.setHex(HIGHLIGHT_COLOR);
          std.emissiveIntensity = HIGHLIGHT_INTENSITY;
        } else {
          std.emissive.setHex(baseColor);
          std.emissiveIntensity = baseIntensity;
        }
      }
    }
  }

  private storeBaseEmissive(mesh: THREE.Mesh): void {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const first = materials[0] as THREE.MeshStandardMaterial;
    if (first && 'emissive' in first) {
      mesh.userData.baseEmissive = first.emissive.getHex();
      mesh.userData.baseEmissiveIntensity = first.emissiveIntensity;
    }
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    this.pointerDownAt = { x: event.clientX, y: event.clientY };
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    this.updatePointer(event);
    if (this.measureMode) {
      this.renderer.domElement.style.cursor = 'crosshair';
      return;
    }
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'default';
  };

  private readonly handleClick = (event: MouseEvent): void => {
    if (this.measureMode && !this.compareMode) {
      this.handleMeasureClick(event);
      return;
    }
    // Игнорируем клики, которые на самом деле конец вращения камеры
    if (
      this.pointerDownAt &&
      (Math.abs(event.clientX - this.pointerDownAt.x) > 6 ||
        Math.abs(event.clientY - this.pointerDownAt.y) > 6)
    ) {
      return;
    }
    this.updatePointer(event);
    if (this.compareMode) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const onLeftHalf = event.clientX - rect.left < rect.width * this.compareSplit;
      if (!onLeftHalf) {
        this.selectPart(null);
        return;
      }
    }
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    const partId =
      hits.length > 0
        ? ((hits[0].object.userData.partId as string | undefined) ?? null)
        : null;
    this.selectPart(partId, { focus: false });
  };

  private updatePointer(event: MouseEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  private updateHotspots(): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const projected = new THREE.Vector3();
    // сначала проецируем все anchor, потом разводим метки на экране, чтобы не накладывались
    const visible: { hotspot: Hotspot; x: number; y: number }[] = [];
    for (const hotspot of this.hotspots) {
      projected.copy(hotspot.anchor).project(this.camera);
      const inFront = projected.z < 1;
      hotspot.element.classList.toggle('hotspot-hidden', !inFront);
      if (!inFront) continue;
      visible.push({
        hotspot,
        x: ((projected.x + 1) / 2) * rect.width,
        y: ((1 - projected.y) / 2) * rect.height,
      });
    }
    // de-clutter: сортируем по y и разводим вертикально с минимальным зазором (высота метки ~24px)
    const MIN_GAP = 26;
    visible.sort((a, b) => a.y - b.y || a.x - b.x);
    for (let i = 1; i < visible.length; i += 1) {
      if (visible[i].y - visible[i - 1].y < MIN_GAP) visible[i].y = visible[i - 1].y + MIN_GAP;
    }
    for (const { hotspot, x, y } of visible) {
      // на узком экране (телефон) метка не должна уходить за край — прижимаем внутрь
      const halfW = hotspot.element.offsetWidth / 2 + 6;
      const minX = Math.min(halfW, rect.width / 2);
      const maxX = Math.max(rect.width - halfW, rect.width / 2);
      const cx = Math.min(Math.max(x, minX), maxX);
      const cy = Math.max(y, 10);
      hotspot.element.style.transform = `translate(-50%, -50%) translate(${cx}px, ${cy}px)`;
    }
  }
}
