import { describe, expect, it } from 'vitest';
import { type Piece, fits, pageBreak } from './pageBreaks';

const stack = (...heights: number[]): Piece[] => {
  let y = 0;
  return heights.map((h) => ({ top: y, bottom: (y += h) }));
};

describe('fits', () => {
  it('takes what fills the page exactly, and no more', () => {
    expect(fits([], 100)).toBe(true);
    expect(fits(stack(50, 50), 100)).toBe(true);
    expect(fits(stack(50, 52), 100)).toBe(false);
  });
  it('lets a piece taller than a page have its own', () => {
    expect(fits(stack(300), 100)).toBe(true);
    expect(fits(stack(300, 10), 100)).toBe(false);
  });
  it('leaves room for footnotes, and the gap above them', () => {
    const p = stack(40, 40);
    p[1].notes = 15;
    expect(fits(p, 100)).toBe(true);
    expect(fits(p, 100, 10)).toBe(false);
  });
});

describe('pageBreak', () => {
  it('starts the page at the piece that does not fit', () => {
    expect(pageBreak(stack(40, 40, 40))).toBe(2);
  });
  it('takes a heading along with the line it belongs to', () => {
    const p = stack(40, 40, 40);
    p[2].glued = true;
    expect(pageBreak(p)).toBe(1);
  });
  it('parts glued pieces rather than run over', () => {
    expect(pageBreak(stack(60, 60).map((x) => ({ ...x, glued: true })))).toBe(1);
  });
});
