import { type Piece, pageBreaks } from './pageBreaks';

/** Where a piece starts: a block (paragraph or table) of an article, and how far into it. */
type Spot = { block: HTMLElement; /** A paragraph's line, by its place on the page. */ line?: number; row?: HTMLTableRowElement };

/**
 * docx-preview only starts a page where the file says to, so text that runs on
 * makes one long page. Split those where they fill up, as Word does: between
 * paragraphs, lines or table rows, each page with its header, footer and
 * footnotes. Done after the changes are marked, as that needs whole paragraphs.
 *
 * Where a page ends is measured, so it can be a line or two off Word's.
 */
export async function splitPages(root: HTMLElement) {
  const wrapper = root.querySelector<HTMLElement>(':scope > [class$="-wrapper"]');
  if (!wrapper) return;
  // `root` is hidden until it's ready, and hidden things have no size. Its styles stay: moving them would undo tidyStyles.
  const bench = document.createElement('div');
  bench.className = root.className;
  bench.style.cssText = 'position:fixed;left:0;top:0;width:2000px;visibility:hidden;pointer-events:none;z-index:-1';
  bench.setAttribute('aria-hidden', 'true');
  document.body.append(bench);
  bench.append(wrapper);
  try {
    // The file's own fonts and pictures change where lines end.
    void bench.offsetHeight;
    await Promise.all([document.fonts.ready, ...[...wrapper.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))]);
    for (const page of [...wrapper.children]) if (page instanceof HTMLElement && page.tagName === 'SECTION') splitPage(page);
  } finally {
    root.append(wrapper);
    bench.remove();
  }
}

function splitPage(page: HTMLElement) {
  const height = parseFloat(getComputedStyle(page).minHeight);
  if (!height || page.getBoundingClientRect().height <= height + 1) return;
  const articles = [...page.querySelectorAll<HTMLElement>(':scope > article')];
  // Footnotes, then endnotes, which stay on the last page.
  const list = articles.at(-1)?.nextElementSibling;
  const items = list?.tagName === 'OL' ? ([...list.children] as HTMLElement[]) : [];
  const refs = articles.flatMap((a) => [...a.querySelectorAll('sup')]).filter((s) => !s.closest('header, footer'));
  const isFootnotes = items.length > 0 && refs.length >= items.length;
  const itemHeights = items.map((i) => i.getBoundingClientRect().height);
  const noteOf = new Map(isFootnotes ? refs.slice(0, items.length).map((r, i) => [r as Element, i]) : []);

  const { paddingTop, paddingBottom } = getComputedStyle(page);
  let room = height - parseFloat(paddingTop) - parseFloat(paddingBottom);
  // A header or footer taller than its margin takes from the text.
  for (const el of page.querySelectorAll<HTMLElement>(':scope > header, :scope > footer')) {
    const { marginTop, marginBottom } = getComputedStyle(el);
    room -= Math.max(0, el.getBoundingClientRect().height + parseFloat(marginTop) + parseFloat(marginBottom));
  }
  if (room < 100) return;

  const pieces: Piece[] = [];
  const spots: Spot[] = [];
  let heading = false;
  for (const article of articles) {
    const columns = Number(getComputedStyle(article).columnCount) > 1;
    for (const block of (columns ? [article] : [...article.children]) as HTMLElement[]) {
      const box = block.getBoundingClientRect();
      if (!box.height) continue;
      const parts = columns ? [] : inside(block);
      const own: Piece[] = parts.length ? parts.map((p) => p.piece) : [{ top: box.top, bottom: Math.max(box.bottom, ...pictures(block)) }];
      if (heading) own[0].glued = true;
      for (const ref of block.querySelectorAll('sup')) {
        const note = noteOf.get(ref);
        if (note === undefined) continue;
        const y = ref.getBoundingClientRect().bottom;
        const piece = own.find((p) => p.bottom >= y - 1) ?? own.at(-1)!;
        piece.notes = (piece.notes ?? 0) + itemHeights[note];
      }
      pieces.push(...own);
      spots.push(...(parts.length ? parts.map((p) => p.spot) : [{ block }]));
      heading = /_heading\d/i.test(block.className) && !!block.textContent?.trim();
    }
  }

  const around = isFootnotes ? getComputedStyle(list!) : null;
  const gap = around ? parseFloat(around.marginTop) + parseFloat(around.marginBottom) : 0;
  const cuts = pageBreaks(pieces, room, gap).map((i) => spots[i]);
  // Where each line starts in its text, found while everything is still in place.
  const offsets = cuts.map((c) => (c.line === undefined ? null : lineStart(c.block, c.line)));
  // Last to first, so what's still to cut stays where it was measured.
  const added: HTMLElement[] = [];
  for (let i = cuts.length - 1; i >= 0; i--) added.unshift(cut(page, cuts[i], offsets[i]));
  for (const [i, next] of added.entries()) (added[i - 1] ?? page).after(next);
  if (!list || list.tagName !== 'OL') return;
  const endnotes = isFootnotes ? list.nextElementSibling : list;
  if (endnotes?.tagName === 'OL') added.at(-1)?.querySelector(':scope > article:last-of-type')!.after(endnotes);
  if (!isFootnotes) return;
  for (const next of added) {
    const mine = refs.filter((r) => next.contains(r) && noteOf.has(r)).map((r) => noteOf.get(r)!);
    if (!mine.length) continue;
    const notes = list.cloneNode(false) as HTMLOListElement;
    notes.start = mine[0] + 1;
    notes.append(...mine.map((n) => items[n]));
    next.querySelector(':scope > article:last-of-type')!.after(notes);
  }
  if (!list.children.length) list.remove();
}

