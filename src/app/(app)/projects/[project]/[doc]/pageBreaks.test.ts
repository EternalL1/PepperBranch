import { describe, expect, it } from 'vitest';
import { type Piece, pageBreaks } from './pageBreaks';

const stack = (...heights: number[]): Piece[] => {
  let y = 0;
  return heights.map((h) => ({ top: y, bottom: (y += h) }));
};

describe('pageBreaks', () => {
  it('leaves what fits on one page', () => {
    expect(pageBreaks([], 100)).toEqual([]);
    expect(pageBreaks(stack(50, 50), 100)).toEqual([]);
  });
  it('starts a page at the first piece that does not fit', () => {
    expect(pageBreaks(stack(40, 40, 40, 40, 40), 100)).toEqual([2, 4]);
  });
  it('gives a piece taller than a page its own', () => {
    expect(pageBreaks(stack(40, 300, 40), 100)).toEqual([1, 2]);
    expect(pageBreaks(stack(300, 300), 100)).toEqual([1]);
  });
  it('takes a heading along with the line it belongs to', () => {
    const p = stack(40, 40, 40);
    p[2].glued = true;
    expect(pageBreaks(p, 100)).toEqual([1]);
  });
  it('parts glued pieces rather than run over', () => {
    const p = stack(60, 60, 60).map((x) => ({ ...x, glued: true }));
    expect(pageBreaks(p, 100)).toEqual([1, 2]);
  });
  it('leaves room for footnotes on the page that refers to them', () => {
    const p = stack(40, 40, 40);
    p[1].notes = 30;
    expect(pageBreaks(p, 100)).toEqual([1, 2]);
    p[1].notes = 15;
    expect(pageBreaks(p, 100)).toEqual([2]);
    expect(pageBreaks(p, 100, 10)).toEqual([1, 2]);
  });
});
