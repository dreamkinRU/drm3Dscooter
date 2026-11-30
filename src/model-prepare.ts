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
