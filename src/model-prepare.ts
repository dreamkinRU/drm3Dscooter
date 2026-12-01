import * as THREE from 'three';

/**
 * Если у меша нет атрибута normal (OBJ без vn-строк, некоторые FBX), вычисляем его:
 * без нормалей Phong/Standard-материалы считают освещение по нулевому вектору и рисуют модель чёрной.
 */
export function ensureVertexNormals(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry;
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  });
}

/**
 * OBJ-сканы (Scaniverse и т.п.) часто имеют «вывёрнутую» намотку граней —
 * тогда даже с вычисленными нормалями модель снаружи выглядит чёрной. DoubleSide лечит это.
 */
export function setDoubleSided(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) material.side = THREE.DoubleSide;
  });
}

/** Целевой максимальный размер модели после нормализации (метры). */
export const TARGET_MAX_SIZE = 1.6;

/**
 * FBX из Blender часто приходит в сантиметрах (модель 1.2 м = 122 единицы) — тогда камера
 * (near/far, maxDistance) не попадает в модель и экран чёрный/частичный. Нормализуем масштаб,
 * если модель сильно выбивается из привычного диапазона 0.3..4 м.
 */
export function normalizeModelScale(root: THREE.Object3D): void {
  const bbox = new THREE.Box3().setFromObject(root);
  if (bbox.isEmpty()) return;
  const size = bbox.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  if (maxDim <= 0 || (maxDim >= 0.3 && maxDim <= 4)) return;
  root.scale.multiplyScalar(TARGET_MAX_SIZE / maxDim);
}

/**
 * Меш с массивом материалов (FBX: сотни групп на один меш) режем на дочерние меши по materialIndex,
 * называя их «<имя меша> <имя материала>» — тогда распознавание деталей работает по именам
 * материалов (Red Light, Light White, Blinker, Floor, Charger, ...), а не по одному общему имени.
 * Атрибуты геометрии между под-мешами шарятся (индекс — только нужные грани).
 */
export function splitByMaterial(root: THREE.Object3D): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
  });
  for (const mesh of meshes) {
    const parent = mesh.parent;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const groups = mesh.geometry.groups;
    if (!parent || materials.length < 2 || groups.length < 2) continue;
    const index = mesh.geometry.getIndex();
    const byMaterial = new Map<number, number[]>();
    for (const group of groups) {
      const materialIndex = group.materialIndex ?? 0;
      const list = byMaterial.get(materialIndex) ?? [];
      for (let i = group.start; i < group.start + group.count; i += 1) {
        list.push(index ? index.getX(i) : i);
      }
      byMaterial.set(materialIndex, list);
    }
    for (const [materialIndex, indices] of byMaterial) {
      const sub = new THREE.BufferGeometry();
      const attributes = mesh.geometry.attributes as Record<string, THREE.BufferAttribute | THREE.InterleavedBufferAttribute>;
      for (const name of Object.keys(attributes)) sub.setAttribute(name, attributes[name]);
      const morph = mesh.geometry.morphAttributes as Record<string, (THREE.BufferAttribute | THREE.InterleavedBufferAttribute)[]>;
      const subMorph = sub.morphAttributes as Record<string, (THREE.BufferAttribute | THREE.InterleavedBufferAttribute)[]>;
      for (const name of Object.keys(morph)) subMorph[name] = morph[name];
      sub.setIndex(indices);
      const material = materials[materialIndex] as THREE.Material;
      const child = new THREE.Mesh(sub, material);
      child.name = `${mesh.name} ${material?.name ?? materialIndex}`.trim();
      child.position.copy(mesh.position);
      child.quaternion.copy(mesh.quaternion);
      child.scale.copy(mesh.scale);
      parent.add(child);
    }
    parent.remove(mesh);
  }
}

/**
 * Плотный bbox одного меша с учётом его индекса: для sub-мешей после splitByMaterial
 * атрибуты общие, а индекс — только «свои» треугольники. Без этого Box3.setFromObject
 * даёт bbox всей исходной геометрии, и все hotspot-я детали съезжают в одну точку.
 */
export function tightMeshBox(mesh: THREE.Mesh, target: THREE.Box3 = new THREE.Box3()): THREE.Box3 {
  target.makeEmpty();
  const pos = mesh.geometry.getAttribute('position');
  if (!pos) return target;
  const index = mesh.geometry.getIndex();
  const count = index ? index.count : pos.count;
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i += 1) {
    v.fromBufferAttribute(pos, index ? index.getX(i) : i);
    target.expandByPoint(v.applyMatrix4(mesh.matrixWorld));
  }
  return target;
}

/**
 * Некоторые модели (OBJ/FBX без текстур) имеют материалы с чёрным diffuse и без map —
 * на тёмном фоне они сливаются с фоном. Поднимаем такой цвет до тёмно-серого.
 */
export function liftBlackMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      const colored = material as THREE.MeshStandardMaterial;
      if (!colored.color || colored.map) continue;
      // порог в linear RGB: чёрный (0) поднимаем, заметный цвет (0x303030 и выше) — нет
      if (colored.color.r + colored.color.g + colored.color.b < 0.03) {
        colored.color.setHex(0x4a5058);
      }
    }
  });
}
