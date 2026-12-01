/**
 * Единый слой состояния модели: версионированная схема `drm3dscooter.state.v1`
 * ({ [modelKey]: ModelState }) поверх localStorage. Все чтения/записи настроек
 * идут через loadModelState/saveModelState; старый набор per-model ключей
 * мигрирует один раз (читаем старые, пишем в новый, старые не удаляем) и
 * поддерживается зеркалом для обратной совместимости.
 */
import { DEFAULT_EXPLODE_SETTINGS, type ExplodeMode, type ExplodeSettings } from '../exploded-view';
import { DEFAULT_LIGHTING, type LightingSettings } from '../viewer';

export const STATE_STORAGE_KEY = 'drm3dscooter.state.v1';

/** Ключи прежней (per-field) схемы — только для миграции и зеркала. */
export const LEGACY_STORAGE_KEYS = {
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

/** Состояние одного файла модели (modelKey = имя файла). */
export interface ModelState {
  /** ручные привязки hotspot (partId -> anchor [x, y, z]) */
  anchors: Record<string, [number, number, number]>;
  /** ручной маппинг meshей (index -> partId) */
  mapping: Record<number, string>;
  explode: {
    /** общие настройки взрыв-схемы */
    global: ExplodeSettings;
    /** per-part оверрайды (partId -> частичные настройки) */
    parts: Record<string, Partial<ExplodeSettings>>;
  };
  clip: {
    /** общий срез (t 0..1) */
    global: number;
    /** замок общего слайдера среза */
    locked: boolean;
    /** per-part срез (partId -> t 0..1) */
    parts: Record<string, number>;
  };
  lighting: LightingSettings;
  /** заметки (partId -> { text, url }) */
  notes: Record<string, PartNote>;
}

/** Частичное обновление состояния для saveModelState (секции заменяются целиком, global/lighting мержатся по полям). */
export interface ModelStatePatch {
  anchors?: Record<string, [number, number, number]>;
  mapping?: Record<number, string>;
  explode?: {
    global?: Partial<ExplodeSettings>;
    parts?: Record<string, Partial<ExplodeSettings>>;
  };
  clip?: {
    global?: number;
    locked?: boolean;
    parts?: Record<string, number>;
  };
  lighting?: Partial<LightingSettings>;
  notes?: Record<string, PartNote>;
}

/** Минимальный key-value backend (localStorage-совместимый) — инжектируется в тестах. */
export interface StateStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const memoryFallback = new Map<string, string>();

function defaultStorage(): StateStorage {
  const ls = (globalThis as { localStorage?: StateStorage }).localStorage;
  if (ls) return ls;
  return {
    getItem: (key) => memoryFallback.get(key) ?? null,
    setItem: (key, value) => {
      memoryFallback.set(key, value);
    },
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Нормализация общих настроек взрыв-схемы (те же clamp'ы, что были при чтении из localStorage). */
export function sanitizeExplodeSettings(raw: Partial<ExplodeSettings> | null | undefined): ExplodeSettings {
  const mode: ExplodeMode =
    raw?.mode === 'radial' || raw?.mode === 'proportional' || raw?.mode === 'vertical'
      ? raw.mode
      : DEFAULT_EXPLODE_SETTINGS.mode;
  return {
    mode,
    strength: clamp(finiteOr(raw?.strength, DEFAULT_EXPLODE_SETTINGS.strength), 0.25, 2),
    yawDeg: clamp(finiteOr(raw?.yawDeg, DEFAULT_EXPLODE_SETTINGS.yawDeg ?? 0), -180, 180),
    spinDeg: clamp(finiteOr(raw?.spinDeg, DEFAULT_EXPLODE_SETTINGS.spinDeg ?? 0), 0, 360),
    durationMs: clamp(finiteOr(raw?.durationMs, DEFAULT_EXPLODE_SETTINGS.durationMs ?? 600), 50, 5000),
  };
}

function sanitizeLighting(raw: Partial<LightingSettings> | null | undefined): LightingSettings {
  return {
    key: finiteOr(raw?.key, DEFAULT_LIGHTING.key),
    fill: finiteOr(raw?.fill, DEFAULT_LIGHTING.fill),
    hemi: finiteOr(raw?.hemi, DEFAULT_LIGHTING.hemi),
    ambient: finiteOr(raw?.ambient, DEFAULT_LIGHTING.ambient),
    exposure: finiteOr(raw?.exposure, DEFAULT_LIGHTING.exposure),
  };
}

function sanitizeAnchors(raw: unknown): Record<string, [number, number, number]> {
  const out: Record<string, [number, number, number]> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [partId, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(v) || v.length !== 3) continue;
    if (v.some((n) => typeof n !== 'number' || !Number.isFinite(n))) continue;
    out[partId] = [v[0] as number, v[1] as number, v[2] as number];
  }
  return out;
}

function sanitizeMapping(raw: unknown): Record<number, string> {
  const out: Record<number, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const index = Number(k);
    if (Number.isInteger(index) && index >= 0 && typeof v === 'string' && v) out[index] = v;
  }
  return out;
}

function sanitizeExplodeParts(raw: unknown): Record<string, Partial<ExplodeSettings>> {
  const out: Record<string, Partial<ExplodeSettings>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [partId, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const patch: Partial<ExplodeSettings> = {};
    const rec = v as Record<string, unknown>;
    if (typeof rec.strength === 'number' && Number.isFinite(rec.strength)) patch.strength = rec.strength;
    if (typeof rec.yawDeg === 'number' && Number.isFinite(rec.yawDeg)) patch.yawDeg = rec.yawDeg;
    if (typeof rec.spinDeg === 'number' && Number.isFinite(rec.spinDeg)) patch.spinDeg = rec.spinDeg;
    if (typeof rec.durationMs === 'number' && Number.isFinite(rec.durationMs)) patch.durationMs = rec.durationMs;
    if (rec.mode === 'radial' || rec.mode === 'proportional' || rec.mode === 'vertical') patch.mode = rec.mode;
    out[partId] = patch;
  }
  return out;
}

function sanitizeClipParts(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [partId, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[partId] = clamp(v, 0, 1);
  }
  return out;
}

function sanitizeNotes(raw: unknown): Record<string, PartNote> {
  const out: Record<string, PartNote> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [partId, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const rec = v as Record<string, unknown>;
    const text = typeof rec.text === 'string' ? rec.text : '';
    const url = typeof rec.url === 'string' ? rec.url : '';
    if (text || url) out[partId] = { text, url };
  }
  return out;
}

/** Слабо типизированный вход для sanitize (битые/неполные данные из хранилища). */
export interface ModelStateLike {
  anchors?: unknown;
  mapping?: unknown;
  explode?: { global?: Partial<ExplodeSettings> | null; parts?: unknown } | null;
  clip?: { global?: unknown; locked?: unknown; parts?: unknown } | null;
  lighting?: Partial<LightingSettings> | null;
  notes?: unknown;
}

/** Заполнение дефолтов и нормализация (на случай битых/неполных данных). */
export function sanitizeModelState(raw: ModelStateLike | null | undefined): ModelState {
  const r = raw ?? {};
  return {
    anchors: sanitizeAnchors(r.anchors),
    mapping: sanitizeMapping(r.mapping),
    explode: {
      global: sanitizeExplodeSettings(r.explode?.global),
      parts: sanitizeExplodeParts(r.explode?.parts),
    },
    clip: {
      global: clamp(finiteOr(r.clip?.global, 0), 0, 1),
      locked: r.clip?.locked === true,
      parts: sanitizeClipParts(r.clip?.parts),
    },
    lighting: sanitizeLighting(r.lighting),
    notes: sanitizeNotes(r.notes),
  };
}

export function createDefaultModelState(): ModelState {
  return sanitizeModelState(null);
}

function readJson(storage: StateStorage, key: string): unknown {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function readAll(storage: StateStorage): Record<string, ModelStateLike> {
  const parsed = readJson(storage, STATE_STORAGE_KEY);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  return parsed as Record<string, ModelStateLike>;
}

function writeAll(storage: StateStorage, all: Record<string, ModelStateLike>): void {
  try {
    storage.setItem(STATE_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // приватный режим и т.п. — просто не сохраняем
  }
}

function readLegacyMap<T>(storage: StateStorage, key: string): Record<string, T> {
  const parsed = readJson(storage, key);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  return parsed as Record<string, T>;
}

/** Миграция прежних per-field ключей в ModelState (вызывается один раз для modelKey). */
function migrateLegacyState(modelKey: string, storage: StateStorage): ModelState {
  const legacyNotes = readLegacyMap<PartNote>(storage, LEGACY_STORAGE_KEYS.notes);
  const prefix = `${modelKey}::`;
  const notes: Record<string, PartNote> = {};
  for (const [key, note] of Object.entries(legacyNotes)) {
    if (key.startsWith(prefix)) notes[key.slice(prefix.length)] = note;
  }
  return sanitizeModelState({
    anchors: readLegacyMap<Record<string, [number, number, number]>>(storage, LEGACY_STORAGE_KEYS.anchors)[modelKey],
    mapping: readLegacyMap<Record<number, string>>(storage, LEGACY_STORAGE_KEYS.mapping)[modelKey],
    explode: {
      global: readJson(storage, LEGACY_STORAGE_KEYS.explode) as Partial<ExplodeSettings> | null,
      parts: readLegacyMap<Record<string, Partial<ExplodeSettings>>>(storage, LEGACY_STORAGE_KEYS.explodeParts)[modelKey],
    },
    clip: {
      global: 0,
      locked: false,
      parts: readLegacyMap<Record<string, number>>(storage, LEGACY_STORAGE_KEYS.clipParts)[modelKey],
    },
    lighting: readJson(storage, LEGACY_STORAGE_KEYS.lighting) as Partial<LightingSettings> | null,
    notes,
  });
}

/** Зеркало в прежние ключи (обратная совместимость; старые записи не удаляются). */
function writeLegacyMirror(modelKey: string, state: ModelState, storage: StateStorage): void {
  try {
    const anchors = readLegacyMap<Record<string, [number, number, number]>>(storage, LEGACY_STORAGE_KEYS.anchors);
    anchors[modelKey] = state.anchors;
    storage.setItem(LEGACY_STORAGE_KEYS.anchors, JSON.stringify(anchors));

    const mapping = readLegacyMap<Record<number, string>>(storage, LEGACY_STORAGE_KEYS.mapping);
    mapping[modelKey] = state.mapping;
    storage.setItem(LEGACY_STORAGE_KEYS.mapping, JSON.stringify(mapping));

    const explodeParts = readLegacyMap<Record<string, Partial<ExplodeSettings>>>(storage, LEGACY_STORAGE_KEYS.explodeParts);
    explodeParts[modelKey] = state.explode.parts;
    storage.setItem(LEGACY_STORAGE_KEYS.explodeParts, JSON.stringify(explodeParts));

    const clipParts = readLegacyMap<Record<string, number>>(storage, LEGACY_STORAGE_KEYS.clipParts);
    clipParts[modelKey] = state.clip.parts;
    storage.setItem(LEGACY_STORAGE_KEYS.clipParts, JSON.stringify(clipParts));

    const notes = readLegacyMap<PartNote>(storage, LEGACY_STORAGE_KEYS.notes);
    const prefix = `${modelKey}::`;
    for (const key of Object.keys(notes)) {
      if (key.startsWith(prefix)) delete notes[key];
    }
    for (const [partId, note] of Object.entries(state.notes)) notes[`${prefix}${partId}`] = note;
    storage.setItem(LEGACY_STORAGE_KEYS.notes, JSON.stringify(notes));

    storage.setItem(LEGACY_STORAGE_KEYS.explode, JSON.stringify(state.explode.global));
    storage.setItem(LEGACY_STORAGE_KEYS.lighting, JSON.stringify(state.lighting));
  } catch {
    // приватный режим и т.п. — зеркало не критично
  }
}

function mergePatch(prev: ModelState, patch: ModelStatePatch): ModelState {
  return sanitizeModelState({
    anchors: patch.anchors ?? prev.anchors,
    mapping: patch.mapping ?? prev.mapping,
    explode: {
      global: { ...prev.explode.global, ...patch.explode?.global },
      parts: patch.explode?.parts ?? prev.explode.parts,
    },
    clip: {
      global: patch.clip?.global ?? prev.clip.global,
      locked: patch.clip?.locked ?? prev.clip.locked,
      parts: patch.clip?.parts ?? prev.clip.parts,
    },
    lighting: { ...prev.lighting, ...patch.lighting },
    notes: patch.notes ?? prev.notes,
  });
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Единый read-path: состояние модели из `drm3dscooter.state.v1`; если записи нет —
 * одноразовая миграция со старых ключей (читаем старые, пишем в новый, старые не удаляем).
 */
export function loadModelState(modelKey: string, storage: StateStorage = defaultStorage()): ModelState {
  const all = readAll(storage);
  let entry = all[modelKey];
  if (!entry) {
    entry = migrateLegacyState(modelKey, storage);
    all[modelKey] = entry;
    writeAll(storage, all);
  }
  return deepClone(sanitizeModelState(entry));
}

/**
 * Единый write-path: merge patch в текущее состояние, запись в v1 + зеркало в legacy-ключи.
 * Возвращает новое полное состояние. Debounce не нужен (события редкие).
 */
export function saveModelState(
  modelKey: string,
  patch: ModelStatePatch,
  storage: StateStorage = defaultStorage(),
): ModelState {
  const all = readAll(storage);
  const prev = sanitizeModelState(all[modelKey] ?? migrateLegacyState(modelKey, storage));
  const next = mergePatch(prev, patch);
  all[modelKey] = next;
  writeAll(storage, all);
  writeLegacyMirror(modelKey, next, storage);
  return deepClone(next);
}

/** Список modelKey, для которых есть сохранённое состояние (для отладки/тестов). */
export function listModelStateKeys(storage: StateStorage = defaultStorage()): string[] {
  return Object.keys(readAll(storage));
}
