import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { PartsCatalog } from '../parts';
import type { MeshSuggestInput } from '../mapping-suggest';
import type { ExplodeMode, ExplodeSettings } from '../exploded-view';
import { ArModule } from './ar';
import { ClipModule } from './clip';
import { CompareModule } from './compare';
import { CoreModule } from './core';
import { ExplodeModule } from './explode';
import { HotspotsModule } from './hotspots';
import { MeasureModule } from './measure';
import { ModelLoadModule } from './model-load';
import { PartsModule } from './parts';

export type { EnvironmentPreset, ViewMode } from './types';
import {
  createViewerState,
  DEFAULT_LIGHTING,
  type LightingSettings,
  type MeshPickInfo,
  type EnvironmentPreset,
  type PartExplodeOverride,
  type ViewMode,
  type ViewerOptions,
  type ViewerState,
} from './types';

export {
  DEFAULT_LIGHTING,
  type LightingSettings,
  type PartExplodeOverride,
  type ViewerOptions,
};

/**
 * Вьюер 3D-модели с рендер-лупом «по требованию»: кадр рисуется только
 * при движении камеры, инвалидации или изменении сцены. Для продуктового
 * вьюера (будет 30 FPS) это экономит батарею, покупатель читает
 * описание деталей.
 * Фасад: публичный API не менялся при сплите на модули (см. issue #40).
 */
export class Viewer {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;

  readonly container: HTMLElement;
  readonly state: ViewerState;

  readonly core: CoreModule;
  readonly modelLoad: ModelLoadModule;
  readonly parts: PartsModule;
  readonly hotspots: HotspotsModule;
  readonly explode: ExplodeModule;
  readonly clip: ClipModule;
  readonly measure: MeasureModule;
  readonly compare: CompareModule;
  readonly ar: ArModule;

  constructor(container: HTMLElement, options: ViewerOptions = {}) {
    this.container = container;
    this.state = createViewerState(options);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);

    this.core = new CoreModule(this);
    this.modelLoad = new ModelLoadModule(this);
    this.parts = new PartsModule(this);
    this.hotspots = new HotspotsModule(this);
    this.explode = new ExplodeModule(this);
    this.clip = new ClipModule(this);
    this.measure = new MeasureModule(this);
    this.compare = new CompareModule(this);
    this.ar = new ArModule(this);

