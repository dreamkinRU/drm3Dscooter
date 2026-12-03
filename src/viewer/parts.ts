import * as THREE from 'three';
import { resolvePartFromNames, type PartsCatalog } from '../parts';
import { classifyPartByPosition } from '../part-position';
import { tightMeshBox } from '../model-prepare';
import { mergeGeometries, splitGeometryByComponents } from '../mesh-split';
import type { MeshSuggestInput } from '../mapping-suggest';
import type { MeshPickInfo, RegisteredPart } from './types';
import type { Viewer } from './index';

const HIGHLIGHT_COLOR = 0x4f7396;
const HIGHLIGHT_INTENSITY = 0.3;

/**
 * Детали модели: registerParts, mapping индекс->partId, highlight
 * выбранной детали, пикинг кликом. HTML-хотспоты и anchor-редактор — в hotspots.ts.
 */
export class PartsModule {
  constructor(private readonly v: Viewer) {}

  /** id деталей, распознанных в текущей модели по каталогу. */
  getRegisteredPartIds(): string[] {
    return Array.from(this.v.state.parts.keys());
  }

  /** Уникальные непустые имена мешей текущей модели (подсказка, если детали не распознаны). */
  getMeshNames(): string[] {
    const names = new Set<string>();
    this.v.state.modelRoot?.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.name) names.add(mesh.name);
    });
    return Array.from(names);
  }

  /** Все меши модели по порядку обхода (для ручного маппинга: индекс + имя). */
  getMeshList(): { index: number; name: string }[] {
    const list: { index: number; name: string }[] = [];
    this.v.state.modelRoot?.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) list.push({ index: list.length, name: mesh.name });
    });
    return list;
  }

  /** Индекс меша в порядке обхода modelRoot (тот же порядок, что в getMeshList). */
  private meshIndexOf(target: THREE.Object3D): number {
    let i = -1;
    let found = -1;
    this.v.state.modelRoot?.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        i += 1;
        if (obj === target && found < 0) found = i;
      }
    });
    return found;
  }

  /** Хендлер клика по мешу в 3D (редактор деталей: сначала клик мышью, потом назначение группы). */
  setMeshPickHandler(handler: ((info: MeshPickInfo) => void) | null): void {
    this.v.state.onMeshPick = handler;
  }

  /** Подсветка одного меша по индексу getMeshList (null — снять подсветку). */
  highlightMeshByIndex(meshIndex: number | null): void {
    const s = this.v.state;
    if (s.highlightedMeshIndex != null) this.setMeshHighlight(s.highlightedMeshIndex, false);
    s.highlightedMeshIndex = meshIndex;
    if (meshIndex != null) this.setMeshHighlight(meshIndex, true);
    this.v.requestRender();
  }

  private setMeshHighlight(meshIndex: number, on: boolean): void {
    let i = -1;
    this.v.state.modelRoot?.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      i += 1;
      if (i !== meshIndex) return;
      if (mesh.userData.baseEmissive === undefined) this.storeBaseEmissive(mesh);
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        if (!('emissive' in material)) continue;
        const std = material as THREE.MeshStandardMaterial;
        if (on) {
          std.emissive.setHex(HIGHLIGHT_COLOR);
          std.emissiveIntensity = HIGHLIGHT_INTENSITY;
        } else {
          std.emissive.setHex((mesh.userData.baseEmissive as number | undefined) ?? 0x000000);
          std.emissiveIntensity = (mesh.userData.baseEmissiveIntensity as number | undefined) ?? 1;
        }
      }
    });
  }

  /** Признаки мешей для авто-предложений редактора маппинга (имена + позиция + размер). */
  getMeshSuggestInputs(): MeshSuggestInput[] {
    const inputs: MeshSuggestInput[] = [];
    const root = this.v.state.modelRoot;
    if (!root) return inputs;
    const meshes: THREE.Mesh[] = [];
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
    });
    root.updateMatrixWorld(true);
    const modelBox = new THREE.Box3();
    for (const mesh of meshes) modelBox.union(tightMeshBox(mesh));
    const modelSize = modelBox.getSize(new THREE.Vector3());
    const modelMax = Math.max(modelSize.x, modelSize.y, modelSize.z);
    for (const mesh of meshes) {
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
      const box = tightMeshBox(mesh);
      const size = box.getSize(new THREE.Vector3());
      inputs.push({
        name: mesh.name,
        extraNames: names.slice(1),
        positionHint: modelBox.isEmpty() ? null : classifyPartByPosition(box, modelBox),
        sizeShare: modelMax > 1e-6 ? Math.max(size.x, size.y, size.z) / modelMax : 0,
      });
    }
    return inputs;
  }

  /**
   * Ручной маппинг мешей (по индексу из getMeshList) на детали каталога:
   * выставляет userData.partId и пере-регистрирует части с нуля.
   */
  applyPartMapping(catalog: PartsCatalog, mapping: Record<number, string>): void {
    const s = this.v.state;
    if (!s.modelRoot) return;
    const meshes: THREE.Mesh[] = [];
    s.modelRoot.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) meshes.push(mesh);
    });
    meshes.forEach((mesh, index) => {
      const partId = mapping[index];
      if (partId) mesh.userData.partId = partId;
      else delete mesh.userData.partId;
    });
    s.parts.clear();
    s.pickables.length = 0;
    s.highlightedMeshIndex = null;
    for (const hotspot of s.hotspots) hotspot.element.remove();
    s.hotspots.length = 0;
    this.registerParts(catalog, s.modelRoot, { positional: false });
    this.v.selectPart(null);
    this.v.requestRender();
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
    const s = this.v.state;
    const meshes: THREE.Mesh[] = [];
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
    });
    // общий bbox модели — для позиционного распознавания нераспознанных мешей
    root.updateMatrixWorld(true);
    const modelBox = new THREE.Box3();
    for (const mesh of meshes) modelBox.union(tightMeshBox(mesh));
    s.modelBox.copy(modelBox);

    // все меши участвуют во взрыв-схеме: базовые position/center кэшируются сразу
    s.allMeshes = meshes;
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
      // фолбэк «по модели»: деталь определяем по её положению (верх -> руль, низ сзади -> колесо, ...)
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

      s.pickables.push(mesh);
      const entry: RegisteredPart = s.parts.get(partId) ?? {
        meshes: [],
        center: new THREE.Vector3(),
        bbox: new THREE.Box3(),
        baseCenter: new THREE.Vector3(),
        baseBBox: new THREE.Box3(),
      };
      entry.meshes.push(mesh);
      s.parts.set(partId, entry);
    }

    for (const part of s.parts.values()) {
      part.bbox.makeEmpty();
      for (const mesh of part.meshes) part.bbox.union(tightMeshBox(mesh));
      part.bbox.getCenter(part.center);
      part.baseCenter.copy(part.center);
      part.baseBBox.copy(part.bbox);
    }
    if (!modelBox.isEmpty()) modelBox.getCenter(s.modelCenter);
    this.v.requestRender();
  }

  /** Текущий маппинг мешей на детали (index как в getMeshList -> partId) — для сохранения. */
  /**
   * Разделить mesh (индекс как в getMeshList) на связные компоненты геометрии: исходный mesh
   * заменяется на N meshes «<имя>_part<i>» на том же месте в дереве (порядок обхода сохраняется),
   * каждая часть наследует текущее назначение partId. Возвращает число частей
   * (0 — mesh не найден, 1 — объект и так из одной части).
   */
  splitMeshByIndex(catalog: PartsCatalog, meshIndex: number): number {
    const s = this.v.state;
    const meshes: THREE.Mesh[] = [];
    s.modelRoot?.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
    });
    const target = meshes[meshIndex];
    if (!target || !target.parent) return 0;
    const geoms = splitGeometryByComponents(target.geometry);
    if (geoms.length <= 1) return geoms.length;
    const parent = target.parent;
    const at = parent.children.indexOf(target);
    const partId = target.userData.partId as string | undefined;
    const baseName = target.name || 'mesh';
    const material = target.material;
    parent.remove(target);
    const created: THREE.Mesh[] = [];
    geoms.forEach((geom, i) => {
      const m = new THREE.Mesh(geom, material);
      m.name = `${baseName}_part${i}`;
      m.position.copy(target.position);
      m.quaternion.copy(target.quaternion);
      m.scale.copy(target.scale);
      if (partId) m.userData.partId = partId;
      created.push(m);
    });
    // части вставляем на место исходного mesh — чтобы сохранить порядок обхода
    created.forEach((m, i) => {
      parent.children.splice(at + i, 0, m);
      m.parent = parent;
    });
    target.geometry.dispose();
    this.applyPartMapping(catalog, this.getPartMapping());
    return created.length;
  }

  /**
   * Объединить несколько meshes (индексы как в getMeshList) в один mesh на месте первого:
   * геометрии сливаются с учётом их трансформов (относительно modelRoot), назначение partId
   * сохраняется, если у всех было одинаковое. Возвращает число объединённых meshes (0 — меньше двух).
   */
  mergeMeshesByIndices(catalog: PartsCatalog, meshIndices: number[]): number {
    const s = this.v.state;
    if (!s.modelRoot) return 0;
    const meshes: THREE.Mesh[] = [];
    s.modelRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
    });
    const targets = meshIndices.map((i) => meshes[i]).filter((m): m is THREE.Mesh => !!m);
    if (targets.length < 2) return 0;
    const root = s.modelRoot;
    root.updateMatrixWorld(true);
    const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const geoms = targets.map((m) => {
      const g = m.geometry.clone();
      const rel = new THREE.Matrix4().multiplyMatrices(rootInv, m.matrixWorld);
      g.applyMatrix4(rel);
      return g;
    });
    const merged = mergeGeometries(geoms);
    const first = targets[0];
    const parent = first.parent;
    if (!parent) return 0;
    const at = parent.children.indexOf(first);
    const partIds = new Set(
      targets.map((m) => m.userData.partId as string | undefined).filter((p): p is string => !!p),
    );
    const partId = partIds.size === 1 ? [...partIds][0] : undefined;
    const mergedMesh = new THREE.Mesh(merged, first.material);
    mergedMesh.name = first.name || 'mesh';
    if (partId) mergedMesh.userData.partId = partId;
    for (const m of targets) {
      parent.remove(m);
      m.geometry.dispose();
    }
    parent.children.splice(at, 0, mergedMesh);
    mergedMesh.parent = parent;
    this.applyPartMapping(catalog, this.getPartMapping());
    return targets.length;
  }

  getPartMapping(): Record<number, string> {
    const out: Record<number, string> = {};
    let i = 0;
    this.v.state.modelRoot?.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        const partId = mesh.userData.partId as string | undefined;
        if (partId) out[i] = partId;
        i += 1;
      }
    });
    return out;
  }

  /** Выбирает деталь (или снимает выделение при null). */
  /** Текущая выделенная деталь (для статус-бара). */
  getSelectedPartId(): string | null {
    return this.v.state.selectedPartId;
  }

  selectPart(partId: string | null, options: { focus?: boolean } = {}): void {
    const s = this.v.state;
    if (s.selectedPartId === partId) return;
    this.setHighlight(s.selectedPartId, false);
    s.selectedPartId = partId;
    this.setHighlight(partId, true);
    if (partId && options.focus) this.v.core.focusPart(partId);
    this.updateSelectionBox();
    this.v.requestRender();
    s.onPartSelect(partId);
  }

  /** Bounding-box рамка вокруг выбранной детали (как в 3D-редакторах). */
  private updateSelectionBox(): void {
    const s = this.v.state;
    const box = s.selectionBox;
    if (!box) return;
    const part = s.selectedPartId ? s.parts.get(s.selectedPartId) : null;
    if (!part || part.meshes.length === 0) {
      box.visible = false;
      return;
    }
    const b = new THREE.Box3();
    for (const mesh of part.meshes) b.expandByObject(mesh);
    if (b.isEmpty()) {
      box.visible = false;
      return;
    }
    box.box.copy(b);
    box.visible = true;
  }

  private setHighlight(partId: string | null, on: boolean): void {
    if (!partId) return;
    const part = this.v.state.parts.get(partId);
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

  readonly handlePointerDown = (event: PointerEvent): void => {
    this.v.state.pointerDownAt = { x: event.clientX, y: event.clientY };
  };

  readonly handlePointerMove = (event: PointerEvent): void => {
    const s = this.v.state;
    this.updatePointer(event);
    if (s.measureMode) {
      this.v.renderer.domElement.style.cursor = 'crosshair';
      return;
    }
    s.raycaster.setFromCamera(s.pointer, this.v.camera);
    const hits = s.raycaster.intersectObjects(s.pickables, false);
    this.v.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'default';
  };

  readonly handleClick = (event: MouseEvent): void => {
    const s = this.v.state;
    if (s.measureMode && !s.compareMode) {
      this.v.measure.handleMeasureClick(event);
      return;
    }
    // Игнорируем клики, которые на самом деле drag камеры
    if (
      s.pointerDownAt &&
      (Math.abs(event.clientX - s.pointerDownAt.x) > 6 ||
        Math.abs(event.clientY - s.pointerDownAt.y) > 6)
    ) {
      return;
    }
    this.updatePointer(event);
    if (s.compareMode) {
      const rect = this.v.renderer.domElement.getBoundingClientRect();
      const onLeftHalf = event.clientX - rect.left < rect.width * s.compareSplit;
      if (!onLeftHalf) {
        this.v.selectPart(null);
        return;
      }
    }
    s.raycaster.setFromCamera(s.pointer, this.v.camera);
    let hits = s.raycaster.intersectObjects(s.pickables, false);
    // fallback: клик по нераспознанному mesh — тоже репортим в onMeshPick (partId = null),
    // чтобы click-to-identify работал для любой детали модели, а не только для сопоставленной
    if (hits.length === 0 && s.allMeshes.length > 0) {
      hits = s.raycaster.intersectObjects(s.allMeshes, false);
    }
    const partId =
      hits.length > 0
        ? ((hits[0].object.userData.partId as string | undefined) ?? null)
        : null;
    if (s.onMeshPick && hits.length > 0) {
      const mesh = hits[0].object;
      s.onMeshPick({
        meshIndex: this.meshIndexOf(mesh),
        meshName: mesh.name,
        partId: (mesh.userData.partId as string | undefined) ?? null,
      });
    }
    this.v.selectPart(partId, { focus: false });
  };

  updatePointer(event: MouseEvent): void {
    const s = this.v.state;
    const rect = this.v.renderer.domElement.getBoundingClientRect();
    s.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  private detectPartId(catalog: PartsCatalog, mesh: THREE.Mesh): string | null {
    // Кандидаты: имя меша, имена всех родителей до корня (узлы glTF/FBX часто названы осмысленно), имена материалов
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
}
