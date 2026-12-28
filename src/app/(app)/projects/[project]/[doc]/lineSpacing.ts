/**
 * docx-preview's line height as Word and Google Docs mean it, or null to leave
 * it. Single spacing is the font's own line height (1.15 times its size in
 * Times New Roman or Arial), not its size; "at least" is a minimum, not extra.
 */
export function wordLineHeight(css: string): string | null {
  if (/^\d*\.?\d+$/.test(css)) return `calc(${css} * var(--word-line, 1.15))`;
  const least = /^calc\(100% \+ ([\d.]+)(pt|px)\)$/.exec(css);
  return least && `max(1em * var(--word-line, 1.15), ${least[1]}${least[2]})`;
}

/** Spaces the drawn lines as Word does. Needs `root` in the page, so its styles and fonts are there. */
export async function spaceLines(root: HTMLElement) {
  const fix = (style: CSSStyleDeclaration) => {
    const height = wordLineHeight(style.lineHeight);
    if (height) style.lineHeight = height;
  };
  for (const { sheet } of root.querySelectorAll('style')) for (const rule of sheet?.cssRules ?? []) if (rule instanceof CSSStyleRule) fix(rule.style);
  for (const el of root.querySelectorAll<HTMLElement>('[style*="line-height"]')) fix(el.style);

  // Each paragraph by the font its text starts in.
  const byFont = new Map<string, HTMLElement[]>();
  for (const p of root.querySelectorAll('p')) {
    const font = getComputedStyle(p.querySelector('span') ?? p).fontFamily;
    if (!byFont.has(font)) byFont.set(font, []);
    byFont.get(font)!.push(p);
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;font-size:100px;line-height:normal;white-space:nowrap';
  probe.textContent = 'x';
  // A file's own font has its own height, once it's here.
  await Promise.all([...byFont.keys()].map((font) => document.fonts.load(`16px ${font}`).catch(() => {})));
  document.body.append(probe);
  for (const [font, paragraphs] of byFont) {
    probe.style.fontFamily = font;
    const line = probe.getBoundingClientRect().height / 100;
    if (line > 0) for (const p of paragraphs) p.style.setProperty('--word-line', line.toFixed(3));
  }
  probe.remove();
}