/** Where the pictures text wraps around end: they can reach below their paragraph. One placed anywhere on the page takes no room. */
function pictures(block: HTMLElement): number[] {
  return [...block.querySelectorAll('img')].flatMap((img) => {
    for (let e: HTMLElement | null = img; e && e !== block; e = e.parentElement) {
      if (getComputedStyle(e).position === 'absolute' || e.style.width === '0px') return [];
    }
    return [img.getBoundingClientRect().bottom];
  });
}

/** The lines of a paragraph, or rows of a table, a page may end between; none if it has to stay whole. */
function inside(block: HTMLElement): { piece: Piece; spot: Spot }[] {
  const box = block.getBoundingClientRect();
  if (block instanceof HTMLTableElement) {
    const rows = [...block.rows];
    let joined = 0;
    return rows.map((row, i) => {
      const r = row.getBoundingClientRect();
      // Cells that reach down from a row above can't be cut.
      const glued = joined > i;
      for (const c of row.cells) joined = Math.max(joined, i + c.rowSpan);
      return { piece: { top: i ? r.top : box.top, bottom: i === rows.length - 1 ? box.bottom : r.bottom, glued }, spot: i ? { block, row } : { block } };
    });
  }
  if (block.tagName !== 'P' || block.querySelector('img, svg, math, table')) return [];
  const range = document.createRange();
  range.selectNodeContents(block);
  const lines: { top: number; bottom: number }[] = [];
  for (const r of range.getClientRects()) {
    if (!r.height || !r.width) continue;
    const last = lines.at(-1);
    // The same line, or raised or lowered on it.
    if (last && (r.top + r.bottom) / 2 < last.bottom) {
      last.top = Math.min(last.top, r.top);
      last.bottom = Math.max(last.bottom, r.bottom);
    } else lines.push({ top: r.top, bottom: r.bottom });
  }
  if (lines.length < 4) return [];
  // The letters' height, which is less than the line's when it's spaced out.
  const spacing = parseFloat(getComputedStyle(block).lineHeight) || 0;
  for (const l of lines) {
    const extra = Math.max(0, spacing - (l.bottom - l.top)) / 2;
    l.top -= extra;
    l.bottom += extra;
  }
  // At least two lines on each side, as Word keeps them.
  return lines.map((l, i) => ({
    piece: { top: i ? l.top : box.top, bottom: i === lines.length - 1 ? box.bottom : l.bottom, glued: i === 1 || i === lines.length - 1 },
    spot: i ? { block, line: (l.top + l.bottom) / 2 } : { block },
  }));
}

/** The first character of a paragraph on the line through `y`. */
function lineStart(block: HTMLElement, y: number): [Text, number] | null {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const reaches = (n: Text, i: number) => {
    range.setStart(n, i);
    range.setEnd(n, i + 1);
    const r = range.getBoundingClientRect();
    return r.height > 0 && r.bottom > y;
  };
  while (walker.nextNode()) {
    const n = walker.currentNode as Text;
    if (!n.length || n.parentElement!.closest('sup') || !reaches(n, n.length - 1)) continue;
    let lo = 0;
    let hi = n.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (reaches(n, mid)) hi = mid;
      else lo = mid + 1;
    }
    return [n, lo];
  }
  return null;
}

/** Moves everything from a spot to the end of the page's text onto a new page like it. */
function cut(page: HTMLElement, { block, row }: Spot, offset: [Text, number] | null): HTMLElement {
  const next = page.cloneNode(false) as HTMLElement;
  const article = block.closest('article')!;
  let rest: HTMLElement | null = null;
  if (row) {
    rest = block.cloneNode(false) as HTMLElement;
    const columns = block.querySelector(':scope > colgroup');
    if (columns) rest.append(columns.cloneNode(true));
    const body = row.parentElement!;
    const into = body === block ? rest : rest.appendChild(body.cloneNode(false) as HTMLElement);
    for (let r: Element | null = row; r; ) {
      const after: Element | null = r.nextElementSibling;
      into.append(r);
      r = after;
    }
  } else if (offset) {
    const range = document.createRange();
    range.setStart(...offset);
    range.setEnd(block, block.childNodes.length);
    rest = block.cloneNode(false) as HTMLElement;
    rest.append(range.extractContents());
    // It carries on from the page before: no first-line indent, bullet or number, and the line it was cut at stays full.
    rest.classList.add('word-rest');
    if (getComputedStyle(block).textAlign === 'justify') block.style.textAlignLast = 'justify';
  }
  if (rest) {
    // The arrows go to where a change starts.
    delete rest.dataset.order;
    delete rest.dataset.anchor;
    rest.removeAttribute('id');
  }

  for (const el of [...page.children]) {
    if (el.tagName === 'HEADER' || el.tagName === 'FOOTER') next.append(el.cloneNode(true));
    else if (el === article) {
      if (block === article) next.append(article);
      else {
        const into = article.cloneNode(false) as HTMLElement;
        if (rest) into.append(rest);
        for (let b: Element | null = rest ? block.nextElementSibling : block; b; ) {
          const after: Element | null = b.nextElementSibling;
          into.append(b);
          b = after;
        }
        next.append(into);
        // As in Word, the space around paragraphs doesn't count at a page's edges.
        if (into.firstElementChild instanceof HTMLElement) into.firstElementChild.style.marginTop = '0';
        if (article.lastElementChild instanceof HTMLElement) article.lastElementChild.style.marginBottom = '0';
      }
    } else if (el.tagName === 'ARTICLE' && article.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) next.append(el);
  }
  return next;
}
