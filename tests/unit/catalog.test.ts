import { describe, expect, it } from 'vitest';
import { catalogId, formatBytes, glbNameFor } from '../../src/catalog';

describe('formatBytes', () => {
  it('форматирует размеры', () => {
    expect(formatBytes(0)).toBe('0 Б');
    expect(formatBytes(320)).toBe('320 Б');
    expect(formatBytes(2048)).toBe('2.0 КБ');
    expect(formatBytes(578 * 1024)).toBe('578 КБ');
    expect(formatBytes(3.4 * 1024 * 1024)).toBe('3.4 МБ');
    expect(formatBytes(-5)).toBe('0 Б');
    expect(formatBytes(Number.NaN)).toBe('0 Б');
  });
});

describe('glbNameFor', () => {
  it('меняет расширение на .glb', () => {
    expect(glbNameFor('model.zip')).toBe('model.glb');
    expect(glbNameFor('Scooter.FBX')).toBe('Scooter.glb');
    expect(glbNameFor('a.b.obj')).toBe('a.b.glb');
    expect(glbNameFor('noext')).toBe('noext.glb');
    expect(glbNameFor('.zip')).toBe('model.glb');
  });
});

describe('catalogId', () => {
  it('даёт уникальные id', () => {
    const ids = new Set(Array.from({ length: 100 }, () => catalogId()));
    expect(ids.size).toBe(100);
  });
});
