import { resolvePart, type PartsCatalog } from './parts';

/** Mesh из модели: index (позиция в списке meshей) + имя. */
export interface MeshRef {
  index: number;
  name: string;
}

/** Предлагает partId каталога для имени mesh (null, если имя не распознано). */
export function suggestPartId(catalog: PartsCatalog, meshName: string): string | null {
  return resolvePart(catalog, meshName)?.id ?? null;
}

/**
 * Авто-предложение маппинга для списка meshей: { [index]: partId } только для распознанных имён.
 * Используется в панели ручного сопоставления, чтобы подставить наиболее вероятную деталь.
 */
export function suggestMeshMapping(catalog: PartsCatalog, meshes: MeshRef[]): Record<number, string> {
  const mapping: Record<number, string> = {};
  for (const mesh of meshes) {
    const partId = suggestPartId(catalog, mesh.name);
    if (partId) mapping[mesh.index] = partId;
  }
  return mapping;
}
