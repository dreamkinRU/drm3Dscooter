/**
 * Единый слой состояния и персистентности (issue #35).
 *
 * Каноничная схема: localStorage-ключ `drm3dscooter.state.v1` = `{ [modelKey]: ModelState }`.
 * Старые разрозненные ключи (`drm3dscooter.anchors`, `.mapping`, `.explodeParts`, `.clipParts`,
 * `.explode`, `.lighting`, `.notes`) только мигрируются: читаются один раз, если модели нет в v1,
 * записываются в v1 и далее игнорируются (но не удаляются). Для обратной совместимости
 * saveModelState дублирует запись в legacy-ключи в прежних форматах.
 */
import { DEFAULT_EXPLODE_SETTINGS, type ExplodeMode, type ExplodeSettings } from '../exploded-view';
import { DEFAULT_LIGHTING, type LightingSettings } from '../viewer';

export const STATE_STORAGE_KEY = 'drm3dscooter.state.v1';

/** Legacy-ключи прежней схемы (только для миграции и mirror-записи). */
export const LEGACY_KEYS = {
  anchors: 'drm3dscooter.anchors',
  mapping: 'drm3dscooter.mapping',
  explodeParts: 'drm3dscooter.explodeParts',
  clipParts: 'drm3dscooter.clipParts',
  explode: 'drm3dscooter.explode',
  lighting: 'drm3dscooter.lighting',
  notes: 'drm3dscooter.notes',
} as const;

export interface PartNote {
  text: string;
  url: string;
}

export interface ModelState {
  /** привязки hotspot-ов (partId -> позиция) */
  anchors: Record<string, [number, number, number]>;
  /** ручной маппинг (index меша -> partId) */
  mapping: Record<number, string>;
  explode: {
    /** глобальные настройки взрыв-схемы */
    global: ExplodeSettings;
    /** per-part оверрайды (partId -> { strength }) */
    parts: Record<string, { strength?: number }>;
  };
  clip: {
    /** глобальный срез */
    global: number;
    /** блокировка глобального слайдера */
    locked: boolean;
    /** per-part срезы (partId -> t 0..1) */
    parts: Record<string, number>;
  };
  lighting: LightingSettings;
  /** заметки пользователя (partId -> { text, url }) */
  notes: Record<string, PartNote>;
}

/** Patch для saveModelState: deep-merge; значение null в notes удаляет заметку. */
export interface ModelStatePatch {
  anchors?: Record<string, [number, number, number]>;
  mapping?: Record<number, string>;
  explode?: {
    global?: ExplodeSettings;
    parts?: Record<string, { strength?: number }>;
  };
  clip?: {
    global?: number;
    locked?: boolean;
    parts?: Record<string, number>;
  };
  lighting?: LightingSettings;
  notes?: Record<string, PartNote | null>;
}

/** Минимальный key-value адаптер (localStorage-совместимый); в node-тестах подменяется in-memory. */
export interface StateStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const memoryFallback: StateStorage = (() => {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
})();

