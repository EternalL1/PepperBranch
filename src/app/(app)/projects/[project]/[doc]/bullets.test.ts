import { describe, expect, it } from 'vitest';
import { plainBullet } from './bullets';

describe('plainBullet', () => {
  it('draws Word’s own bullets with ordinary signs', () => {
    expect(plainBullet('"\uf0b7\\9 "', 'Symbol')).toBe('"•\\9 "');
    expect(plainBullet('"\uf0a7\\9 "', '"Wingdings"')).toBe('"▪\\9 "');
    expect(plainBullet('"\uf0fc\\9 "', 'Wingdings')).toBe('"✓\\9 "');
  });
  it('makes one it doesn’t know a dot, and leaves the rest alone', () => {
    expect(plainBullet('"\uf099"', 'Wingdings 3')).toBe('"•"');
    expect(plainBullet('"o\\9 "', 'Courier New')).toBe('"o\\9 "');
    expect(plainBullet('counter(docx1-num-1-0, decimal) "."', '')).toBe('counter(docx1-num-1-0, decimal) "."');
  });
});
