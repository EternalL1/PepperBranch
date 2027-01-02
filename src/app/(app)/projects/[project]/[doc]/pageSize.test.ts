import { describe, expect, it } from 'vitest';
import { pageSize, pageScale } from './pageSize';

const sized = (style: Record<string, string>) => {
  const s = { width: '', minHeight: '', paddingTop: '', paddingRight: '', paddingBottom: '', paddingLeft: '', ...style };
  pageSize(s as unknown as CSSStyleDeclaration);
  return s;
};

describe('pageSize', () => {
  it('gives a page with no size or margins a normal one', () => {
    expect(sized({})).toEqual({ width: '612pt', minHeight: '792pt', paddingTop: '72pt', paddingRight: '72pt', paddingBottom: '72pt', paddingLeft: '72pt' });
  });
  it('leaves what the file says', () => {
    const a4 = { width: '595.30pt', minHeight: '841.90pt', paddingTop: '36.00pt', paddingRight: '0.00pt', paddingBottom: '36.00pt', paddingLeft: '54.00pt' };
    expect(sized(a4)).toEqual(a4);
  });
  it('adds only the margins to a page that has a size', () => {
    expect(sized({ width: '595.30pt', minHeight: '841.90pt' })).toMatchObject({ width: '595.30pt', minHeight: '841.90pt', paddingLeft: '72pt' });
  });
});

describe('pageScale', () => {
  it('shrinks portrait and landscape pages to the same width', () => {
    for (const width of [816, 1056]) expect(width * pageScale(width, 704)).toBeCloseTo(704);
  });
  it('leaves a page that fits', () => {
    expect(pageScale(816, 900)).toBe(1);
  });
});
