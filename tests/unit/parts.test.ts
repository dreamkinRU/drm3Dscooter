import { describe, expect, it } from 'vitest';
import { demoCatalog, normalizeMeshName, resolvePart } from '../../src/parts';

describe('normalizeMeshName', () => {
  it('приводит к нижнему регистру', () => {
    expect(normalizeMeshName('Deck')).toBe('deck');
    expect(normalizeMeshName('Battery_Pack')).toBe('battery_pack');
  });

  it('чистит суффиксы копий Blender', () => {
    expect(normalizeMeshName('Deck.001')).toBe('deck');
    expect(normalizeMeshName('battery_pack.012')).toBe('battery_pack');
  });

  it('чистит хвостовые индексы', () => {
    expect(normalizeMeshName('front_wheel_1')).toBe('front_wheel');
    expect(normalizeMeshName('front-wheel-2')).toBe('front-wheel');
  });
});

describe('resolvePart', () => {
  it('находит деталь по имени меша', () => {
    const part = resolvePart(demoCatalog, 'Deck.001');
    expect(part?.id).toBe('deck');
    expect(part?.name).toBe('Дека');
  });

  it('возвращает null для неизвестной детали', () => {
    expect(resolvePart(demoCatalog, 'unknown_part')).toBeNull();
    expect(resolvePart(demoCatalog, '')).toBeNull();
  });
});

describe('demoCatalog', () => {
  it('ключ каталога совпадает с id детали', () => {
    for (const [key, part] of Object.entries(demoCatalog)) {
      expect(key, `ключ ${key} должен совпадать с id`).toBe(part.id);
    }
  });

  it('у каждой детали заполнены имя и описание', () => {
    for (const part of Object.values(demoCatalog)) {
      expect(part.name.length).toBeGreaterThan(0);
      expect(part.description.length).toBeGreaterThan(0);
    }
  });
});
