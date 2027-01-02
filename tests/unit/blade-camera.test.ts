import { expect, it } from 'vitest';
import { wideRank } from '../../src/blade/camera';

it('предпочитает сверхширокую заднюю камеру и пропускает фронтальную', () => {
  expect(wideRank('Back Ultra Wide Camera')).toBeGreaterThan(wideRank('Back Wide Camera'));
  expect(wideRank('Камера 0,5×')).toBeGreaterThan(wideRank('Камера 1×'));
  expect(wideRank('Задняя широкоугольная камера')).toBeGreaterThan(wideRank(''));
  expect(wideRank('Front Ultra Wide')).toBeLessThan(wideRank(''));
  expect(wideRank('Фронтальная 0.5x')).toBeLessThan(wideRank(''));
});
