import { describe, expect, it } from 'vitest';
import {
  clampCompareSplit,
  computeSplitX,
  COMPARE_SPLIT_MAX,
  COMPARE_SPLIT_MIN,
} from '../../src/viewer/compare';

describe('clampCompareSplit', () => {
  it('зажимает в [0.2, 0.8]', () => {
    expect(clampCompareSplit(0.99)).toBe(COMPARE_SPLIT_MAX);
    expect(clampCompareSplit(0.1)).toBe(COMPARE_SPLIT_MIN);
    expect(clampCompareSplit(0.5)).toBe(0.5);
    expect(clampCompareSplit(0.8)).toBe(0.8);
    expect(clampCompareSplit(0.2)).toBe(0.2);
  });
});

describe('computeSplitX (scissor-граница кадра)', () => {
  it('round(w * split) внутри [1, w-1]', () => {
    expect(computeSplitX(1000, 0.5)).toBe(500);
    expect(computeSplitX(1000, 0)).toBe(1);
    expect(computeSplitX(1000, 1)).toBe(999);
    expect(computeSplitX(1, 0.5)).toBe(1);
  });
});
