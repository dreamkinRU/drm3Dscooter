import { describe, expect, it } from 'vitest';
import { DEFAULT_EXPLODE_SETTINGS, type ExplodeSettings } from '../../src/exploded-view';
import { mergeExplodeSettings, normalizeExplodeSettings } from '../../src/viewer/explode';

describe('normalizeExplodeSettings', () => {
  it('невалидный mode сбрасывается в radial', () => {
    const out = normalizeExplodeSettings({ ...DEFAULT_EXPLODE_SETTINGS, mode: 'bogus' as never });
    expect(out.mode).toBe('radial');
  });

  it('strength NaN -> дефолт, yaw/spin/duration зажаты', () => {
    const out = normalizeExplodeSettings({
      mode: 'vertical',
      strength: NaN,
      yawDeg: 999,
      spinDeg: -50,
      durationMs: 1,
    });
    expect(out.strength).toBe(DEFAULT_EXPLODE_SETTINGS.strength);
    expect(out.yawDeg).toBe(180);
    expect(out.spinDeg).toBe(0);
    expect(out.durationMs).toBe(50);
  });

  it('валидные значения проходят без изменений', () => {
    const input: ExplodeSettings = {
      mode: 'proportional',
      strength: 2,
      yawDeg: -45,
      spinDeg: 90,
      durationMs: 1200,
    };
    expect(normalizeExplodeSettings({ ...input })).toEqual(input);
  });
});

describe('mergeExplodeSettings (per-part override)', () => {
  it('без override возвращает базовые настройки', () => {
    expect(mergeExplodeSettings(DEFAULT_EXPLODE_SETTINGS, undefined)).toBe(DEFAULT_EXPLODE_SETTINGS);
    expect(mergeExplodeSettings(DEFAULT_EXPLODE_SETTINGS, {})).toBe(DEFAULT_EXPLODE_SETTINGS);
    expect(mergeExplodeSettings(DEFAULT_EXPLODE_SETTINGS, { strength: NaN })).toBe(DEFAULT_EXPLODE_SETTINGS);
  });

  it('strength перемножается с базовым', () => {
    const merged = mergeExplodeSettings({ ...DEFAULT_EXPLODE_SETTINGS, strength: 2 }, { strength: 0.5 });
    expect(merged.strength).toBeCloseTo(1, 10);
    expect(merged.mode).toBe(DEFAULT_EXPLODE_SETTINGS.mode);
  });

  it('не мутирует базовый объект', () => {
    const base: ExplodeSettings = { ...DEFAULT_EXPLODE_SETTINGS, strength: 1 };
    mergeExplodeSettings(base, { strength: 3 });
    expect(base.strength).toBe(1);
  });
});

describe('mergeExplodeSettings: per-part режим/угол/поворот/длительность (#36)', () => {
  it('валидные mode/yaw/spin/duration заменяют базовые, результат нормализуется', () => {
    const merged = mergeExplodeSettings(DEFAULT_EXPLODE_SETTINGS, {
      mode: 'vertical',
      yawDeg: 999,
      spinDeg: -10,
      durationMs: 10,
    });
    expect(merged.mode).toBe('vertical');
    expect(merged.yawDeg).toBe(180);
    expect(merged.spinDeg).toBe(0);
    expect(merged.durationMs).toBe(50);
    expect(merged.strength).toBe(DEFAULT_EXPLODE_SETTINGS.strength);
  });

  it('невалидные поля override игнорируются, strength остаётся мультипликативным', () => {
    const merged = mergeExplodeSettings(
      { ...DEFAULT_EXPLODE_SETTINGS, strength: 2 },
      { strength: 0.5, mode: 'bogus' as never, yawDeg: NaN, spinDeg: Infinity, durationMs: NaN },
    );
    expect(merged.strength).toBeCloseTo(1, 10);
    expect(merged.mode).toBe(DEFAULT_EXPLODE_SETTINGS.mode);
    expect(merged.yawDeg).toBe(DEFAULT_EXPLODE_SETTINGS.yawDeg);
    expect(merged.spinDeg).toBe(DEFAULT_EXPLODE_SETTINGS.spinDeg);
    expect(merged.durationMs).toBe(DEFAULT_EXPLODE_SETTINGS.durationMs);
  });

  it('частичный override затрагивает только свои поля и не мутирует base', () => {
    const base: ExplodeSettings = {
      mode: 'proportional',
      strength: 1.5,
      yawDeg: 10,
      spinDeg: 20,
      durationMs: 800,
    };
    const merged = mergeExplodeSettings(base, { durationMs: 1500, strength: 2 });
    expect(merged.durationMs).toBe(1500);
    expect(merged.strength).toBeCloseTo(3, 10);
    expect(merged.mode).toBe('proportional');
    expect(merged.yawDeg).toBe(10);
    expect(merged.spinDeg).toBe(20);
    expect(base.durationMs).toBe(800);
    expect(base.strength).toBe(1.5);
  });
});
