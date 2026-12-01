import { describe, expect, it } from 'vitest';
import {
  LEGACY_KEYS,
  STATE_STORAGE_KEY,
  emptyModelState,
  loadModelState,
  sanitizeModelState,
  saveModelState,
  type StateStorage,
} from '../../src/state';
import { entryFromRecord, type CatalogRecord } from '../../src/catalog';
import { DEFAULT_EXPLODE_SETTINGS } from '../../src/exploded-view';
import { DEFAULT_LIGHTING } from '../../src/viewer';

function memStorage(seed: Record<string, string> = {}): StateStorage & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(seed));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

function readJson(storage: StateStorage, key: string): Record<string, never> {
  return JSON.parse(storage.getItem(key) ?? 'null');
}

describe('loadModelState: миграция старых ключей -> v1', () => {
  it('читает legacy-ключи, пишет drm3dscooter.state.v1 и не удаляет старые', () => {
    const storage = memStorage({
      [LEGACY_KEYS.anchors]: JSON.stringify({ 'scooter.glb': { deck: [1, 2, 3] } }),
      [LEGACY_KEYS.mapping]: JSON.stringify({ 'scooter.glb': { 0: 'deck' } }),
      [LEGACY_KEYS.explodeParts]: JSON.stringify({ 'scooter.glb': { deck: { strength: 1.5 } } }),
      [LEGACY_KEYS.clipParts]: JSON.stringify({ 'scooter.glb': { deck: 0.6 } }),
      [LEGACY_KEYS.explode]: JSON.stringify({ mode: 'vertical', strength: 1.5, yawDeg: 45, spinDeg: 60, durationMs: 1200 }),
      [LEGACY_KEYS.lighting]: JSON.stringify({ key: 4 }),
      [LEGACY_KEYS.notes]: JSON.stringify({
        'scooter.glb::deck': { text: 'проверить болты', url: 'https://example.com' },
        'other.glb::deck': { text: 'чужая модель', url: '' },
      }),
    });
    const state = loadModelState('scooter.glb', storage);
    expect(state.anchors).toEqual({ deck: [1, 2, 3] });
    expect(state.mapping).toEqual({ 0: 'deck' });
    expect(state.explode.parts).toEqual({ deck: { strength: 1.5 } });
    expect(state.clip.parts).toEqual({ deck: 0.6 });
    expect(state.explode.global).toMatchObject({ mode: 'vertical', strength: 1.5, yawDeg: 45 });
    expect(state.lighting.key).toBe(4);
    expect(state.lighting.exposure).toBe(DEFAULT_LIGHTING.exposure);
    expect(state.notes).toEqual({ deck: { text: 'проверить болты', url: 'https://example.com' } });

    // v1 записан, старые ключи на месте
    const v1 = readJson(storage, STATE_STORAGE_KEY);
    expect(v1['scooter.glb']).toMatchObject({ anchors: { deck: [1, 2, 3] } });
    expect(storage.getItem(LEGACY_KEYS.anchors)).toContain('scooter.glb');
    expect(storage.getItem(LEGACY_KEYS.explode)).toContain('vertical');

    // повторный load читает из v1 (а не из legacy)
    storage.setItem(LEGACY_KEYS.anchors, JSON.stringify({ 'scooter.glb': { deck: [9, 9, 9] } }));
    expect(loadModelState('scooter.glb', storage).anchors).toEqual({ deck: [1, 2, 3] });
  });

  it('дефолты для пустого хранилища', () => {
    const storage = memStorage();
    const state = loadModelState('scooter.glb', storage);
    expect(state).toEqual(emptyModelState());
    expect(state.explode.global).toEqual(DEFAULT_EXPLODE_SETTINGS);
    expect(state.lighting).toEqual(DEFAULT_LIGHTING);
    expect(readJson(storage, STATE_STORAGE_KEY)['scooter.glb']).toBeTruthy();
  });
});

