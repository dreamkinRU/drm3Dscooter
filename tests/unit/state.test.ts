import { describe, expect, it } from 'vitest';
import {
  LEGACY_STORAGE_KEYS,
  STATE_STORAGE_KEY,
  createDefaultModelState,
  listModelStateKeys,
  loadModelState,
  sanitizeExplodeSettings,
  saveModelState,
  type StateStorage,
} from '../../src/state';
import { catalogEntryFromRecord, type CatalogRecord } from '../../src/catalog';

function memStorage(seed: Record<string, string> = {}): StateStorage & { dump: () => Record<string, string> } {
  const map = new Map<string, string>(Object.entries(seed));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    dump: () => Object.fromEntries(map),
  };
}

describe('state store: round-trip', () => {
  it('сохраняет и читает обратно (save -> load)', () => {
    const storage = memStorage();
    saveModelState('a.glb', { anchors: { deck: [1, 2, 3] } }, storage);
    saveModelState('a.glb', { explode: { global: { strength: 1.5, mode: 'vertical' } } }, storage);
    saveModelState('a.glb', { explode: { parts: { deck: { strength: 2 } } } }, storage);
    saveModelState('a.glb', { clip: { global: 0.4, locked: true, parts: { deck: 0.6 } } }, storage);
    saveModelState('a.glb', { lighting: { key: 4 } }, storage);
    saveModelState('a.glb', { notes: { deck: { text: 'болты', url: 'https://example.com' } } }, storage);
    saveModelState('a.glb', { mapping: { 0: 'deck' } }, storage);

    const state = loadModelState('a.glb', storage);
    expect(state.anchors).toEqual({ deck: [1, 2, 3] });
    expect(state.explode.global).toMatchObject({ mode: 'vertical', strength: 1.5 });
    expect(state.explode.parts).toEqual({ deck: { strength: 2 } });
    expect(state.clip).toEqual({ global: 0.4, locked: true, parts: { deck: 0.6 } });
    expect(state.lighting.key).toBe(4);
    expect(state.notes).toEqual({ deck: { text: 'болты', url: 'https://example.com' } });
    expect(state.mapping).toEqual({ 0: 'deck' });
    expect(listModelStateKeys(storage)).toEqual(['a.glb']);
  });

  it('patch мержится, а не затирает другие секции; explode.global мержится по полям', () => {
    const storage = memStorage();
    saveModelState('m.glb', { explode: { global: { mode: 'vertical', strength: 1.5, yawDeg: 45 } } }, storage);
    saveModelState('m.glb', { explode: { global: { strength: 0.5 } } }, storage);
    const state = loadModelState('m.glb', storage);
    expect(state.explode.global).toMatchObject({ mode: 'vertical', strength: 0.5, yawDeg: 45 });
  });

  it('состояния разных моделей изолированы', () => {
    const storage = memStorage();
    saveModelState('a.glb', { notes: { deck: { text: 'A', url: '' } } }, storage);
    saveModelState('b.glb', { notes: { deck: { text: 'B', url: '' } } }, storage);
    expect(loadModelState('a.glb', storage).notes.deck?.text).toBe('A');
    expect(loadModelState('b.glb', storage).notes.deck?.text).toBe('B');
  });

  it('битый JSON в v1 -> дефолты, без throw', () => {
    const storage = memStorage({ [STATE_STORAGE_KEY]: '{broken' });
    expect(loadModelState('x.glb', storage)).toEqual(createDefaultModelState());
  });

  it('санитизация: strength/yaw/spin/duration клампятся, mode валидируется', () => {
    const storage = memStorage();
    saveModelState('m.glb', {
      explode: { global: { mode: 'bogus' as never, strength: 99, yawDeg: 720, spinDeg: -5, durationMs: 1 } },
      clip: { global: 5 },
    }, storage);
    const state = loadModelState('m.glb', storage);
    expect(state.explode.global).toEqual({ mode: 'radial', strength: 2, yawDeg: 180, spinDeg: 0, durationMs: 50 });
    expect(state.clip.global).toBe(1);
    expect(sanitizeExplodeSettings({ mode: 'proportional', strength: 1 })).toMatchObject({ mode: 'proportional' });
  });

  it('loadModelState возвращает копию (мутация результата не ломает хранилище)', () => {
    const storage = memStorage();
    saveModelState('m.glb', { notes: { deck: { text: 'x', url: '' } } }, storage);
    const a = loadModelState('m.glb', storage);
    a.notes.deck.text = 'mutated';
    expect(loadModelState('m.glb', storage).notes.deck?.text).toBe('x');
  });
});

