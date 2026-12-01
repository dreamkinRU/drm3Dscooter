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
