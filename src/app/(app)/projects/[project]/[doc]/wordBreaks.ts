import { type Piece, fits, pageBreak } from './pageBreaks';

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
    for (const page of [...wrapper.children]) {
      if (!(page instanceof HTMLElement) || page.tagName !== 'SECTION') continue;
      // Measured again after each page: text a picture pushed down moves up once the picture is on the page before.
      for (let next: HTMLElement | null = page; next; ) next = splitPage(next);
    }
  } finally {
    root.append(wrapper);
    bench.remove();
  }
}

/** Moves what doesn't fit on a page to a new one after it, and returns that; null if it all fits. */
function splitPage(page: HTMLElement): HTMLElement | null {
  const height = parseFloat(getComputedStyle(page).minHeight);
  if (!height || page.getBoundingClientRect().height <= height + 1) return null;
  const articles = [...page.querySelectorAll<HTMLElement>(':scope > article')];
  // Footnotes, then endnotes, which stay on the last page.
  const lists = [...page.querySelectorAll<HTMLOListElement>(':scope > ol')];
  const items = lists.length ? ([...lists[0].children] as HTMLElement[]) : [];
  const refs = articles.flatMap((a) => [...a.querySelectorAll('sup')]);
  const footnotes = items.length > 0 && refs.length >= items.length ? lists.shift()! : null;
  const noteOf = new Map<Element, HTMLElement>(footnotes ? items.map((item, i) => [refs[i], item]) : []);

  const { paddingTop, paddingBottom } = getComputedStyle(page);
  let room = height - parseFloat(paddingTop) - parseFloat(paddingBottom);
  // A header or footer taller than its margin takes from the text.
  for (const el of page.querySelectorAll<HTMLElement>(':scope > header, :scope > footer')) {
    const { marginTop, marginBottom } = getComputedStyle(el);
    room -= Math.max(0, el.getBoundingClientRect().height + parseFloat(marginTop) + parseFloat(marginBottom));
  }
  if (room < 100) return null;
  const around = footnotes && getComputedStyle(footnotes);
  const gap = around ? parseFloat(around.marginTop) + parseFloat(around.marginBottom) : 0;

  const spot = firstOver(articles, noteOf, room, gap);
  if (!spot) return null;
  const next = cut(page, spot, spot.line === undefined ? null : lineStart(spot.block, spot.line));
  page.after(next);
  const text = next.querySelector(':scope > article:last-of-type')!;
  text.after(...lists);
  const moved = refs.filter((r) => next.contains(r)).flatMap((r) => noteOf.get(r) ?? []);
  if (footnotes && moved.length) {
    const notes = footnotes.cloneNode(false) as HTMLOListElement;
    notes.start = footnotes.start + items.indexOf(moved[0]);
    notes.append(...moved);
    text.after(notes);
    if (!footnotes.children.length) footnotes.remove();
  }
  return next;
}

/** Where the next page starts, or null if everything fits. */
function firstOver(articles: HTMLElement[], noteOf: Map<Element, HTMLElement>, room: number, gap: number): Spot | null {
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
      for (const ref of noteOf.size ? block.querySelectorAll('sup') : []) {
        const note = noteOf.get(ref);
        if (!note) continue;
        const y = ref.getBoundingClientRect().bottom;
        const piece = own.find((p) => p.bottom >= y - 1) ?? own.at(-1)!;
        piece.notes = (piece.notes ?? 0) + note.getBoundingClientRect().height;
      }
      for (const [i, piece] of own.entries()) {
        pieces.push(piece);
        spots.push(parts[i]?.spot ?? { block });
        if (!fits(pieces, room, gap)) return spots[pageBreak(pieces)];
      }
      heading = /_heading\d/i.test(block.className) && !!block.textContent?.trim();
    }
  }
  return null;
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
