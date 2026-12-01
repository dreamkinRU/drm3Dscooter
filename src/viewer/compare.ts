import * as THREE from 'three';
import {
  ensureVertexNormals,
  liftBlackMaterials,
  normalizeModelScale,
  setDoubleSided,
  splitByMaterial,
} from '../model-prepare';
import type { Viewer } from './index';

export const COMPARE_SPLIT_MIN = 0.2;
export const COMPARE_SPLIT_MAX = 0.8;

/** Доля левой половины в compare-режиме, зажатая в [0.2, 0.8]. */
export function clampCompareSplit(t: number): number {
  return Math.min(Math.max(t, COMPARE_SPLIT_MIN), COMPARE_SPLIT_MAX);
}

/** Пиксельная граница split вьюпорта, зажатая внутрь [1, w-1]. */
export function computeSplitX(widthPx: number, split: number): number {
  return Math.max(1, Math.min(widthPx - 1, Math.round(widthPx * split)));
}

/** Режим сравнения: два scissor-вьюпорта в одном canvas, разделитель с тегами A/B. */
export class CompareModule {
  constructor(private readonly v: Viewer) {}

  /** Вторая сцена для модели B: свои огни, то же IBL-окружение. */
  initScene(): void {
    const s = this.v.state;
    s.compareScene.background = new THREE.Color(0x0c0f14);
    s.compareScene.environment = this.v.scene.environment;
    s.compareKeyLight.position.set(3, 5, 2);
    s.compareFillLight.position.set(-4, 2.5, -3);
    s.compareScene.add(s.compareAmbientLight, s.compareHemiLight, s.compareKeyLight, s.compareFillLight);
  }

  /** Разделитель половин + теги A/B поверх canvas. */
  createOverlays(): void {
    const s = this.v.state;
    const container = this.v.container;
    const divider = document.createElement('div');
    divider.id = 'compare-divider';
    divider.dataset.testid = 'compare-divider';
    divider.title = 'Перетащите, чтобы изменить ширину половины';
    divider.addEventListener('pointerdown', this.handleCompareDividerDown);
    const tagA = document.createElement('div');
    tagA.className = 'compare-tag';
    tagA.dataset.testid = 'compare-tag-a';
    tagA.textContent = 'A';
    const tagB = document.createElement('div');
    tagB.className = 'compare-tag';
    tagB.dataset.testid = 'compare-tag-b';
    tagB.textContent = 'B';
    container.append(divider, tagA, tagB);
    s.compareDivider = divider;
    s.compareTagA = tagA;
    s.compareTagB = tagB;
  }

  /** Режим сравнения: два scissor-вьюпорта в одном canvas, разделитель появляется мышью. */
  setCompareMode(on: boolean): void {
    const s = this.v.state;
    s.compareMode = on;
    this.v.container.classList.toggle('compare-mode', on);
    this.v.core.handleResize();
  }

  isCompareMode(): boolean {
    return this.v.state.compareMode;
  }

  getCompareSplit(): number {
    return this.v.state.compareSplit;
  }

  setCompareSplit(t: number): void {
    this.v.state.compareSplit = clampCompareSplit(t);
    this.layoutCompareOverlays();
    this.v.core.handleResize();
  }

  /** Устанавливает модель B во вторую сцену: подгонка как у основной модели. */
  setCompareModel(root: THREE.Object3D): void {
    const s = this.v.state;
    this.clearCompareModel();
    normalizeModelScale(root);
    splitByMaterial(root);
    ensureVertexNormals(root);
    setDoubleSided(root);
    liftBlackMaterials(root);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (!box.isEmpty()) box.getCenter(s.compareCenter);
    else s.compareCenter.set(0, 0, 0);
    s.compareRoot = root;
    s.compareScene.add(root);
    s.compareMeshes.length = 0;
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) s.compareMeshes.push(obj as THREE.Mesh);
    });
    this.v.requestRender();
  }

  clearCompareModel(): void {
    const s = this.v.state;
    if (s.compareRoot) {
      s.compareScene.remove(s.compareRoot);
      this.v.core.disposeObject(s.compareRoot);
      s.compareRoot = null;
    }
    s.compareMeshes.length = 0;
    s.compareCenter.set(0, 0, 0);
    this.v.modelLoad.revokeUrls(s.compareUrls);
    this.v.requestRender();
  }

  hasCompareModel(): boolean {
    return this.v.state.compareRoot !== null;
  }

  getCompareMeshCount(): number {
    return this.v.state.compareMeshes.length;
  }

  readonly handleCompareDividerDown = (event: PointerEvent): void => {
    if (!this.v.state.compareMode) return;
    event.preventDefault();
    event.stopPropagation();
    const onMove = (e: PointerEvent): void => {
      const rect = this.v.container.getBoundingClientRect();
      if (rect.width > 0) this.setCompareSplit((e.clientX - rect.left) / rect.width);
    };
    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  layoutCompareOverlays(): void {
    const s = this.v.state;
    if (!s.compareDivider || !s.compareTagA || !s.compareTagB) return;
    s.compareDivider.style.left = `${Math.round(s.compareSplit * 1000) / 10}%`;
    s.compareTagA.style.left = `${Math.round((s.compareSplit / 2) * 1000) / 10}%`;
    s.compareTagB.style.left = `${Math.round(((1 + s.compareSplit) / 2) * 1000) / 10}%`;
  }

  /** Камера B = камера A, смещённая на (центр B − центр A): обе модели выглядят одинаково обрамлёнными. */
  syncCompareCamera(): void {
    const { v } = this;
    const s = v.state;
    const offset = new THREE.Vector3().subVectors(s.compareCenter, s.modelCenter);
    s.compareCamera.position.copy(v.camera.position).add(offset);
    s.compareCamera.quaternion.copy(v.camera.quaternion);
    s.compareCamera.near = v.camera.near;
    s.compareCamera.far = v.camera.far;
    s.compareCamera.updateProjectionMatrix();
  }
}
