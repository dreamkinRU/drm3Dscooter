import {
  normalizeForMatch,
  normalizeMeshName,
  resolvePart,
  resolvePartFromNames,
  type PartsCatalog,
} from './parts';

/**
 * Глобальный словарь «нормализованное имя меша -> partId», который пополняется
 * при ручном маппинге (обучение). Хранится в localStorage под ключом
 * drm3dscooter.nameStats через state layer (см. main.ts).
 */
export type NameStats = Record<string, string>;

/** Входные признаки одного меша для авто-предложения (чистые данные, без THREE). */
export interface MeshSuggestInput {
  /** Имя самого меша. */
  name: string;
  /** Дополнительные имена: родительские узлы и материалы (как в detectPartId). */
  extraNames?: string[];
  /** Результат classifyPartByPosition для меша (null — позиционно не определить). */
  positionHint?: string | null;
  /** max-размер меша / max-размер модели (0..1). */
  sizeShare?: number;
}

export type SuggestionSource = 'exact' | 'stats' | 'fuzzy' | 'position';

export interface PartSuggestion {
  partId: string;
  /** Уверенность 0..1 (в UI показывается как «авто ~NN%»). */
  confidence: number;
  source: SuggestionSource;
}

/** Порог «Принять все авто-предложения». */
export const AUTO_ACCEPT_THRESHOLD = 0.6;

const CONF_EXACT = 0.95;
const CONF_STATS = 0.9;
const CONF_FUZZY = 0.85;
const CONF_POSITION = 0.65;
const CONF_POSITION_SMALL_BONUS = 0.05;
const CONF_POSITION_AGREE_BONUS = 0.05;
const CONF_POSITION_DISAGREE_FACTOR = 0.85;
const MAX_CONFIDENCE = 0.99;

/** Ищет partId в словаре nameStats по всем именам (mesh -> родители -> материалы). */
export function lookupNameStat(nameStats: NameStats, names: string[]): string | null {
  for (const name of names) {
    const key = normalizeForMatch(name);
    const partId = key ? nameStats[key] : undefined;
    if (partId) return partId;
  }
  return null;
}

/**
 * Чистая функция авто-предложения: (имя + позиция + относительный размер) -> partId + confidence.
 * Приоритет: точное имя из каталога > обученный nameStats > fuzzy-имя > позиция.
 * Позиция корректирует уверенность: совпадение с именем — бонус, расхождение — штраф.
 */
export function suggestPart(
  catalog: PartsCatalog,
  input: MeshSuggestInput,
  nameStats: NameStats = {},
): PartSuggestion | null {
  const names = [input.name, ...(input.extraNames ?? [])].filter((n) => n && n.trim());
  let best: PartSuggestion | null = null;
  const consider = (candidate: PartSuggestion): void => {
    if (!best || candidate.confidence > best.confidence) best = candidate;
  };

  for (const name of names) {
    const exact = catalog[normalizeMeshName(name)];
    if (exact) consider({ partId: exact.id, confidence: CONF_EXACT, source: 'exact' });
  }
  const statId = lookupNameStat(nameStats, names);
  if (statId && catalog[statId]) {
    consider({ partId: statId, confidence: CONF_STATS, source: 'stats' });
  }
  const fuzzy = resolvePartFromNames(catalog, names);
  if (fuzzy) consider({ partId: fuzzy.id, confidence: CONF_FUZZY, source: 'fuzzy' });

  if (!best && input.positionHint && catalog[input.positionHint]) {
    const small = (input.sizeShare ?? 0) <= 0.3 ? CONF_POSITION_SMALL_BONUS : 0;
    best = {
      partId: input.positionHint,
      confidence: Math.min(CONF_POSITION + small, MAX_CONFIDENCE),
      source: 'position',
    };
  }

  if (!best) return null;
  let confidence = best.confidence;
  if (input.positionHint) {
    if (input.positionHint === best.partId) {
      confidence = Math.min(confidence + CONF_POSITION_AGREE_BONUS, MAX_CONFIDENCE);
    } else if (best.source !== 'position') {
      confidence *= CONF_POSITION_DISAGREE_FACTOR;
    }
  }
  return { ...best, confidence };
}

/**
 * Массовое принятие авто-предложений: все suggestions с confidence >= threshold
 * превращаются в mapping { [meshIndex]: partId }.
 */
export function autoAcceptMapping(
  entries: { index: number; suggestion: PartSuggestion | null }[],
  threshold: number = AUTO_ACCEPT_THRESHOLD,
): Record<number, string> {
  const mapping: Record<number, string> = {};
  for (const entry of entries) {
    if (entry.suggestion && entry.suggestion.confidence >= threshold) {
      mapping[entry.index] = entry.suggestion.partId;
    }
  }
  return mapping;
}

/**
 * Обучение: запоминает пару (нормализованное имя меша -> partId).
 * Возвращает новый словарь; уже известные имена не перезаписываются уверенностью повторно —
 * но ручной выбор пользователя имеет приоритет и обновляет запись.
 */
export function recordNameStat(
  nameStats: NameStats,
  meshName: string,
  partId: string,
): NameStats {
  const key = normalizeForMatch(meshName);
  if (!key || !partId) return nameStats;
  if (nameStats[key] === partId) return nameStats;
  return { ...nameStats, [key]: partId };
}

// --- обратная совместимость (старый API) ---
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
