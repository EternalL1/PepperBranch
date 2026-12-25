import { describe, expect, it } from 'vitest';
import { isAt, LEVELS, petals, STEPS } from './tutorial';

describe('the tutorial', () => {
  it('goes through the levels in order, without skipping one', () => {
    expect([...new Set(STEPS.map((s) => s.level))]).toEqual(LEVELS.map((_, i) => i));
    STEPS.forEach((s, i) => i && expect(s.level).toBeGreaterThanOrEqual(STEPS[i - 1].level));
  });

  it('can always be finished: every step has one way on, and it leads to the next step’s page', () => {
    STEPS.forEach((s, i) => {
      expect([s.to, s.shows, s.typing].filter(Boolean)).toHaveLength(1);
      const next = STEPS[i + 1];
      if (next) expect(next.at).toBe(s.to ?? s.at);
    });
  });

  it('earns a petal per finished level, and all five at the end', () => {
    expect(petals(0)).toBe(0);
    expect(petals(STEPS.length)).toBe(5);
  });

  it('tells pages apart', () => {
    expect(isAt('/a/b', '/a')).toBe(false);
    expect(isAt('/a/b', '/a/')).toBe(true);
  });
});
