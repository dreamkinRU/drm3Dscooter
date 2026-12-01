import { describe, expect, it } from 'vitest';
import { computeClipConstant } from '../../src/clipping';

describe('computeClipConstant', () => {
  it('t=0 — плоскость выше модели, ничего не режет', () => {
    expect(computeClipConstant(0, 0, 1.6)).toBeGreaterThan(1.6);
  });
  it('t=1 — плоскость ниже модели, режет всё', () => {
    expect(computeClipConstant(1, 0, 1.6)).toBeLessThan(0);
  });
  it('t=0.5 — середина по высоте', () => {
    expect(computeClipConstant(0.5, 0, 1.6)).toBeCloseTo(0.8, 3);
  });
  it('t клиппится в [0,1]', () => {
    expect(computeClipConstant(-1, 0, 1.6)).toBeGreaterThan(1.6);
    expect(computeClipConstant(2, 0, 1.6)).toBeLessThan(0);
  });
  it('вырожденный бокс не падает', () => {
    expect(Number.isFinite(computeClipConstant(0.5, 1, 1))).toBe(true);
  });
  it('инвертированный диапазон (maxY < minY) -> верхняя граница', () => {
    expect(computeClipConstant(0.5, 1.6, 0)).toBeCloseTo(1e-3, 6);
  });
});
