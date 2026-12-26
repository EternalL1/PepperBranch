import { W, isEquation, readUnits, readUnitsAs, unzipDocx } from '@/lib/docx/read';

/** How a paragraph changed, on one side of a comparison, and where to find it. */
export type Mark = {
  /** Its place among the version's paragraphs (the version's content, in order). */
  index: number;
  /** `same` only anchors changes from the other side; it isn't marked. */
  kind: 'changed' | 'formatting' | 'notes' | 'picture' | 'moved' | 'added' | 'removed' | 'same';
  /** Its place in the list of changes, for the arrows; anchors for the other side are listed in `anchorFor`. */
  order?: number;
  /** Changes on the other side that have no paragraph here line up with this one. */
  anchorFor?: number[];
  /** For changed paragraphs: the words removed (before) or added (after), as character ranges of its text. */
  words?: [number, number][];
};

/**
 * Finds each of the file's paragraphs in its drawn pages and marks the
 * changed ones.
 *
 * vDocs' paragraphs are the file's top-level paragraphs and tables, in order;
 * docx-preview draws each as one element, in the same order, but may add or
 * skip one (bookmarks draw nothing, say). So they're paired by walking both in
 * order and matching their text and pictures, looking a little ahead on a
 * miss. A paragraph that can't be found just goes unmarked. `texts` are
 * the version's paragraphs, as an older one may have been read without its equations.
 */
export function markPages(root: HTMLElement, bytes: Uint8Array, marks: Mark[], side: 'before' | 'after', texts?: string[]) {
  if (!marks.length) return;
  const parts = unzipDocx(bytes);
  const { units } = texts ? readUnitsAs(parts, texts) : readUnits(parts);
  const drawn = [...root.querySelectorAll('section > article')].flatMap((a) => [...a.children]) as HTMLElement[];
  const drawnKeys = drawn.map(drawnKey);
  const byIndex = new Map(marks.map((m) => [m.index, m]));

  let at = 0;
  let index = -1;
  for (const u of units) {
    const tag = u.el.localName;
    if (u.block) index++;
    if (tag !== 'p' && tag !== 'tbl') continue;
    const key = fileKey(u.el);
    let found = -1;
    for (let j = at; j < Math.min(drawn.length, at + 12); j++) {
      if (drawnKeys[j] === key) {
        found = j;
        break;
      }
    }
    if (found < 0) continue;
    at = found + 1;
    const mark = u.block ? byIndex.get(index) : undefined;
    if (mark) apply(drawn[found], mark, u.block!.runs.map((r) => r.text).join(''), side);
  }
}

const norm = (s: string) => s.replace(/\s+/g, '');

/** A paragraph's or table's text (less its equations, which are drawn with signs of their own) and number of pictures and equations, from the file. */
function fileKey(el: import('@xmldom/xmldom').Element): string {
  const ts = el.getElementsByTagNameNS(W, 't');
  let text = '';
  for (let i = 0; i < ts.length; i++) text += ts[i].textContent ?? '';
  const pictures = el.getElementsByTagNameNS(W, 'drawing').length + el.getElementsByTagNameNS(W, 'pict').length;
  const all = el.getElementsByTagName('*');
  let equations = 0;
  for (let i = 0; i < all.length; i++) if (isEquation(all[i])) equations += all[i].localName === 'oMath' ? 1 : [...all[i].childNodes].filter((c) => c.nodeName.endsWith('oMath')).length;
  return `${el.localName === 'tbl' ? 't' : 'p'}|${norm(text)}|${pictures}|${equations}`;
}

/** A drawn paragraph's text without some of its parts. A <sup> is a footnote's number, which isn't in the file's text; words set as superscript are drawn another way. */
function drawnText(el: HTMLElement, without: string): string {
  if (!el.querySelector(without)) return el.textContent ?? '';
  const copy = el.cloneNode(true) as HTMLElement;
  for (const e of copy.querySelectorAll(without)) e.remove();
  return copy.textContent ?? '';
}

/** The same, from the drawn page. */
function drawnKey(el: HTMLElement): string {
  const tag = el.tagName === 'TABLE' ? 't' : 'p';
  const equations = el.querySelectorAll('math').length;
  const text = drawnText(el, 'math, sup');
  return `${tag}|${norm(text)}|${el.querySelectorAll('img, svg').length}|${equations}`;
}

function apply(el: HTMLElement, mark: Mark, text: string, side: 'before' | 'after') {
  if (mark.kind !== 'same') {
    el.classList.add('word-mark');
    el.dataset.kind = mark.kind;
    // A list item's bullet hangs out to the left of its text; the bar goes left of that.
    const hang = parseFloat(getComputedStyle(el).textIndent);
    if (hang < 0) el.style.setProperty('--word-hang', `${hang}px`);
  }
  if (mark.order !== undefined) el.dataset.order = String(mark.order);
  if (mark.anchorFor?.length) el.dataset.anchor = mark.anchorFor.join(' ');
  if (mark.words?.length && drawnText(el, 'sup') === text) wrap(el, mark.words, side === 'before' ? 'del' : 'ins');
}

/** Wraps character ranges of an element's text in <del> or <ins>, across however many text nodes they span. */
function wrap(el: HTMLElement, ranges: [number, number][], tag: 'del' | 'ins') {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if (!walker.currentNode.parentElement!.closest('sup')) nodes.push(walker.currentNode as Text);
  let offset = 0;
  const spans = nodes.map((n) => {
    const start = offset;
    offset += n.data.length;
    return { n, start, end: offset };
  });
  // Last to first, so splitting a node doesn't move the ranges still to do.
  for (const [from, to] of [...ranges].reverse()) {
    for (const s of [...spans].reverse()) {
      const a = Math.max(from, s.start);
      const b = Math.min(to, s.end);
      if (a >= b) continue;
      const range = document.createRange();
      range.setStart(s.n, a - s.start);
      range.setEnd(s.n, b - s.start);
      const box = document.createElement(tag);
      range.surroundContents(box);
    }
  }
}
