/**
 * Compare two versions of a document, paragraph by paragraph.
 *
 * Paragraphs are matched by their permanent id, never by position, so an
 * edit to one paragraph never shows up as changes to its neighbours. Within
 * a changed paragraph the changed words are marked.
 */

import { diffWords } from 'diff';
import { type Block, type Doc, blockText, formatKey } from './types';

export type WordOp = 'same' | 'ins' | 'del';
export interface WordPart { op: WordOp; text: string }

export type DiffRow =
  /** Unchanged. `moved` when the paragraph now sits somewhere else. */
  | { kind: 'same'; id: string; before: Block; after: Block; moved: boolean }
  /** The words changed. `parts` marks what was removed and inserted. */
  | { kind: 'changed'; id: string; before: Block; after: Block; moved: boolean; parts: WordPart[]; formatChanged: boolean }
  /** Same words, different formatting (bold, italic, or heading/paragraph). */
  | { kind: 'formatting'; id: string; before: Block; after: Block; moved: boolean }
  /** Same words and formatting, different footnotes or endnotes. */
  | { kind: 'notes'; id: string; before: Block; after: Block; moved: boolean }
  | { kind: 'added'; id: string; after: Block }
  | { kind: 'removed'; id: string; before: Block };

export interface DocDiff {
  rows: DiffRow[];
  /** Number of paragraphs added, removed, changed or moved. */
  changes: number;
}

/**
 * Diff `before` against `after`.
 *
 * Rows follow the order of `after`. A removed paragraph is placed right
 * after the paragraph that preceded it in `before`, so it shows where it was.
 */
export function diffDocs(before: Doc, after: Doc): DocDiff {
  const beforeById = new Map(before.map((b) => [b.id, b]));
  const afterIds = new Set(after.map((b) => b.id));
  const stayed = new Set(lcs(before.map((b) => b.id).filter((id) => afterIds.has(id)), after.map((b) => b.id).filter((id) => beforeById.has(id))));

  // Removed paragraphs, grouped under the surviving paragraph they followed.
  const removedAfter = new Map<string | null, Block[]>();
  let anchor: string | null = null;
  for (const b of before) {
    if (afterIds.has(b.id)) { anchor = b.id; continue; }
    removedAfter.set(anchor, [...(removedAfter.get(anchor) ?? []), b]);
  }

  const rows: DiffRow[] = [];
  const pushRemoved = (key: string | null) => {
    for (const b of removedAfter.get(key) ?? []) rows.push({ kind: 'removed', id: b.id, before: b });
  };

  pushRemoved(null);
  for (const a of after) {
    const b = beforeById.get(a.id);
    if (!b) { rows.push({ kind: 'added', id: a.id, after: a }); continue; }
    rows.push(compareBlocks(b, a, !stayed.has(a.id)));
    pushRemoved(a.id);
  }

  const changes = rows.filter((r) => r.kind !== 'same' || r.moved).length;
  return { rows, changes };
}

function compareBlocks(before: Block, after: Block, moved: boolean): DiffRow {
  const id = after.id;
  const textA = blockText(before);
  const textB = blockText(after);
  const formatChanged = formatKey(before) !== formatKey(after);
  if (textA === textB) {
    return { kind: formatChanged ? 'formatting' : before.notes !== after.notes ? 'notes' : 'same', id, before, after, moved };
  }
  return { kind: 'changed', id, before, after, moved, parts: wordDiff(textA, textB), formatChanged };
}

/** Word-level diff of two strings. */
export function diffText(a: string, b: string): WordPart[] {
  return diffWords(a, b).map((c) => ({ op: c.added ? 'ins' : c.removed ? 'del' : 'same', text: c.value }));
}

/** Longest common subsequence of two id lists: the ids that kept their relative order. */
export function lcs(a: string[], b: string[]): string[] {
  const n = a.length;
  const m = b.length;
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const out: string[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push(a[i]); i++; j++; }
    else if (table[i + 1][j] >= table[i][j + 1]) i++;
    else j++;
  }
  return out;
}

/**
 * Word-by-word changes between two sentences, without reading the clock
 * (unlike `diffText`, so it is safe to call while a page prerenders).
 *
 * Spaces and punctuation between two changes join the change, so a rewritten
 * sentence reads as one removal and one insertion, not a scatter of pieces.
 */
export function wordDiff(a: string, b: string): WordPart[] {
  const tokens = (s: string) => s.match(/\s+|[\p{L}\p{N}’']+|[^\s\p{L}\p{N}]/gu) ?? [];
  const isWord = (t: string) => /[\p{L}\p{N}]/u.test(t);
  const x = tokens(a);
  const y = tokens(b);
  const out: WordPart[] = [];
  let del = '';
  let ins = '';
  let gap = ''; // spaces/punctuation kept in common, not yet known to sit inside a change
  const push = (op: WordOp, text: string) => {
    if (!text) return;
    const last = out.at(-1);
    if (last?.op === op) last.text += text;
    else out.push({ op, text });
  };
  const flush = () => {
    if (del || ins) {
      push('del', del);
      push('ins', ins);
      del = ins = '';
    }
    push('same', gap);
    gap = '';
  };

  let i = 0;
  let j = 0;
  for (const common of lcs(x, y)) {
    while (x[i] !== common) {
      del += gap + x[i++];
      ins += gap;
      gap = '';
    }
    while (y[j] !== common) {
      ins += gap + y[j++];
      del += gap;
      gap = '';
    }
    if (isWord(common)) {
      flush();
      push('same', common);
    } else if (del || ins) gap += common;
    else push('same', common);
    i++;
    j++;
  }
  // Whatever is left after the last word in common belongs to the change, gap included.
  if (i < x.length || j < y.length) {
    del += gap + x.slice(i).join('');
    ins += gap + y.slice(j).join('');
    gap = '';
  }
  flush();
  return out;
}