    this.core.init();
  }

  /** Просит перерисовать кадр при следующем rAF. */
  requestRender(): void {
    this.core.requestRender();
  }

  setLighting(patch: Partial<LightingSettings>): void {
    this.core.setLighting(patch);
  }

  getLighting(): LightingSettings {
    return this.core.getLighting();
  }

  resetCamera(): void {
    this.core.resetCamera();
  }

  setAutoRotate(on: boolean): void {
    this.core.setAutoRotate(on);
  }

  isAutoRotate(): boolean {
    return this.core.isAutoRotate();
  }

  setLabelsVisible(visible: boolean): void {
    this.core.setLabelsVisible(visible);
  }

  captureSnapshot(): string | null {
    return this.core.captureSnapshot();
  }

  captureThumbnail(maxSize = 160): string | null {
    return this.core.captureThumbnail(maxSize);
  }

  async exportGLB(options: { keepExploded?: boolean } = {}): Promise<Blob> {
    return this.core.exportGLB(options);
  }

  addObject(root: THREE.Object3D): void {
    this.core.addObject(root);
  }

  setModel(root: THREE.Object3D): void {
    this.core.setModel(root);
  }

  clearModel(): void {
    this.core.clearModel();
  }

  setCompareMode(on: boolean): void {
    this.compare.setCompareMode(on);
  }

  isCompareMode(): boolean {
    return this.compare.isCompareMode();
  }

  getCompareSplit(): number {
    return this.compare.getCompareSplit();
  }

  setCompareSplit(t: number): void {
    this.compare.setCompareSplit(t);
  }

  setCompareModel(root: THREE.Object3D): void {
    this.compare.setCompareModel(root);
  }

  clearCompareModel(): void {
    this.compare.clearCompareModel();
  }

  hasCompareModel(): boolean {
    return this.compare.hasCompareModel();
  }

  getCompareMeshCount(): number {
    return this.compare.getCompareMeshCount();
  }

  async loadGLB(url: string): Promise<THREE.Group> {
    return this.modelLoad.loadGLB(url);
  }

  async loadModelFile(file: File): Promise<THREE.Object3D> {
    return this.modelLoad.loadModelFile(file);
  }

  async loadCompareFile(file: File): Promise<THREE.Object3D> {
    return this.modelLoad.loadCompareFile(file);
  }

  getRegisteredPartIds(): string[] {
    return this.parts.getRegisteredPartIds();
  }

  getMeshNames(): string[] {
    return this.parts.getMeshNames();
  }

  getMeshList(): { index: number; name: string }[] {
    return this.parts.getMeshList();
  }

  setMeshPickHandler(handler: ((info: MeshPickInfo) => void) | null): void {
    this.parts.setMeshPickHandler(handler);
  }

  highlightMeshByIndex(meshIndex: number | null): void {
    this.parts.highlightMeshByIndex(meshIndex);
  }

  getMeshSuggestInputs(): MeshSuggestInput[] {
    return this.parts.getMeshSuggestInputs();
  }

  applyPartMapping(catalog: PartsCatalog, mapping: Record<number, string>): void {
    this.parts.applyPartMapping(catalog, mapping);
  }

  registerParts(
    catalog: PartsCatalog,
    root: THREE.Object3D,
    options: { positional?: boolean } = {},
  ): void {
    this.parts.registerParts(catalog, root, options);
  }

  getPartMapping(): Record<number, string> {
    return this.parts.getPartMapping();
  }

  splitMeshByIndex(catalog: PartsCatalog, meshIndex: number): number {
    return this.parts.splitMeshByIndex(catalog, meshIndex);
  }

  mergeMeshesByIndices(catalog: PartsCatalog, meshIndices: number[]): number {
    return this.parts.mergeMeshesByIndices(catalog, meshIndices);
  }

  setExploded(target: number): void {
    this.explode.setExploded(target);
  }

  getExploded(): number {
    return this.explode.getExploded();
  }

  setExplodeSettings(settings: Partial<ExplodeSettings>): void {
    this.explode.setExplodeSettings(settings);
  }

  getExplodeSettings(): ExplodeSettings {
    return this.explode.getExplodeSettings();
  }

  getExplodeMode(): ExplodeMode {
    return this.explode.getExplodeMode();
  }

  setPartExplodeOverride(partId: string, patch: PartExplodeOverride): void {
    this.explode.setPartExplodeOverride(partId, patch);
  }

  getPartExplodeOverrides(): Record<string, PartExplodeOverride> {
    return this.explode.getPartExplodeOverrides();
  }

  setPartExplodeOverrides(overrides: Record<string, PartExplodeOverride>): void {
    this.explode.setPartExplodeOverrides(overrides);
  }

  setClipping(t: number): void {
    this.clip.setClipping(t);
  }

  getClipping(): number {
    return this.clip.getClipping();
  }

  setPartClipOverride(partId: string, t: number): void {
    this.clip.setPartClipOverride(partId, t);
  }

  getPartClipOverrides(): Record<string, number> {
    return this.clip.getPartClipOverrides();
  }

  setPartClipOverrides(overrides: Record<string, number>): void {
    this.clip.setPartClipOverrides(overrides);
  }

  setViewMode(mode: ViewMode): void {
    this.core.setViewMode(mode);
  }

  setMeasureMode(on: boolean): void {
    this.measure.setMeasureMode(on);
  }

  isMeasureMode(): boolean {
    return this.measure.isMeasureMode();
  }

  getMeasurements(): { distanceMm: number }[] {
    return this.measure.getMeasurements();
  }

  get modelBox(): THREE.Box3 {
    return this.state.modelBox;
  }

  clearMeasurements(): void {
    this.measure.clearMeasurements();
  }

  addHotspotsForParts(labels: Record<string, string>): void {
    this.hotspots.addHotspotsForParts(labels);
  }

  addHotspot(partId: string, anchor: THREE.Vector3, label: string): HTMLButtonElement {
    return this.hotspots.addHotspot(partId, anchor, label);
  }

  setHotspotEditMode(on: boolean): void {
    this.hotspots.setHotspotEditMode(on);
  }

  isHotspotEditMode(): boolean {
    return this.hotspots.isHotspotEditMode();
  }

  setAnchorOverrides(overrides: Record<string, [number, number, number]>): void {
    this.hotspots.setAnchorOverrides(overrides);
  }

  getAnchorOverrides(): Record<string, [number, number, number]> {
    return this.hotspots.getAnchorOverrides();
  }

  clearAnchorOverride(partId: string): void {
    this.hotspots.clearAnchorOverride(partId);
  }

  getSelectedPartId(): string | null {
    return this.parts.getSelectedPartId();
  }

  getFps(): number {
    return this.state.fps;
  }

  selectPart(partId: string | null, options: { focus?: boolean } = {}): void {
    this.parts.selectPart(partId, options);
  }

  async startAR(): Promise<boolean> {
    return this.ar.startAR();
  }

  stopAR(): void {
    this.ar.stopAR();
  }

  isArActive(): boolean {
    return this.ar.isArActive();
  }

  setEnvironment(preset: EnvironmentPreset): void {
    this.core.setEnvironment(preset);
  }

  /** Пересчитать layout/камеру (ориентация, visualViewport на мобильном). */
  refreshLayout(): void {
    this.core.handleResize();
  }

  arAdjustScale(factor: number): void {
    this.ar.adjustScale(factor);
  }

  arScreenDragTo(clientX: number, clientY: number): void {
    this.ar.screenDragTo(clientX, clientY);
  }

  arSetLocked(v: boolean): void {
    this.ar.setLocked(v);
  }

  arIsLocked(): boolean {
    return this.ar.isLocked();
  }

  arRotateY(delta: number): void {
    this.ar.rotateY(delta);
  }

  arRotateX(delta: number): void {
    this.ar.rotateX(delta);
  }

  arPlacedScreenCenter(): { x: number; y: number } | null {
    return this.ar.placedScreenCenter();
  }

  dispose(): void {
    const s = this.state;
    s.disposed = true;
    this.ar.stopAR();
    s.resizeObserver?.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.parts.handlePointerMove);
    dom.removeEventListener('pointerdown', this.parts.handlePointerDown);
    dom.removeEventListener('click', this.parts.handleClick);
    for (const hotspot of s.hotspots) hotspot.element.remove();
    s.hotspots.length = 0;
    this.modelLoad.revokeArchiveUrls();
    this.compare.clearCompareModel();
    s.compareDivider?.remove();
    s.compareTagA?.remove();
    s.compareTagB?.remove();
    this.renderer.dispose();
  }
}
