import type { DocDiff, WordPart } from '@/lib/versioning/diff';
import type { Doc } from '@/lib/versioning/types';
import type { Mark } from './wordMarks';

/**
 * The marks for both sides of a comparison drawn as real pages: which of each
 * version's paragraphs changed and how, numbered in the order of the changes.
 * A change with no paragraph on one side (added, removed) is anchored there
 * to the paragraph before it, so the arrows can line both sides up.
 */
export function pageMarks(diff: DocDiff, before: Doc, after: Doc): { before: Mark[]; after: Mark[] } {
  const at = (doc: Doc) => new Map(doc.map((b, i) => [b.id, i]));
  const bi = at(before);
  const ai = at(after);
  const left = new Map<number, Mark>();
  const right = new Map<number, Mark>();
  const anchor = (side: Map<number, Mark>, index: number | undefined, order: number) => {
    if (index === undefined) return;
    const m = side.get(index) ?? { index, kind: 'same' };
    m.anchorFor = [...(m.anchorFor ?? []), order];
    side.set(index, m);
  };

  let order = 0;
  let lastLeft: number | undefined;
  let lastRight: number | undefined;
  for (const row of diff.rows) {
    const l = row.kind === 'added' ? undefined : bi.get(row.before.id);
    const r = row.kind === 'removed' ? undefined : ai.get(row.after.id);
    const changed = row.kind !== 'same' || row.moved;
    if (changed) {
      const o = order++;
      const kind: Mark['kind'] =
        row.kind === 'same' ? 'moved' : row.kind === 'formatting' && row.before.image !== row.after.image ? 'picture' : row.kind;
      const words = (side: 'del' | 'ins') => (row.kind === 'changed' ? ranges(row.parts, side) : undefined);
      if (l !== undefined) left.set(l, { ...left.get(l), index: l, kind, order: o, words: words('del') });
      else anchor(left, lastLeft, o);
      if (r !== undefined) right.set(r, { ...right.get(r), index: r, kind, order: o, words: words('ins') });
      else anchor(right, lastRight, o);
    }
    if (l !== undefined) lastLeft = l;
    if (r !== undefined) lastRight = r;
  }
  return { before: [...left.values()], after: [...right.values()] };
}

/** Character ranges of the removed (`del`) or added (`ins`) words, in that side's text. */
function ranges(parts: WordPart[], side: 'del' | 'ins'): [number, number][] {
  const other = side === 'del' ? 'ins' : 'del';
  const out: [number, number][] = [];
  let at = 0;
  for (const p of parts) {
    if (p.op === other) continue;
    if (p.op === side) out.push([at, at + p.text.length]);
    at += p.text.length;
  }
  return out;
}
