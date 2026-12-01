import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ANCHORS_STORAGE_KEY,
  EXPLODE_STORAGE_KEY,
  LIGHTING_STORAGE_KEY,
  MAPPING_STORAGE_KEY,
  NOTES_STORAGE_KEY,
  loadAllAnchors,
  loadExplodeSettings,
  loadLighting,
  loadModelMap,
  loadNotes,
  saveAnchorsForModel,
  saveExplodeSettings,
  saveLighting,
  saveModelMap,
  saveNote,
} from '../../src/state';
import { DEFAULT_EXPLODE_SETTINGS } from '../../src/exploded-view';
import { DEFAULT_LIGHTING } from '../../src/viewer';

/** In-memory localStorage для unit-тестов (в node-окружении его нет). */
function makeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => void map.delete(key),
    setItem: (key: string, value: string) => void map.set(key, String(value)),
  } as Storage;
}

beforeEach(() => {
  vi.stubGlobal('localStorage', makeStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loadModelMap/saveModelMap', () => {
  it('пустое хранилище -> {}', () => {
    expect(loadModelMap(MAPPING_STORAGE_KEY)).toEqual({});
  });

  it('roundtrip: saveModelMap пишет под ключом модели, loadModelMap читает', () => {
    saveModelMap(MAPPING_STORAGE_KEY, 'a.glb', { 0: 'deck' });
    saveModelMap(MAPPING_STORAGE_KEY, 'b.glb', { 1: 'stem' });
    expect(loadModelMap<Record<number, string>>(MAPPING_STORAGE_KEY)).toEqual({
      'a.glb': { 0: 'deck' },
      'b.glb': { 1: 'stem' },
    });
    // per-model изоляция
    expect(loadModelMap<Record<number, string>>(MAPPING_STORAGE_KEY)['a.glb']).toEqual({ 0: 'deck' });
  });

  it('перезапись значения той же модели не трогает другие модели', () => {
    saveModelMap(MAPPING_STORAGE_KEY, 'a.glb', { 0: 'deck' });
    saveModelMap(MAPPING_STORAGE_KEY, 'b.glb', { 1: 'stem' });
    saveModelMap(MAPPING_STORAGE_KEY, 'a.glb', { 2: 'handlebar' });
    expect(loadModelMap<Record<number, string>>(MAPPING_STORAGE_KEY)['a.glb']).toEqual({ 2: 'handlebar' });
    expect(loadModelMap<Record<number, string>>(MAPPING_STORAGE_KEY)['b.glb']).toEqual({ 1: 'stem' });
  });

  it('битый JSON в хранилище -> {} (а не throw)', () => {
    localStorage.setItem(MAPPING_STORAGE_KEY, '{not json');
    expect(loadModelMap(MAPPING_STORAGE_KEY)).toEqual({});
  });

  it('недоступный localStorage (приватный режим) -> чтение {}, запись не падает', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    expect(loadModelMap(MAPPING_STORAGE_KEY)).toEqual({});
    expect(() => saveModelMap(MAPPING_STORAGE_KEY, 'a.glb', { 0: 'deck' })).not.toThrow();
  });
});

describe('anchors', () => {
  it('roundtrip per-model', () => {
    expect(loadAllAnchors()).toEqual({});
    saveAnchorsForModel('scooter.glb', { deck: [0.1, 0.2, 0.3] });
    saveAnchorsForModel('other.glb', { stem: [1, 2, 3] });
    expect(loadAllAnchors()).toEqual({
      'scooter.glb': { deck: [0.1, 0.2, 0.3] },
      'other.glb': { stem: [1, 2, 3] },
    });
    expect(JSON.parse(localStorage.getItem(ANCHORS_STORAGE_KEY) ?? '{}')).toHaveProperty('scooter.glb');
  });

  it('битый JSON -> {}', () => {
    localStorage.setItem(ANCHORS_STORAGE_KEY, '###');
    expect(loadAllAnchors()).toEqual({});
  });
});

