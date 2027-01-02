import { expect, test } from 'vitest';
import { soft } from './pageZoom';

test('a pinch is followed exactly between fitted and the furthest in', () => {
  for (const zoom of [1, 1.7, 4]) expect(soft(zoom)).toBe(zoom);
});

test('past either end it gives less the further it goes', () => {
  expect(soft(4.5)).toBeGreaterThan(4);
  expect(soft(6) - soft(5)).toBeLessThan(soft(5) - soft(4));
  expect(soft(100)).toBeLessThan(5.5);
  expect(soft(0.8)).toBeLessThan(1);
  expect(soft(0.01)).toBeGreaterThan(0.75);
});
