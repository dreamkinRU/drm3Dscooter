/** Поддерживаемые форматы загружаемых моделей. */
export type ModelFormat = 'gltf' | 'fbx' | 'obj';

/**
 * Определяет формат модели по расширению файла:
 * .glb/.gltf -> 'gltf', .fbx -> 'fbx', .obj -> 'obj, иначе null.
 */
export function detectModelFormat(fileName: string): ModelFormat | null {
  const match = /\.([a-z0-9]+)$/i.exec(fileName.trim());
  switch (match?.[1]?.toLowerCase()) {
    case 'glb':
    case 'gltf':
      return 'gltf';
    case 'fbx':
      return 'fbx';
    case 'obj':
      return 'obj';
    default:
      return null;
  }
}