describe('notes', () => {
  it('saveNote/loadNotes: ключ model::part, пустая заметка удаляет запись', () => {
    expect(loadNotes()).toEqual({});
    saveNote('scooter.glb', 'deck', { text: 'проверить болты', url: 'https://example.com' });
    expect(loadNotes()['scooter.glb::deck']).toEqual({ text: 'проверить болты', url: 'https://example.com' });
    expect(localStorage.getItem(NOTES_STORAGE_KEY)).toContain('scooter.glb::deck');
    saveNote('scooter.glb', 'deck', { text: '', url: '' });
    expect(loadNotes()['scooter.glb::deck']).toBeUndefined();
  });

  it('заметки разных моделей не пересекаются', () => {
    saveNote('a.glb', 'deck', { text: 'A', url: '' });
    saveNote('b.glb', 'deck', { text: 'B', url: '' });
    expect(loadNotes()['a.glb::deck'].text).toBe('A');
    expect(loadNotes()['b.glb::deck'].text).toBe('B');
  });

  it('битый JSON -> {}', () => {
    localStorage.setItem(NOTES_STORAGE_KEY, 'nope{');
    expect(loadNotes()).toEqual({});
  });
});

describe('loadExplodeSettings', () => {
  it('нет записи -> дефолты', () => {
    expect(loadExplodeSettings()).toEqual(DEFAULT_EXPLODE_SETTINGS);
  });

  it('валидная запись применяется', () => {
    localStorage.setItem(EXPLODE_STORAGE_KEY, JSON.stringify({ mode: 'vertical', strength: 1.5 }));
    expect(loadExplodeSettings()).toMatchObject({ mode: 'vertical', strength: 1.5 });
  });

  it('значения клампятся: strength [0.25, 2], yawDeg [-180, 180], spinDeg [0, 360], durationMs [50, 5000]', () => {
    localStorage.setItem(
      EXPLODE_STORAGE_KEY,
      JSON.stringify({ mode: 'radial', strength: 99, yawDeg: -720, spinDeg: 1000, durationMs: 1 }),
    );
    const s = loadExplodeSettings();
    expect(s.strength).toBe(2);
    expect(s.yawDeg).toBe(-180);
    expect(s.spinDeg).toBe(360);
    expect(s.durationMs).toBe(50);
  });

  it('невалидный mode -> дефолтный; не-числа -> дефолты', () => {
    localStorage.setItem(EXPLODE_STORAGE_KEY, JSON.stringify({ mode: 'spiral', strength: 'lots' }));
    const s = loadExplodeSettings();
    expect(s.mode).toBe(DEFAULT_EXPLODE_SETTINGS.mode);
    expect(s.strength).toBe(DEFAULT_EXPLODE_SETTINGS.strength);
  });

  it('битый JSON -> дефолты', () => {
    localStorage.setItem(EXPLODE_STORAGE_KEY, '{{{');
    expect(loadExplodeSettings()).toEqual(DEFAULT_EXPLODE_SETTINGS);
  });

  it('saveExplodeSettings -> loadExplodeSettings roundtrip', () => {
    saveExplodeSettings({ mode: 'proportional', strength: 0.5, yawDeg: 45, spinDeg: 90, durationMs: 300 });
    expect(loadExplodeSettings()).toEqual({ mode: 'proportional', strength: 0.5, yawDeg: 45, spinDeg: 90, durationMs: 300 });
  });
});

describe('lighting', () => {
  it('нет записи -> дефолты', () => {
    expect(loadLighting(DEFAULT_LIGHTING)).toEqual(DEFAULT_LIGHTING);
  });

  it('частичная запись мержится с дефолтами', () => {
    localStorage.setItem(LIGHTING_STORAGE_KEY, JSON.stringify({ key: 4 }));
    const s = loadLighting(DEFAULT_LIGHTING);
    expect(s.key).toBe(4);
    expect(s.exposure).toBe(DEFAULT_LIGHTING.exposure);
  });

  it('битый JSON -> дефолты', () => {
    localStorage.setItem(LIGHTING_STORAGE_KEY, 'oops');
    expect(loadLighting(DEFAULT_LIGHTING)).toEqual(DEFAULT_LIGHTING);
  });

  it('saveLighting -> loadLighting roundtrip', () => {
    const next = { ...DEFAULT_LIGHTING, key: 3.2 };
    saveLighting(next);
    expect(loadLighting(DEFAULT_LIGHTING)).toEqual(next);
  });
});
