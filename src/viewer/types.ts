import * as THREE from 'three';
import type { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { DEFAULT_EXPLODE_SETTINGS, type ExplodeSettings } from '../exploded-view';
import type { ArSession } from '../ar-mode';

/** Персональная настройка детали для взрыв-схемы: любые поля ExplodeSettings (issue #36). */
export type PartExplodeOverride = Partial<ExplodeSettings>;

export type ViewMode = 'shaded' | 'wireframe' | 'xray';

/** Пресеты фона-окружения 3D-сцены (кнопка «Окружение» в рельсе). */
export type EnvironmentPreset = 'none' | 'ground' | 'grid' | 'studio' | 'night' | 'street' | 'garage' | 'room';

export interface RegisteredPart {
  meshes: THREE.Mesh[];
  center: THREE.Vector3;
  bbox: THREE.Box3;
  /** Исходный центр до взрыв-схемы — от него считается смещение при слиянии. */
  baseCenter: THREE.Vector3;
  /** Исходный bbox до взрыв-схемы — в applyExploded он сдвигается на offset без обхода геометрии. */
  baseBBox: THREE.Box3;
}

export interface Hotspot {
  partId: string;
  anchor: THREE.Vector3;
  element: HTMLButtonElement;
}

export interface Measurement {
  a: THREE.Vector3;
  b: THREE.Vector3;
  line: THREE.Line;
  label: HTMLDivElement;
}

export interface CameraFlight {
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

/** Результат клика мышью по мешу в 3D (для редактора деталей: click-to-identify). */
export interface MeshPickInfo {
  meshIndex: number;
  meshName: string;
  partId: string | null;
}

export interface ViewerOptions {
  /** Вызывается при смене выбранной детали (null = ничего не выбрано) */
  onPartSelect?: (partId: string | null) => void;
  /** Вызывается после ручного перемещения hotspot (редактор меток) */
  onAnchorsChange?: (anchors: Record<string, [number, number, number]>) => void;
  /** Уведомление о старте/завершении AR-сессии (WebXR) — для подсветки кнопки. */
  onArStateChange?: (active: boolean) => void;
  /** Вызывается, когда модель установлена/перемещена в AR (tap). */
  onArPlaced?: () => void;
}

/** Всё изменяемое состояние Viewer, разделяемое между модулями. */
export interface ViewerState {
  raycaster: THREE.Raycaster;
  pointer: THREE.Vector2;
  resizeObserver: ResizeObserver | null;
  parts: Map<string, RegisteredPart>;
  pickables: THREE.Mesh[];
  /** Все меши модели — взрыв-схема разводит и нераспознанные меши. */
  allMeshes: THREE.Mesh[];
  hotspots: Hotspot[];
  onPartSelect: (partId: string | null) => void;
  onMeshPick: ((info: MeshPickInfo) => void) | null;
  highlightedMeshIndex: number | null;
  onAnchorsChange?: (anchors: Record<string, [number, number, number]>) => void;
  onArStateChange?: (active: boolean) => void;
  onArPlaced?: () => void;
  arSession: ArSession | null;
  modelRoot: THREE.Object3D | null;
  ground: THREE.Group | null;
  selectionBox: THREE.Box3Helper | null;
  viewMode: ViewMode;
  environment: EnvironmentPreset;
  selectedPartId: string | null;
  needsRender: boolean;
  /** FPS рендер-лупа (обновляется ~2 раза в секунду) — для статус-бара. */
  fps: number;
  disposed: boolean;
  pointerDownAt: { x: number; y: number } | null;
  flight: CameraFlight | null;
  archiveUrls: string[];
  exploded: number;
  explodedTarget: number;
  explodedFrom: number;
  explodedStart: number;
  explodeSettings: ExplodeSettings;
  modelCenter: THREE.Vector3;
  modelBox: THREE.Box3;
  clipPlane: THREE.Plane;
  clipT: number;
  partExplodeOverrides: Map<string, PartExplodeOverride>;
  clipPartOverrides: Map<string, number>;
  clipPartPlanes: Map<string, THREE.Plane>;
  measureMode: boolean;
  hotspotEditMode: boolean;
  anchorOverrides: Map<string, THREE.Vector3>;
  measurePoints: THREE.Vector3[];
  measurements: Measurement[];
  ktx2Loader: KTX2Loader | null;
  lighting: LightingSettings;
  keyLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  compareMode: boolean;
  compareSplit: number;
  compareScene: THREE.Scene;
  compareCamera: THREE.PerspectiveCamera;
  compareRoot: THREE.Object3D | null;
  compareCenter: THREE.Vector3;
  compareMeshes: THREE.Mesh[];
  compareUrls: string[];
  compareDivider: HTMLDivElement | null;
  compareTagA: HTMLDivElement | null;
  compareTagB: HTMLDivElement | null;
  compareKeyLight: THREE.DirectionalLight;
  compareFillLight: THREE.DirectionalLight;
  compareHemiLight: THREE.HemisphereLight;
  compareAmbientLight: THREE.AmbientLight;
}

export function createViewerState(options: ViewerOptions): ViewerState {
  return {
    raycaster: new THREE.Raycaster(),
    pointer: new THREE.Vector2(),
    resizeObserver: null,
    parts: new Map(),
    pickables: [],
    allMeshes: [],
    hotspots: [],
    onPartSelect: options.onPartSelect ?? (() => undefined),
    onMeshPick: null,
    highlightedMeshIndex: null,
    onAnchorsChange: options.onAnchorsChange,
    onArStateChange: options.onArStateChange,
    onArPlaced: options.onArPlaced,
    arSession: null,
    modelRoot: null,
    ground: null,
    selectionBox: null,
    viewMode: 'shaded',
    environment: 'ground',
    selectedPartId: null,
    needsRender: true,
    fps: 0,
    disposed: false,
    pointerDownAt: null,
    flight: null,
    archiveUrls: [],
    exploded: 0,
    explodedTarget: 0,
    explodedFrom: 0,
    explodedStart: 0,
    explodeSettings: { ...DEFAULT_EXPLODE_SETTINGS },
    modelCenter: new THREE.Vector3(),
    modelBox: new THREE.Box3(),
    clipPlane: new THREE.Plane(new THREE.Vector3(0, -1, 0), 0),
    clipT: 0,
    partExplodeOverrides: new Map(),
    clipPartOverrides: new Map(),
    clipPartPlanes: new Map(),
    measureMode: false,
    hotspotEditMode: false,
    anchorOverrides: new Map(),
    measurePoints: [],
    measurements: [],
    ktx2Loader: null,
    lighting: { ...DEFAULT_LIGHTING },
    keyLight: new THREE.DirectionalLight(0xffffff, DEFAULT_LIGHTING.key),
    fillLight: new THREE.DirectionalLight(0xbfd0e0, DEFAULT_LIGHTING.fill),
    hemiLight: new THREE.HemisphereLight(0xf2f5f9, 0x2a2e36, DEFAULT_LIGHTING.hemi),
    ambientLight: new THREE.AmbientLight(0xffffff, DEFAULT_LIGHTING.ambient),
    compareMode: false,
    compareSplit: 0.5,
    compareScene: new THREE.Scene(),
    compareCamera: new THREE.PerspectiveCamera(45, 1, 0.1, 100),
    compareRoot: null,
    compareCenter: new THREE.Vector3(),
    compareMeshes: [],
    compareUrls: [],
    compareDivider: null,
    compareTagA: null,
    compareTagB: null,
    compareKeyLight: new THREE.DirectionalLight(0xffffff, DEFAULT_LIGHTING.key),
    compareFillLight: new THREE.DirectionalLight(0xbfd0e0, DEFAULT_LIGHTING.fill),
    compareHemiLight: new THREE.HemisphereLight(0xf2f5f9, 0x2a2e36, DEFAULT_LIGHTING.hemi),
    compareAmbientLight: new THREE.AmbientLight(0xffffff, DEFAULT_LIGHTING.ambient),
  };
}
