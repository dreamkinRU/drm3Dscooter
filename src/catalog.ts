/**
 * Каталог «Мои модели»: IndexedDB-хранилище загруженных пользователем моделей.
 * Храним конвертированный .glb (если удалось) + превью; исходник — как фолбэк.
 */

import type { ModelState } from './state';

export interface CatalogEntry {
  id: string;
  /** отображаемое имя (исходный файл) */
  name: string;
  /** имя файла, под которым лежит blob (обычно .glb после конвертации) */
  storedName: string;
  /** true, если в blob лежит сконвертированный .glb, а не исходник */
  hasGlb: boolean;
  size: number;
  addedAt: number;
  /** dataURL превью 160px */
  thumb: string | null;
  /** сколько деталей распозналось при сохранении */
  partsCount: number;
  /** ручные привязки названий (partId -> anchor), сохранённые вместе с моделью */
  anchors: Record<string, [number, number, number]> | null;
  /** ручной маппинг мешей на детали (index -> partId) */
  mapping: Record<number, string> | null;
  /** взрыв по деталям (partId -> { strength }) */
  explodeParts: Record<string, { strength?: number }> | null;
  /** сечение по деталям (partId -> t 0..1) */
  clipParts: Record<string, number> | null;
  /** единое состояние модели (issue #35); у старых записей — null */
  state: ModelState | null;
}

export interface CatalogRecord extends CatalogEntry {
  blob: Blob;
}

const DB_NAME = 'drm3dscooter-catalog';
const DB_VERSION = 1;
const STORE = 'models';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB недоступен'));
  });
}

function tx(db: IDBDatabase, mode: IDBTransactionMode): IDBObjectStore {
  return db.transaction(STORE, mode).objectStore(STORE);
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Ошибка IndexedDB'));
  });
}

export async function saveModel(record: CatalogRecord): Promise<void> {
  const db = await openDB();
  try {
    await reqToPromise(tx(db, 'readwrite').put(record));
  } finally {
    db.close();
  }
}

/** Проекция IndexedDB-записи на публичную мета-informацию каталога (без blob). */
export function entryFromRecord(record: CatalogRecord): CatalogEntry {
  return {
    id: record.id,
    name: record.name,
    storedName: record.storedName,
    hasGlb: record.hasGlb,
    size: record.size,
    addedAt: record.addedAt,
    thumb: record.thumb ?? null,
    partsCount: record.partsCount ?? 0,
    anchors: record.anchors ?? null,
    mapping: record.mapping ?? null,
    explodeParts: record.explodeParts ?? null,
    clipParts: record.clipParts ?? null,
    state: record.state ?? null,
  };
}

export async function listModels(): Promise<CatalogEntry[]> {
  const db = await openDB();
  try {
    const all = (await reqToPromise(tx(db, 'readonly').getAll())) as CatalogRecord[];
    return all.map(entryFromRecord).sort((a, b) => b.addedAt - a.addedAt);
  } finally {
    db.close();
  }
}

export async function getModel(id: string): Promise<CatalogRecord | null> {
  const db = await openDB();
  try {
    return (await reqToPromise(tx(db, 'readonly').get(id))) ?? null;
  } finally {
    db.close();
  }
}

export async function clearCatalog(): Promise<void> {
  const db = await openDB();
  try {
    await reqToPromise(tx(db, 'readwrite').clear());
  } finally {
    db.close();
  }
}

export async function deleteModel(id: string): Promise<void> {
  const db = await openDB();
  try {
    await reqToPromise(tx(db, 'readwrite').delete(id));
  } finally {
    db.close();
  }
}

/** Уникальный id записи каталога. */
export function catalogId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `m-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** "1.2 МБ" / "578 КБ" / "320 Б" — для UI каталога. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 Б';
  if (bytes < 1024) return `${Math.round(bytes)} Б`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} КБ`;
  const mb = kb / 1024;
  return `${mb >= 100 ? Math.round(mb) : mb.toFixed(1)} МБ`;
}

/** Имя .glb для конвертации: убираем исходное расширение. */
export function glbNameFor(sourceName: string): string {
  const base = sourceName.replace(/\.[^.]+$/, '');
  return `${base || 'model'}.glb`;
}
