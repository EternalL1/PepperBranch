import { describe, expect, it } from 'vitest';
import { wordLineHeight } from './lineSpacing';

describe('wordLineHeight', () => {
  it('counts lines in the font’s own line height', () => {
    expect(wordLineHeight('1.00')).toBe('calc(1.00 * var(--word-line, 1.15))');
    expect(wordLineHeight('1.5')).toBe('calc(1.5 * var(--word-line, 1.15))');
  });
  it('takes “at least” as a minimum', () => {
    expect(wordLineHeight('calc(100% + 14pt)')).toBe('max(1em * var(--word-line, 1.15), 14pt)');
  });
  it('leaves an exact height, or none', () => {
    expect(wordLineHeight('18pt')).toBeNull();
    expect(wordLineHeight('')).toBeNull();
    expect(wordLineHeight('normal')).toBeNull();
  });
});
