import { describe, expect, it } from 'vitest';
import { demoCatalog, normalizeForMatch, normalizeMeshName, resolvePart, resolvePartFromNames, resolvePartFuzzy } from '../../src/parts';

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

describe('normalizeForMatch', () => {
  it('убирает регистр, разделители, суффиксы .001 и конечные цифры', () => {
    expect(normalizeForMatch('Front Wheel.002')).toBe('frontwheel');
    expect(normalizeForMatch('Battery_Pack.001')).toBe('batterypack');
    expect(normalizeForMatch('Deck')).toBe('deck');
    expect(normalizeForMatch('Руль-2')).toBe('руль');
  });
});

describe('resolvePartFuzzy', () => {
  it('находит детали по ключевым словам в имени меша', () => {
    expect(resolvePart(demoCatalog, 'Front Wheel')?.id).toBe('front_wheel');
    expect(resolvePart(demoCatalog, 'Battery Pack.001')?.id).toBe('battery_pack');
    expect(resolvePart(demoCatalog, 'Rear Fender')?.id).toBe('rear_fender');
    expect(resolvePart(demoCatalog, 'Headlight_L')?.id).toBe('front_light');
    expect(resolvePart(demoCatalog, 'Руль')?.id).toBe('handlebar');
    expect(resolvePart(demoCatalog, 'Дека')?.id).toBe('deck');
  });

  it('длинные alias выигрывают: front wheel не путается с задним', () => {
    expect(resolvePart(demoCatalog, 'Rear Wheel')?.id).toBe('rear_wheel');
    expect(resolvePart(demoCatalog, 'Front_Wheel_2')?.id).toBe('front_wheel');
  });

  it('точное совпадение имеет приоритет, неизвестные имена -> null', () => {
    expect(resolvePart(demoCatalog, 'Deck.001')?.id).toBe('deck');
    expect(resolvePart(demoCatalog, 'unknown_part')).toBeNull();
    expect(resolvePart(demoCatalog, '')).toBeNull();
    expect(resolvePartFuzzy(demoCatalog, 'Cable')).toBeNull();
  });
});

describe('resolvePartFuzzy: реальные имена из сторонних моделей', () => {
  it('front_tire_surface001_Plane002 -> front_wheel', () => {
    expect(resolvePart(demoCatalog, 'front_tire_surface001_Plane002')?.id).toBe('front_wheel');
  });

  it('Wheel_F / Tyre_R -> переднее/заднее колесо', () => {
    expect(resolvePart(demoCatalog, 'Wheel_F')?.id).toBe('front_wheel');
    expect(resolvePart(demoCatalog, 'Tyre_R')?.id).toBe('rear_wheel');
    expect(resolvePart(demoCatalog, 'rear_tire.003')?.id).toBe('rear_wheel');
  });

  it('Blender-дефолты (Cube, Cylinder001, Circle) не мапятся никуда', () => {
    expect(resolvePart(demoCatalog, 'Cube')).toBeNull();
    expect(resolvePart(demoCatalog, 'Cylinder001')).toBeNull();
    expect(resolvePart(demoCatalog, 'Circle')).toBeNull();
  });

  it('grip/board/led -> руль/дека/фара', () => {
    expect(resolvePart(demoCatalog, 'Grip_L')?.id).toBe('handlebar');
    expect(resolvePart(demoCatalog, 'Board')?.id).toBe('deck');
    expect(resolvePart(demoCatalog, 'LED_strip')?.id).toBe('front_light');
  });
});

describe('resolvePartFromNames', () => {
  it('берёт первую подходящую деталь из списка имён (меш -> родители -> материал)', () => {
    expect(resolvePartFromNames(demoCatalog, ['mesh', 'Wheel_F', 'Rubber'])?.id).toBe('front_wheel');
    expect(resolvePartFromNames(demoCatalog, ['mesh', 'tire_material'])?.id ?? null).toBeNull();
    expect(resolvePartFromNames(demoCatalog, [])).toBeNull();
    expect(resolvePartFromNames(demoCatalog, ['mesh', 'Deck'])?.id).toBe('deck');
  });
});

describe('алиасы по именам материалов (реальный Scooter.glb)', () => {
  it('Charger -> battery_pack, Floor -> deck, Gauge/Throttle -> handlebar, Light -> front_light', () => {
    expect(resolvePart(demoCatalog, 'Charger')?.id).toBe('battery_pack');
    expect(resolvePart(demoCatalog, 'Floor')?.id).toBe('deck');
    expect(resolvePart(demoCatalog, 'Gauge')?.id).toBe('handlebar');
    expect(resolvePart(demoCatalog, 'Throttle')?.id).toBe('handlebar');
    expect(resolvePart(demoCatalog, 'Light')?.id).toBe('front_light');
  });
});

describe('resolvePartFuzzy: имена материалов из FBX/GLB архивов', () => {
  it('Red Light -> rear_fender (длинный alias выигрывает у light)', () => {
    expect(resolvePartFuzzy(demoCatalog, 'Red Light')?.id).toBe('rear_fender');
  });
  it('Light White -> front_light', () => {
    expect(resolvePartFuzzy(demoCatalog, 'Light White')?.id).toBe('front_light');
  });
  it('Blinker(s) -> front_light', () => {
    expect(resolvePartFuzzy(demoCatalog, 'Blinker')?.id).toBe('front_light');
    expect(resolvePartFuzzy(demoCatalog, 'Blinkers')?.id).toBe('front_light');
  });
  it('Rear light -> rear_fender', () => {
    expect(resolvePartFuzzy(demoCatalog, 'Rear light')?.id).toBe('rear_fender');
  });
  it('Guide/frame -> stem, Glass -> handlebar, Floor -> deck, Charger -> battery_pack', () => {
    expect(resolvePartFuzzy(demoCatalog, 'Guide')?.id).toBe('stem');
    expect(resolvePartFuzzy(demoCatalog, 'frame_9')?.id).toBe('stem');
    expect(resolvePartFuzzy(demoCatalog, 'Glass')?.id).toBe('handlebar');
    expect(resolvePartFuzzy(demoCatalog, 'Floor_6')?.id).toBe('deck');
    expect(resolvePartFuzzy(demoCatalog, 'Charger_10')?.id).toBe('battery_pack');
  });
});