function defaultStorage(): StateStorage {
  const ls = (globalThis as { localStorage?: StateStorage }).localStorage;
  return ls ?? memoryFallback;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function sanitizeExplodeGlobal(raw: unknown): ExplodeSettings {
  const p = isPlainObject(raw) ? raw : {};
  const mode: ExplodeMode =
    p.mode === 'radial' || p.mode === 'proportional' || p.mode === 'vertical'
      ? p.mode
      : DEFAULT_EXPLODE_SETTINGS.mode;
  return {
    mode,
    strength: Math.min(Math.max(finiteOr(p.strength, DEFAULT_EXPLODE_SETTINGS.strength), 0.25), 2),
    yawDeg: Math.min(Math.max(finiteOr(p.yawDeg, DEFAULT_EXPLODE_SETTINGS.yawDeg ?? 0), -180), 180),
    spinDeg: Math.min(Math.max(finiteOr(p.spinDeg, DEFAULT_EXPLODE_SETTINGS.spinDeg ?? 0), 0), 360),
    durationMs: Math.min(
      Math.max(finiteOr(p.durationMs, DEFAULT_EXPLODE_SETTINGS.durationMs ?? 600), 50),
      5000,
    ),
  };
}

function sanitizeLighting(raw: unknown): LightingSettings {
  const p = isPlainObject(raw) ? raw : {};
  const out = { ...DEFAULT_LIGHTING };
  for (const key of Object.keys(out) as (keyof LightingSettings)[]) {
    out[key] = finiteOr(p[key], out[key]);
  }
  return out;
}

function sanitizeAnchors(raw: unknown): Record<string, [number, number, number]> {
  const out: Record<string, [number, number, number]> = {};
  if (!isPlainObject(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (
      Array.isArray(value) &&
      value.length === 3 &&
      value.every((n) => typeof n === 'number' && Number.isFinite(n))
    ) {
      out[key] = [value[0], value[1], value[2]];
    }
  }
  return out;
}

function sanitizeMapping(raw: unknown): Record<number, string> {
  const out: Record<number, string> = {};
  if (!isPlainObject(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    const index = Number(key);
    if (Number.isFinite(index) && typeof value === 'string' && value) out[index] = value;
  }
  return out;
}

function sanitizeExplodeParts(raw: unknown): Record<string, { strength?: number }> {
  const out: Record<string, { strength?: number }> = {};
  if (!isPlainObject(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!isPlainObject(value)) continue;
    const strength = value.strength;
    out[key] = typeof strength === 'number' && Number.isFinite(strength) ? { strength } : {};
  }
  return out;
}

function sanitizeClipParts(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isPlainObject(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      out[key] = Math.min(Math.max(value, 0), 1);
    }
  }
  return out;
}

function sanitizeNotes(raw: unknown): Record<string, PartNote> {
  const out: Record<string, PartNote> = {};
  if (!isPlainObject(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (!isPlainObject(value)) continue;
    const text = typeof value.text === 'string' ? value.text : '';
    const url = typeof value.url === 'string' ? value.url : '';
    if (text || url) out[key] = { text, url };
  }
  return out;
}

/** Валидация/с sanitизация сырого объекта в ModelState (с дефолтами). */
export function sanitizeModelState(raw: unknown): ModelState {
  const p = isPlainObject(raw) ? raw : {};
  const explode = isPlainObject(p.explode) ? p.explode : {};
  const clip = isPlainObject(p.clip) ? p.clip : {};
  return {
    anchors: sanitizeAnchors(p.anchors),
    mapping: sanitizeMapping(p.mapping),
    explode: {
      global: sanitizeExplodeGlobal(explode.global),
      parts: sanitizeExplodeParts(explode.parts),
    },
    clip: {
      global: Math.min(Math.max(finiteOr(clip.global, 0), 0), 1),
      locked: clip.locked === true,
      parts: sanitizeClipParts(clip.parts),
    },
    lighting: sanitizeLighting(p.lighting),
    notes: sanitizeNotes(p.notes),
  };
}

export function emptyModelState(): ModelState {
  return sanitizeModelState(null);
}

function deepMerge<T>(base: T, patch: unknown): T {
  if (!isPlainObject(patch)) return patch as T;
  if (!isPlainObject(base)) return patch as T;
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) {
      delete out[key];
      continue;
    }
    out[key] = key in out ? deepMerge(out[key], value) : value;
  }
  return out as T;
}

function readJson(storage: StateStorage, key: string): unknown {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(storage: StateStorage, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // приватный режим и т.п. — просто не сохраняем
  }
}

function readStateMap(storage: StateStorage): Record<string, unknown> {
  const all = readJson(storage, STATE_STORAGE_KEY);
  return isPlainObject(all) ? all : {};
}

/** Миграция прежних разрозненных ключей в ModelState для данной модели (без удаления старых ключей). */
function migrateLegacyState(modelKey: string, storage: StateStorage): ModelState {
  const state = emptyModelState();
  const perModel = (key: string): Record<string, unknown> => {
    const map = readJson(storage, key);
    return isPlainObject(map) && isPlainObject(map[modelKey]) ? (map[modelKey] as Record<string, unknown>) : {};
  };
  state.anchors = sanitizeAnchors(perModel(LEGACY_KEYS.anchors));
  state.mapping = sanitizeMapping(perModel(LEGACY_KEYS.mapping));
  state.explode.parts = sanitizeExplodeParts(perModel(LEGACY_KEYS.explodeParts));
  state.clip.parts = sanitizeClipParts(perModel(LEGACY_KEYS.clipParts));
  // глобальные legacy-ключи (в прежней схеме они не per-model)
  state.explode.global = sanitizeExplodeGlobal(readJson(storage, LEGACY_KEYS.explode));
  state.lighting = sanitizeLighting(readJson(storage, LEGACY_KEYS.lighting));
  const notesMap = readJson(storage, LEGACY_KEYS.notes);
  if (isPlainObject(notesMap)) {
    const prefix = `${modelKey}::`;
    const own: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(notesMap)) {
      if (key.startsWith(prefix)) own[key.slice(prefix.length)] = value;
    }
    state.notes = sanitizeNotes(own);
  }
  return state;
}

