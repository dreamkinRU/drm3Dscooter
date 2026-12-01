import { describe, expect, it } from 'vitest';
import { demoCatalog } from '../../src/parts';
import {
  AUTO_ACCEPT_THRESHOLD,
  autoAcceptMapping,
  lookupNameStat,
  recordNameStat,
  suggestPart, suggestPartId, suggestMeshMapping } from '../../src/mapping-suggest';

describe('suggestPart: по имени', () => {
  it('точное имя из каталога -> высокая уверенность (exact)', () => {
    const s = suggestPart(demoCatalog, { name: 'Deck.001' });
    expect(s?.partId).toBe('deck');
    expect(s?.source).toBe('exact');
    expect(s?.confidence).toBeGreaterThanOrEqual(0.9);
  });

  it('fuzzy-имя -> partId со средней уверенностью', () => {
    const s = suggestPart(demoCatalog, { name: 'Front Wheel.002' });
    expect(s?.partId).toBe('front_wheel');
    expect(s?.source).toBe('fuzzy');
    expect(s?.confidence).toBeGreaterThanOrEqual(AUTO_ACCEPT_THRESHOLD);
  });

  it('имя родительского узла/материала тоже учитывается', () => {
    const s = suggestPart(demoCatalog, { name: 'mesh', extraNames: ['Battery Pack'] });
    expect(s?.partId).toBe('battery_pack');
  });

  it('неизвестное имя без позиции -> null', () => {
    expect(suggestPart(demoCatalog, { name: 'mesh' })).toBeNull();
    expect(suggestPart(demoCatalog, { name: '' })).toBeNull();
  });
});

describe('suggestPart: позиция и размер', () => {
  it('позиционный хинт -> уверенность >= порога accept-auto', () => {
    const s = suggestPart(demoCatalog, { name: 'mesh', positionHint: 'handlebar', sizeShare: 0.2 });
    expect(s?.partId).toBe('handlebar');
    expect(s?.source).toBe('position');
    expect(s?.confidence).toBeGreaterThanOrEqual(AUTO_ACCEPT_THRESHOLD);
  });

  it('маленькая деталь получает бонус к уверенности', () => {
    const small = suggestPart(demoCatalog, { name: 'mesh', positionHint: 'front_wheel', sizeShare: 0.1 });
    const big = suggestPart(demoCatalog, { name: 'mesh', positionHint: 'front_wheel', sizeShare: 0.5 });
    expect(small!.confidence).toBeGreaterThan(big!.confidence);
  });

  it('совпадение имени и позиции повышает уверенность, расхождение — снижает', () => {
    const agree = suggestPart(demoCatalog, { name: 'Deck', positionHint: 'deck' });
    const plain = suggestPart(demoCatalog, { name: 'Deck' });
    const disagree = suggestPart(demoCatalog, { name: 'Deck', positionHint: 'handlebar' });
    expect(agree!.confidence).toBeGreaterThan(plain!.confidence);
    expect(disagree!.confidence).toBeLessThan(plain!.confidence);
  });

  it('хинт на деталь вне каталога игнорируется', () => {
    expect(suggestPart(demoCatalog, { name: 'mesh', positionHint: 'unknown' })).toBeNull();
  });
});

describe('suggestPart: nameStats (обучение)', () => {
  it('обученное имя -> высокая уверенность, приоритетнее fuzzy', () => {
    const stats = { mesh: 'rear_wheel' };
    const s = suggestPart(demoCatalog, { name: 'mesh' }, stats);
    expect(s?.partId).toBe('rear_wheel');
    expect(s?.source).toBe('stats');
    expect(s!.confidence).toBeGreaterThanOrEqual(AUTO_ACCEPT_THRESHOLD);
  });

  it('nameStats по имени родителя', () => {
    const stats = { batterypack: 'battery_pack' };
    const s = suggestPart(demoCatalog, { name: 'mesh', extraNames: ['BatteryPack'] }, stats);
    expect(s?.partId).toBe('battery_pack');
  });

  it('запись nameStats на несуществующую деталь игнорируется', () => {
    expect(suggestPart(demoCatalog, { name: 'mesh' }, { mesh: 'nope' })).toBeNull();
  });
});

describe('lookupNameStat / recordNameStat', () => {
  it('находит по нормализованному имени', () => {
    expect(lookupNameStat({ frontwheel: 'front_wheel' }, ['Front Wheel.002'])).toBe('front_wheel');
    expect(lookupNameStat({}, ['Deck'])).toBeNull();
  });

  it('записывает новую пару и не трогает существующую идентичную', () => {
    const stats = recordNameStat({}, 'Mesh.001', 'deck');
    expect(stats).toEqual({ mesh: 'deck' });
    expect(recordNameStat(stats, 'mesh', 'deck')).toBe(stats);
    const updated = recordNameStat(stats, 'mesh', 'stem');
    expect(updated).toEqual({ mesh: 'stem' });
  });

  it('пустое имя не записывается', () => {
    expect(recordNameStat({}, '...', 'deck')).toEqual({});
  });
});

describe('autoAcceptMapping', () => {
  it('принимает только suggestions с confidence >= порога', () => {
    const mapping = autoAcceptMapping([
      { index: 0, suggestion: { partId: 'deck', confidence: 0.95, source: 'exact' } },
      { index: 1, suggestion: { partId: 'stem', confidence: 0.5, source: 'position' } },
      { index: 2, suggestion: null },
      { index: 3, suggestion: { partId: 'handlebar', confidence: AUTO_ACCEPT_THRESHOLD, source: 'position' } },
    ]);
    expect(mapping).toEqual({ 0: 'deck', 3: 'handlebar' });
  });

  it('пустой список -> пустой mapping', () => {
    expect(autoAcceptMapping([])).toEqual({});
  });
});

describe('suggestPartId', () => {
  it('точное имя из каталога: Deck -> deck, Stem -> stem', () => {
    expect(suggestPartId(demoCatalog, 'Deck')).toBe('deck');
    expect(suggestPartId(demoCatalog, 'Stem')).toBe('stem');
    expect(suggestPartId(demoCatalog, 'Battery_Pack.001')).toBe('battery_pack');
  });

  it('fuzzy: "Front Wheel" -> front_wheel, "front_tire_surface001_Plane002" -> front_wheel', () => {
    expect(suggestPartId(demoCatalog, 'Front Wheel')).toBe('front_wheel');
    expect(suggestPartId(demoCatalog, 'front_tire_surface001_Plane002')).toBe('front_wheel');
  });

  it('нераспознанное имя -> null', () => {
    expect(suggestPartId(demoCatalog, 'Cable001')).toBeNull();
    expect(suggestPartId(demoCatalog, '')).toBeNull();
    expect(suggestPartId(demoCatalog, 'unknown_part')).toBeNull();
  });
});

describe('suggestMeshMapping', () => {
  it('строит { index: partId } только для распознанных meshей', () => {
    const mapping = suggestMeshMapping(demoCatalog, [
      { index: 0, name: 'Deck' },
      { index: 1, name: 'Cable001' },
      { index: 2, name: 'Front Wheel' },
    ]);
    expect(mapping).toEqual({ 0: 'deck', 2: 'front_wheel' });
  });

  it('пустой список -> {}', () => {
    expect(suggestMeshMapping(demoCatalog, [])).toEqual({});
  });

  it('все нераспознаны -> {}', () => {
    expect(suggestMeshMapping(demoCatalog, [{ index: 5, name: 'mesh' }])).toEqual({});
  });
});
