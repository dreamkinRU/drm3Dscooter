/**
 * Плоскость сечения модели: нормаль (0,-1,0), constant c отсекает всё, что выше y > c.
 * t=0 — ничего не отрезано (c чуть выше верха модели), t=1 — отрезано всё (c чуть ниже низа).
 */
export function computeClipConstant(t: number, minY: number, maxY: number): number {
  const clamped = Math.min(Math.max(t, 0), 1);
  const eps = 1e-3;
  const top = maxY + eps;
  const bottom = minY - eps;
  if (top <= bottom) return top;
  return top + (bottom - top) * clamped;
}
