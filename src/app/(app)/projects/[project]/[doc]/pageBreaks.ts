/** The smallest thing a page can end before: a line of a paragraph, a table's row, or a whole paragraph. In px, as drawn on one long page. */
export type Piece = { top: number; bottom: number; /** Stays with the piece before it. */ glued?: boolean; /** The height of its footnotes, which go on its page. */ notes?: number };

/** Whether pieces from the page's start through the last one fit in `room`, with their footnotes and the `gap` above those. */
export function fits(pieces: Piece[], room: number, gap = 0): boolean {
  if (pieces.length < 2) return true;
  const notes = pieces.reduce((sum, p) => sum + (p.notes ?? 0), 0);
  return pieces.at(-1)!.bottom - pieces[0].top + (notes && notes + gap) <= room + 0.5;
}

/** Which piece starts the next page when the last one no longer fits. A piece taller than a page gets one of its own and runs over. */
export function pageBreak(pieces: Piece[]): number {
  const last = pieces.length - 1;
  let at = last;
  while (at > 0 && pieces[at].glued) at--;
  // All glued together since the page's start: better to part them than to run over.
  return at || last;
}
