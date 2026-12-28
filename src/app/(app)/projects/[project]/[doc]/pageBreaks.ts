/** The smallest thing a page can end before: a line of a paragraph, a table's row, or a whole paragraph. In px, as drawn on one long page. */
export type Piece = { top: number; bottom: number; /** Stays with the piece before it. */ glued?: boolean; /** The height of its footnotes, which go on its page. */ notes?: number };

/**
 * Which pieces start a new page, so that each page's pieces and footnotes fit
 * in `room`, with `gap` above the footnotes. A piece taller than a page gets one of its own and runs over.
 */
export function pageBreaks(pieces: Piece[], room: number, gap = 0): number[] {
  const breaks: number[] = [];
  let start = 0;
  let notes = 0;
  for (let i = 0; i < pieces.length; i++) {
    notes += pieces[i].notes ?? 0;
    if (i === start || pieces[i].bottom - pieces[start].top + (notes && notes + gap) <= room + 0.5) continue;
    let at = i;
    while (at > start && pieces[at].glued) at--;
    // All glued together since the page's start: better to part them than to run over.
    if (at === start) at = i;
    breaks.push(at);
    start = at;
    notes = 0;
    i = at - 1;
  }
  return breaks;
}
