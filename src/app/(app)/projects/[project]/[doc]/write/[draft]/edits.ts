import { newId } from '@/lib/versioning/ids';
import { type Block, type Doc, type Run, blockText, normalizeRuns } from '@/lib/versioning/types';

/*
 * What the editor does to a draft, as plain functions: each takes a document
 * and gives back a new one, leaving the old one alone. The blocks that didn't
 * change are the same objects in both, which is how undo stays cheap and how
 * Surface knows what to redraw.
 */

/** A place in the text: the block's index, and how many characters into it. */
export type Point = { i: number; at: number };
/** What's selected, first to last. The two are the same when it's just the caret. */
export type Span = { from: Point; to: Point };
export type Style = 'paragraph' | 'h1' | 'h2' | 'h3';
export type Mark = 'bold' | 'italic';

export const blank = (): Block => ({ id: newId(), type: 'paragraph', runs: [] });
export const styleOf = (b: Pick<Block, 'type' | 'level'>): Style => (b.type === 'heading' ? (`h${b.level ?? 1}` as Style) : 'paragraph');
export const isCaret = ({ from, to }: Span) => from.i === to.i && from.at === to.at;
export const caret = (i: number, at: number): Span => ({ from: { i, at }, to: { i, at } });

/** The runs from one character to another. */
export function cut(runs: Run[], from: number, to = Infinity): Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const r of runs) {
    const text = r.text.slice(Math.max(0, from - at), Math.max(0, to - at));
    if (text) out.push({ ...r, text });
    at += r.text.length;
  }
  return out;
}

/** Bold and italic as they are just before a place, for words that arrive there. */
function marksAt(runs: Run[], at: number): Omit<Run, 'text'> {
  const [r] = cut(runs, Math.max(0, at - 1), Math.max(1, at));
  return { ...(r?.bold && { bold: true }), ...(r?.italic && { italic: true }) };
}

/**
 * Puts lines where the selection is. One line joins what's before and after
 * it, so no words at all is a deletion. More make paragraphs between.
 */
export function replace(doc: Doc, { from, to }: Span, lines: Run[][]): { doc: Doc; caret: Span } {
  const first = doc[from.i];
  const last = doc[to.i];
  const head = cut(first.runs, 0, from.at);
  const tail = cut(last.runs, to.at);
  const end = lines[lines.length - 1];
  const length = end.reduce((n, r) => n + r.text.length, 0);
  const made: Doc =
    lines.length === 1
      ? [{ ...first, runs: normalizeRuns([...head, ...end, ...tail]) }]
      : [
          { ...first, runs: normalizeRuns([...head, ...lines[0]]) },
          ...lines.slice(1, -1).map((runs) => ({ ...blank(), runs: normalizeRuns(runs) })),
          // Across blocks, the last one is still the one it was: later diffs follow it by its id.
          { ...(to.i > from.i ? last : blank()), runs: normalizeRuns([...end, ...tail]) },
        ];
  return {
    doc: [...doc.slice(0, from.i), ...made, ...doc.slice(to.i + 1)],
    caret: caret(from.i + made.length - 1, lines.length === 1 ? from.at + length : length),
  };
}

/** Pasted text as lines for `replace`: the words, not their formatting, except that the first line reads like what it lands in. */
export function linesOf(text: string, doc: Doc, at: Point): Run[][] {
  const [first, ...rest] = text.replace(/\r\n?/g, '\n').split(/\n+/);
  return [[{ text: first, ...marksAt(doc[at.i].runs, at.at) }], ...rest.map((t) => (t.trim() ? [{ text: t }] : []))];
}

/** The part of each selected block that's selected. */
function parts({ from, to }: Span, doc: Doc) {
  return doc.slice(from.i, to.i + 1).map((b, k) => ({ b, i: from.i + k, start: k ? 0 : from.at, end: from.i + k === to.i ? to.at : blockText(b).length }));
}

/** True when every selected word has it. */
export function hasMark(doc: Doc, span: Span, mark: Mark): boolean {
  const runs = parts(span, doc).flatMap(({ b, start, end }) => cut(b.runs, start, end));
  return runs.length > 0 && runs.every((r) => r[mark]);
}

/** Bold or italic on for everything selected, or off if it all has it already. */
export function toggleMark(doc: Doc, span: Span, mark: Mark): Doc {
  const on = !hasMark(doc, span, mark);
  const out = [...doc];
  for (const { b, i, start, end } of parts(span, doc)) {
    if (start === end) continue;
    const middle = cut(b.runs, start, end).map((r) => ({ ...r, [mark]: on }));
    out[i] = { ...b, runs: normalizeRuns([...cut(b.runs, 0, start), ...middle, ...cut(b.runs, end)]) };
  }
  return out;
}

/** Makes every selected block a paragraph, or a heading. */
export function setStyle(doc: Doc, { from, to }: Span, style: Style): Doc {
  return doc.map((b, i) => {
    if (i < from.i || i > to.i || styleOf(b) === style) return b;
    if (style !== 'paragraph') return { ...b, type: 'heading', level: Number(style[1]) as 1 | 2 | 3 };
    const plain: Block = { ...b, type: 'paragraph' };
    delete plain.level;
    return plain;
  });
}
