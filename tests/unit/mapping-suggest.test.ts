import { describe, expect, it } from 'vitest';
import { demoCatalog } from '../../src/parts';
import { suggestMeshMapping, suggestPartId } from '../../src/mapping-suggest';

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
