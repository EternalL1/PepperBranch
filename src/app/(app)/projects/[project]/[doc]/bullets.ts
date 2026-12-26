/**
 * Word writes bullets as places in its symbol fonts, where a plain dot is
 * U+F0B7. Without those fonts, as on phones, Macs and most browsers, each is
 * an empty box, so draw the usual signs that look the same.
 */
const SIGNS: Record<string, Record<number, string>> = {
  symbol: { 0xb7: '•', 0xa8: '♦', 0xae: '→', 0xde: '⇒', 0x2d: '−' },
  wingdings: {
    0x6c: '●', 0x6d: '❍', 0x6e: '■', 0x6f: '□', 0x71: '❑', 0x72: '❒', 0x73: '⬧', 0x74: '⧫', 0x75: '◆', 0x76: '❖', 0x77: '⬥',
    0x9f: '•', 0xa1: '○', 0xa7: '▪', 0xa8: '◻', 0xd8: '➢', 0xe0: '→', 0xe8: '➔', 0xf0: '⇨', 0xfb: '✗', 0xfc: '✓', 0xfd: '☒', 0xfe: '☑',
  },
};

/** The same bullet in ordinary characters; one it doesn't know becomes a dot. */
export function plainBullet(content: string, font: string): string {
  const signs = SIGNS[font.replace(/["']/g, '').trim().toLowerCase()] ?? {};
  return content.replace(/[\uf000-\uf0ff]/g, (c) => signs[c.charCodeAt(0) - 0xf000] ?? '•');
}

/** Redraws the bullet a list's rule gives its items, if it's one of those. */
export function showBullet({ style }: CSSStyleRule) {
  const content = style.getPropertyValue('content');
  const plain = plainBullet(content, style.fontFamily);
  if (plain === content) return;
  style.setProperty('content', plain);
  // Its own font would draw these signs as something else.
  style.removeProperty('font-family');
}
