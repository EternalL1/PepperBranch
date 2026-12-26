import { describe, expect, it } from 'vitest';
import { outside } from './outside';

describe('outside', () => {
  it('finds what would contact another site', () => {
    for (const v of ['url("http://evil.example/a.png")', 'red url(//evil.example/a)', 'URL( https://evil.example )', 'image-set("https://evil.example/a" 1x)', 'url("data:image/png;base64,AA==") , url(http://evil.example)', 'u\\72l(http://evil.example)']) expect(outside(v), v).toBe(true);
  });
  it('keeps what’s in the file, and ordinary values', () => {
    for (const v of ['url("data:font/ttf;base64,AAEA")', 'url(#shade)', '"•\\9 "', 'counter(docx1-num-1-0, decimal) ".\\9 "', 'rgb(1, 2, 3)', 'var(--docx-majorHAnsi-font)', '"Times New Roman"']) expect(outside(v), v).toBe(false);
  });
});
