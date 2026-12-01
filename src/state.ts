import { DEFAULT_EXPLODE_SETTINGS, type ExplodeMode, type ExplodeSettings } from './exploded-view';
import type { LightingSettings } from './viewer';

export const ANCHORS_STORAGE_KEY = 'drm3dscooter.anchors';
export const MAPPING_STORAGE_KEY = 'drm3dscooter.mapping';
export const EXPLODE_PARTS_STORAGE_KEY = 'drm3dscooter.explodeParts';
export const CLIP_PARTS_STORAGE_KEY = 'drm3dscooter.clipParts';
export const LIGHTING_STORAGE_KEY = 'drm3dscooter.lighting';
export const EXPLODE_STORAGE_KEY = 'drm3dscooter.explode';
export const NOTES_STORAGE_KEY = 'drm3dscooter.notes';

/** Ключ по умолчанию (дефолтная модель) для per-model настроек в localStorage. */
export const DEFAULT_MODEL_KEY = 'scooter.glb';

export interface PartNote {
  text: string;
  url: string;
}

export type AnchorMap = Record<string, [number, number, number]>;

/** Доступ к localStorage; null в приватном режиме/вне браузера (например, в unit-тестах без стаба). */
function getStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** localStorage-хранилище вида { [имя файла модели]: value } — для маппинга/взрыва/сечений по детали. */
export function loadModelMap<T>(key: string): Record<string, T> {
  try {
    return JSON.parse(getStorage()?.getItem(key) ?? '{}') as Record<string, T>;
  } catch {
    return {};
  }
}

export function saveModelMap<T>(key: string, modelKey: string, value: T): void {
  try {
    const storage = getStorage();
    if (!storage) return;
    const all = loadModelMap<T>(key);
    all[modelKey] = value;
    storage.setItem(key, JSON.stringify(all));
  } catch {
    // приватный режим и т.п. — просто не сохраняем
  }
}

export function loadAllAnchors(): Record<string, AnchorMap> {
  try {
    return JSON.parse(getStorage()?.getItem(ANCHORS_STORAGE_KEY) ?? '{}') as Record<string, AnchorMap>;
  } catch {
    return {};
  }
}

export function saveAnchorsForModel(modelKey: string, anchors: AnchorMap): void {
  try {
    const storage = getStorage();
    if (!storage) return;
    const all = loadAllAnchors();
    all[modelKey] = anchors;
    storage.setItem(ANCHORS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // приватный режим и т.п. — просто не сохраняем
  }
}

/** Заметки пользователя: ключ `${modelKey}::${partId}`. */
export function loadNotes(): Record<string, PartNote> {
  try {
    return JSON.parse(getStorage()?.getItem(NOTES_STORAGE_KEY) ?? '{}') as Record<string, PartNote>;
  } catch {
    return {};
  }
}

export function saveNote(modelKey: string, partId: string, note: PartNote): void {
  const all = loadNotes();
  const key = `${modelKey}::${partId}`;
  if (note.text || note.url) all[key] = note;
  else delete all[key];
  try {
    const storage = getStorage();
    if (!storage) return;
    storage.setItem(NOTES_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // приватный режим и т.п. — просто не сохраняем
  }
}

/** Настройки взрыва-схемы из localStorage с валидацией и clamp'ом значений. */
export function loadExplodeSettings(): ExplodeSettings {
  try {
    const raw = getStorage()?.getItem(EXPLODE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_EXPLODE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ExplodeSettings>;
    const mode: ExplodeMode =
      parsed.mode === 'radial' || parsed.mode === 'proportional' || parsed.mode === 'vertical'
        ? parsed.mode
        : DEFAULT_EXPLODE_SETTINGS.mode;
    const strength = Number.isFinite(parsed.strength)
      ? Math.min(Math.max(Number(parsed.strength), 0.25), 2)
      : DEFAULT_EXPLODE_SETTINGS.strength;
    const yawDeg = Number.isFinite(parsed.yawDeg)
      ? Math.min(Math.max(Number(parsed.yawDeg), -180), 180)
      : (DEFAULT_EXPLODE_SETTINGS.yawDeg ?? 0);
    const spinDeg = Number.isFinite(parsed.spinDeg)
      ? Math.min(Math.max(Number(parsed.spinDeg), 0), 360)
      : (DEFAULT_EXPLODE_SETTINGS.spinDeg ?? 0);
    const durationMs = Number.isFinite(parsed.durationMs)
      ? Math.min(Math.max(Number(parsed.durationMs), 50), 5000)
      : (DEFAULT_EXPLODE_SETTINGS.durationMs ?? 600);
    return { mode, strength, yawDeg, spinDeg, durationMs };
  } catch {
    return { ...DEFAULT_EXPLODE_SETTINGS };
  }
}

export function saveExplodeSettings(settings: ExplodeSettings): void {
  try {
    const storage = getStorage();
    if (!storage) return;
    storage.setItem(EXPLODE_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // приватный режим и т.п. — просто не сохраняем
  }
}

/** Настройки освещения из localStorage, недостающие поля добиваются дефолтами. */
export function loadLighting(defaults: LightingSettings): LightingSettings {
  try {
    const raw = getStorage()?.getItem(LIGHTING_STORAGE_KEY);
    if (!raw) return { ...defaults };
    return { ...defaults, ...(JSON.parse(raw) as Partial<LightingSettings>) };
  } catch {
    return { ...defaults };
  }
}

export function saveLighting(settings: LightingSettings): void {
  try {
    const storage = getStorage();
    if (!storage) return;
    storage.setItem(LIGHTING_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // приватный режим и т.п. — просто не сохраняем
  }
}