/** Mirror-запись в legacy-ключи (прежние форматы) для обратной совместимости. */
function writeLegacyMirrors(modelKey: string, state: ModelState, storage: StateStorage): void {
  const mergePerModel = (key: string, value: unknown): void => {
    const map = readJson(storage, key);
    const all: Record<string, unknown> = isPlainObject(map) ? map : {};
    all[modelKey] = value;
    writeJson(storage, key, all);
  };
  mergePerModel(LEGACY_KEYS.anchors, state.anchors);
  mergePerModel(LEGACY_KEYS.mapping, state.mapping);
  mergePerModel(LEGACY_KEYS.explodeParts, state.explode.parts);
  mergePerModel(LEGACY_KEYS.clipParts, state.clip.parts);
  writeJson(storage, LEGACY_KEYS.explode, state.explode.global);
  writeJson(storage, LEGACY_KEYS.lighting, state.lighting);
  const notesMap = readJson(storage, LEGACY_KEYS.notes);
  const all: Record<string, unknown> = isPlainObject(notesMap) ? notesMap : {};
  const prefix = `${modelKey}::`;
  for (const key of Object.keys(all)) {
    if (key.startsWith(prefix)) delete all[key];
  }
  for (const [partId, note] of Object.entries(state.notes)) {
    all[`${prefix}${partId}`] = note;
  }
  writeJson(storage, LEGACY_KEYS.notes, all);
}

/**
 * Единый read-path: состояние модели из `drm3dscooter.state.v1`.
 * Если модели нет в v1 — миграция со старых ключей (читаем старые, пишем в новый, старые не удаляем).
 */
export function loadModelState(modelKey: string, storage: StateStorage = defaultStorage()): ModelState {
  const all = readStateMap(storage);
  if (isPlainObject(all[modelKey])) {
    return sanitizeModelState(all[modelKey]);
  }
  const migrated = migrateLegacyState(modelKey, storage);
  all[modelKey] = migrated;
  writeJson(storage, STATE_STORAGE_KEY, all);
  return migrated;
}

/**
 * Единый write-path: deep-merge patch в состояние модели, запись в `drm3dscooter.state.v1`
 * + mirror в legacy-ключи. Возвращает новое состояние.
 */
export function saveModelState(
  modelKey: string,
  patch: ModelStatePatch,
  storage: StateStorage = defaultStorage(),
): ModelState {
  const all = readStateMap(storage);
  const prev = isPlainObject(all[modelKey]) ? sanitizeModelState(all[modelKey]) : migrateLegacyState(modelKey, storage);
  const next = sanitizeModelState(deepMerge(prev, patch));
  all[modelKey] = next;
  writeJson(storage, STATE_STORAGE_KEY, all);
  writeLegacyMirrors(modelKey, next, storage);
  return next;
}
