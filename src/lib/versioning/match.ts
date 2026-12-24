/**
 * Gives an uploaded document the paragraph ids of the version it was edited
 * from. A Word file has no ids, so they're matched up by text, the way Git
 * lines up the lines of two files:
 *
 * 1. Paragraphs with the same text, in the same order, keep their id.
 * 2. Between those, a paragraph with mostly the same words, in the same spot,
 *    is an edit of the one it replaces and keeps its id.
 * 3. A paragraph with the same text somewhere else was moved, and keeps its id.
 * 4. In a gap that still has old and new paragraphs left, the new ones replace
 *    the old ones in order and keep their ids, however different the words.
 *    So when two people both rewrite a paragraph, it's a clash to settle,
 *    never two paragraphs side by side.
 * 5. Anything left is new, and gets a new id. Old paragraphs left unmatched
 *    were deleted.
 */

import { diffArrays } from 'diff';
import { newId } from './ids';
import { type Block, type Doc, blockText } from './types';

/** How much of two paragraphs' words must be shared for one to count as an edit of the other. */
export const SIMILAR = 0.5;
/** Past this many old × new paragraphs in one gap, the gap isn't searched for edits (it would take too much memory). */
const MAX_GAP = 250_000;

export function matchIds(before: Doc, after: Doc, makeId: () => string = newId): Doc {
  const oldText = before.map(norm);
  const newText = after.map(norm);
  const ids: (string | null)[] = after.map(() => null);
  const used = new Set<number>();
  const take = (n: number, o: number) => {
    ids[n] = before[o].id;
    used.add(o);
  };

  // 1. Same text, same order.
  const anchors = sameInOrder(oldText, newText);
  for (const [o, n] of anchors) take(n, o);

  // 2. Edits: in each gap between anchors, pair up similar paragraphs in order.
  const bounds: [number, number][] = [[-1, -1], ...anchors, [before.length, after.length]];
  const inOrder = [...anchors];
  const words = new Map<number, Set<string>>();
  const wordsOf = (i: number, side: 'o' | 'n') => {
    const key = side === 'o' ? i : -1 - i;
    if (!words.has(key)) words.set(key, wordSet(side === 'o' ? oldText[i] : newText[i]));
    return words.get(key)!;
  };
  for (let g = 0; g + 1 < bounds.length; g++) {
    const [o0, n0] = bounds[g];
    const [o1, n1] = bounds[g + 1];
    const os = o1 - o0 - 1;
    const ns = n1 - n0 - 1;
    if (os <= 0 || ns <= 0 || os * ns > MAX_GAP) continue;
    const pairs = align(os, ns, (o, n) => {
      const s = similarity(wordsOf(o0 + 1 + o, 'o'), wordsOf(n0 + 1 + n, 'n'));
      return s >= SIMILAR ? s : 0;
    });
    for (const [o, n] of pairs) {
      take(n0 + 1 + n, o0 + 1 + o);
      inOrder.push([o0 + 1 + o, n0 + 1 + n]);
    }
  }

  // 3. Moves: the same text, anywhere among the paragraphs not matched yet.
  const unusedByText = new Map<string, number[]>();
  before.forEach((_, o) => {
    if (used.has(o) || !oldText[o]) return;
    unusedByText.set(oldText[o], [...(unusedByText.get(oldText[o]) ?? []), o]);
  });
  after.forEach((_, n) => {
    if (ids[n]) return;
    const o = unusedByText.get(newText[n])?.shift();
    if (o !== undefined) take(n, o);
  });

  // 4. Rewrites: whatever is left in the same spot, a heading for a heading and a paragraph for a paragraph.
  inOrder.sort((x, y) => x[0] - y[0]);
  let [o0, n0] = [-1, -1];
  for (const [o1, n1] of [...inOrder, [before.length, after.length]]) {
    const os = range(o0 + 1, o1).filter((o) => !used.has(o));
    const ns = range(n0 + 1, n1).filter((n) => !ids[n]);
    if (os.length && ns.length && os.length * ns.length <= MAX_GAP) {
      for (const [o, n] of align(os.length, ns.length, (o, n) => (before[os[o]].type === after[ns[n]].type ? 1 : 0))) take(ns[n], os[o]);
    }
    [o0, n0] = [o1, n1];
  }

  // 5. Everything else is new.
  return after.map((b, n): Block => ({ ...b, id: ids[n] ?? makeId() }));
}

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

/** Pairs of [old index, new index] with the same text, in order (a Myers diff, as Git uses). */
function sameInOrder(a: string[], b: string[]): [number, number][] {
  const out: [number, number][] = [];
  let i = 0;
  let j = 0;
  for (const part of diffArrays(a, b)) {
    const n = part.count ?? part.value.length;
    if (part.added) j += n;
    else if (part.removed) i += n;
    else for (let k = 0; k < n; k++) out.push([i++, j++]);
  }
  return out;
}

/** Text as compared: spaces tidied, so a round trip through another editor doesn't count as an edit. */
function norm(b: Block): string {
  return blockText(b).replace(/[\s\u00a0]+/g, ' ').trim();
}

function wordSet(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
}

/** Shared words over all words, counted from both sides (the Dice coefficient), 0–1. */
function similarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return (2 * shared) / (a.size + b.size);
}

/**
 * The best in-order pairing of a's items with b's, where score(i, j) > 0
 * means they may pair: the longest-common-subsequence table, with weights.
 * Used only inside a gap, which is small. Returns [i, j] pairs in order.
 */
function align(an: number, bn: number, score: (i: number, j: number) => number): [number, number][] {
  const best: Float64Array[] = Array.from({ length: an + 1 }, () => new Float64Array(bn + 1));
  for (let i = an - 1; i >= 0; i--) {
    for (let j = bn - 1; j >= 0; j--) {
      const s = score(i, j);
      best[i][j] = Math.max(s > 0 ? s + best[i + 1][j + 1] : 0, best[i + 1][j], best[i][j + 1]);
    }
  }
  const out: [number, number][] = [];
  for (let i = 0, j = 0; i < an && j < bn; ) {
    const s = score(i, j);
    if (s > 0 && best[i][j] === s + best[i + 1][j + 1]) out.push([i++, j++]);
    else if (best[i + 1][j] >= best[i][j + 1]) i++;
    else j++;
  }
  return out;
}