describe('saveModelState / loadModelState: round-trip', () => {
  it('сохраняет и читает все секции, deep-merge patch', () => {
    const storage = memStorage();
    saveModelState('a.glb', { anchors: { deck: [1, 0, 0] } }, storage);
    saveModelState('a.glb', { mapping: { 2: 'stem' } }, storage);
    saveModelState('a.glb', { explode: { global: { ...DEFAULT_EXPLODE_SETTINGS, mode: 'vertical', strength: 2 } } }, storage);
    saveModelState('a.glb', { explode: { parts: { deck: { strength: 2 } } } }, storage);
    saveModelState('a.glb', { clip: { global: 0.5, locked: true, parts: { deck: 0.6 } } }, storage);
    saveModelState('a.glb', { lighting: { ...DEFAULT_LIGHTING, key: 4 } }, storage);
    saveModelState('a.glb', { notes: { deck: { text: 'заметка', url: '' } } }, storage);

    const state = loadModelState('a.glb', storage);
    expect(state.anchors).toEqual({ deck: [1, 0, 0] });
    expect(state.mapping).toEqual({ 2: 'stem' });
    expect(state.explode.global).toMatchObject({ mode: 'vertical', strength: 2 });
    expect(state.explode.parts).toEqual({ deck: { strength: 2 } });
    expect(state.clip).toEqual({ global: 0.5, locked: true, parts: { deck: 0.6 } });
    expect(state.lighting.key).toBe(4);
    expect(state.notes).toEqual({ deck: { text: 'заметка', url: '' } });

    // другая модель не затронута
    expect(loadModelState('b.glb', storage).anchors).toEqual({});
  });

  it('notes: null в patch удаляет заметку', () => {
    const storage = memStorage();
    saveModelState('a.glb', { notes: { deck: { text: 'x', url: '' }, stem: { text: 'y', url: '' } } }, storage);
    saveModelState('a.glb', { notes: { deck: null } }, storage);
    const state = loadModelState('a.glb', storage);
    expect(state.notes).toEqual({ stem: { text: 'y', url: '' } });
  });

  it('mirror-запись в legacy-ключи сохраняет прежние форматы', () => {
    const storage = memStorage();
    saveModelState('scooter.glb', {
      anchors: { deck: [1, 2, 3] },
      mapping: { 0: 'deck' },
      explode: { global: { ...DEFAULT_EXPLODE_SETTINGS, mode: 'vertical', strength: 1.5 }, parts: { deck: { strength: 2 } } },
      clip: { global: 0.5, locked: true, parts: { deck: 0.6 } },
      lighting: { ...DEFAULT_LIGHTING, key: 4 },
      notes: { deck: { text: 'болты', url: 'https://example.com' } },
    }, storage);

    expect(readJson(storage, LEGACY_KEYS.anchors)['scooter.glb']).toEqual({ deck: [1, 2, 3] });
    expect(readJson(storage, LEGACY_KEYS.mapping)['scooter.glb']).toEqual({ 0: 'deck' });
    expect(readJson(storage, LEGACY_KEYS.explodeParts)['scooter.glb']).toEqual({ deck: { strength: 2 } });
    expect(readJson(storage, LEGACY_KEYS.clipParts)['scooter.glb']).toEqual({ deck: 0.6 });
    expect(readJson(storage, LEGACY_KEYS.explode)).toMatchObject({ mode: 'vertical', strength: 1.5 });
    expect(readJson(storage, LEGACY_KEYS.lighting)).toMatchObject({ key: 4 });
    expect(readJson(storage, LEGACY_KEYS.notes)['scooter.glb::deck']).toEqual({ text: 'болты', url: 'https://example.com' });
  });
});

describe('sanitizeModelState', () => {
  it('отбрасывает битые значения и клампит числа', () => {
    const state = sanitizeModelState({
      anchors: { good: [1, 2, 3], bad: [1, 'x', 3], arr: [1, 2] },
      mapping: { 0: 'deck', x: 'stem', 1: 5 },
      explode: {
        global: { mode: 'nope', strength: 99, yawDeg: -999, spinDeg: -5, durationMs: 1 },
        parts: { deck: { strength: 1.5 }, bad: 'x' },
      },
      clip: { global: 7, locked: 'yes', parts: { deck: 0.6, bad: 'x' } },
      lighting: { key: 'bright', fill: 0.5 },
      notes: { deck: { text: 'ok' }, bad: 42, empty: { text: '', url: '' } },
    });
    expect(state.anchors).toEqual({ good: [1, 2, 3] });
    expect(state.mapping).toEqual({ 0: 'deck' });
    expect(state.explode.global).toMatchObject({ mode: 'radial', strength: 2, yawDeg: -180, spinDeg: 0, durationMs: 50 });
    expect(state.explode.parts).toEqual({ deck: { strength: 1.5 } });
    expect(state.clip).toEqual({ global: 1, locked: false, parts: { deck: 0.6 } });
    expect(state.lighting).toEqual({ ...DEFAULT_LIGHTING, fill: 0.5 });
    expect(state.notes).toEqual({ deck: { text: 'ok', url: '' } });
  });
});

describe('catalog: поле state в записи', () => {
  const baseRecord = {
    id: 'm1',
    name: 'my.glb',
    storedName: 'my.glb',
    hasGlb: true,
    size: 100,
    addedAt: 1,
    thumb: null,
    partsCount: 3,
    anchors: null,
    mapping: null,
    explodeParts: null,
    clipParts: null,
    blob: new Blob(),
  } as CatalogRecord;

  it('новая запись несет state', () => {
    const state = emptyModelState();
    const entry = entryFromRecord({ ...baseRecord, state });
    expect(entry.state).toEqual(state);
  });

  it('старая запись без state получает null', () => {
    const entry = entryFromRecord(baseRecord);
    expect(entry.state).toBeNull();
    expect(entry.partsCount).toBe(3);
  });
});