describe('state store: миграция со старых ключей', () => {
  it('читает старые ключи, пишет в v1, старые не удаляет', () => {
    const storage = memStorage({
      [LEGACY_STORAGE_KEYS.anchors]: JSON.stringify({ 'scooter.glb': { deck: [0, 1, 0] } }),
      [LEGACY_STORAGE_KEYS.mapping]: JSON.stringify({ 'scooter.glb': { 2: 'deck' } }),
      [LEGACY_STORAGE_KEYS.explodeParts]: JSON.stringify({ 'scooter.glb': { deck: { strength: 1.8 } } }),
      [LEGACY_STORAGE_KEYS.clipParts]: JSON.stringify({ 'scooter.glb': { deck: 0.6 } }),
      [LEGACY_STORAGE_KEYS.explode]: JSON.stringify({ mode: 'vertical', strength: 1.5, yawDeg: 45, spinDeg: 60, durationMs: 1200 }),
      [LEGACY_STORAGE_KEYS.lighting]: JSON.stringify({ key: 4 }),
      [LEGACY_STORAGE_KEYS.notes]: JSON.stringify({
        'scooter.glb::deck': { text: 'заметка', url: 'https://example.com' },
        'other.glb::deck': { text: 'чужая', url: '' },
      }),
    });

    const state = loadModelState('scooter.glb', storage);
    expect(state.anchors).toEqual({ deck: [0, 1, 0] });
    expect(state.mapping).toEqual({ 2: 'deck' });
    expect(state.explode.parts).toEqual({ deck: { strength: 1.8 } });
    expect(state.explode.global).toMatchObject({ mode: 'vertical', strength: 1.5, yawDeg: 45, spinDeg: 60, durationMs: 1200 });
    expect(state.clip.parts).toEqual({ deck: 0.6 });
    expect(state.clip.global).toBe(0);
    expect(state.clip.locked).toBe(false);
    expect(state.lighting.key).toBe(4);
    expect(state.notes).toEqual({ deck: { text: 'заметка', url: 'https://example.com' } });

    // миграция записана в новый ключ
    const v1 = JSON.parse(storage.getItem(STATE_STORAGE_KEY) ?? '{}');
    expect(v1['scooter.glb'].explode.global.mode).toBe('vertical');
    // старые ключи на месте и не тронуты
    expect(JSON.parse(storage.getItem(LEGACY_STORAGE_KEYS.notes) ?? '{}')).toHaveProperty('other.glb::deck');

    // повторный load читает из v1 и игнорирует старые ключи
    storage.setItem(LEGACY_STORAGE_KEYS.explode, JSON.stringify({ mode: 'radial', strength: 1 }));
    expect(loadModelState('scooter.glb', storage).explode.global.mode).toBe('vertical');
  });

  it('зеркало: saveModelState пишет и в v1, и в legacy-ключи (обратная совместимость)', () => {
    const storage = memStorage();
    saveModelState('scooter.glb', {
      anchors: { deck: [1, 0, 0] },
      mapping: { 0: 'deck' },
      explode: { global: { mode: 'vertical', strength: 1.5 }, parts: { deck: { strength: 2 } } },
      clip: { parts: { deck: 0.6 } },
      notes: { deck: { text: 'n', url: 'u' } },
      lighting: { key: 4 },
    }, storage);
    const dump = storage.dump();
    expect(JSON.parse(dump[LEGACY_STORAGE_KEYS.anchors])['scooter.glb']).toEqual({ deck: [1, 0, 0] });
    expect(JSON.parse(dump[LEGACY_STORAGE_KEYS.mapping])['scooter.glb']).toEqual({ 0: 'deck' });
    expect(JSON.parse(dump[LEGACY_STORAGE_KEYS.explodeParts])['scooter.glb']).toEqual({ deck: { strength: 2 } });
    expect(JSON.parse(dump[LEGACY_STORAGE_KEYS.clipParts])['scooter.glb']).toEqual({ deck: 0.6 });
    expect(JSON.parse(dump[LEGACY_STORAGE_KEYS.explode])).toMatchObject({ mode: 'vertical', strength: 1.5 });
    expect(JSON.parse(dump[LEGACY_STORAGE_KEYS.lighting])).toMatchObject({ key: 4 });
    expect(JSON.parse(dump[LEGACY_STORAGE_KEYS.notes])['scooter.glb::deck']).toEqual({ text: 'n', url: 'u' });
  });
});

describe('catalog: поле state', () => {
  const baseRecord = {
    id: 'm1',
    name: 'model.glb',
    storedName: 'model.glb',
    hasGlb: true,
    size: 100,
    addedAt: 1,
    thumb: null,
    partsCount: 3,
    blob: new Blob(),
  } as CatalogRecord;

  it('новая запись с state -> entry.state сохраняется', () => {
    const state = createDefaultModelState();
    state.explode.global.strength = 1.5;
    const entry = catalogEntryFromRecord({ ...baseRecord, state });
    expect(entry.state?.explode.global.strength).toBe(1.5);
  });

  it('старая запись без state -> null', () => {
    const legacy = { ...baseRecord } as Partial<CatalogRecord> & Record<string, unknown>;
    delete legacy.state;
    legacy.anchors = { deck: [0, 0, 0] };
    const entry = catalogEntryFromRecord(legacy as CatalogRecord);
    expect(entry.state).toBeNull();
  });
});
