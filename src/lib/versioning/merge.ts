/**
 * Three-way merge of a draft into the main document, paragraph by paragraph.
 *
 * `base` is the version the draft started from (the merge base), `ours` is
 * the draft, `theirs` is the main document now. A paragraph only one side
 * changed takes that side's change. A paragraph both sides changed in
 * different ways, or one side changed while the other deleted, becomes a
 * conflict for a person to settle: keep mine, keep theirs, or combine both.
 */

import { type Block, type Doc, blockText, formatKey, sameBlock } from './types';
import { lcs } from './diff';

export type ConflictKind =
  /** Both sides changed the paragraph, differently. */
  | 'both-changed'
  /** The draft changed it; the main document deleted it. */
  | 'changed-deleted'
  /** The draft deleted it; the main document changed it. */
  | 'deleted-changed';

export interface Conflict {
  id: string;
  kind: ConflictKind;
  base?: Block;
  ours?: Block;
  theirs?: Block;
  /** Changes whenever either side's version of the paragraph changes. */
  key: string;
}

export type Slot = { kind: 'block'; block: Block } | { kind: 'conflict'; conflict: Conflict };

export interface MergeResult {
  slots: Slot[];
  conflicts: Conflict[];
}

/** How a person settled one conflict. `theirs`/`ours` may mean "delete it". */
export type Choice = { take: 'ours' } | { take: 'theirs' } | { combined: string };

export interface SavedChoice { key: string; choice: Choice }

export function merge(base: Doc, ours: Doc, theirs: Doc): MergeResult {
  const B = byId(base);
  const O = byId(ours);
  const T = byId(theirs);

  // 1. Decide each paragraph's content.
  const decided = new Map<string, Slot>();
  for (const id of new Set([...O.keys(), ...T.keys()])) {
    const slot = decide(id, B.get(id), O.get(id), T.get(id));
    if (slot) decided.set(id, slot);
  }

  // 2. Decide the order: the main document's, plus the draft's additions and moves.
  const order = theirs.map((b) => b.id).filter((id) => decided.has(id));
  const movedByOurs = moved(base, ours);
  const reorderedByTheirs = reordered(base, theirs);
  const wasAt = new Map(base.map((b, i) => [b.id, i]));
  let prev: string | null = null;
  for (const b of ours) {
    const id = b.id;
    if (!decided.has(id)) continue;
    const place = !T.has(id) || (movedByOurs.has(id) && !reorderedByTheirs.has(id));
    if (place) {
      const at = order.indexOf(id);
      if (at !== -1) order.splice(at, 1);
      let to = prev === null ? 0 : order.indexOf(prev) + 1;
      // The main document deleted this one. It goes back below any paragraph it was below that the draft deleted.
      const was = movedByOurs.has(id) ? undefined : wasAt.get(id);
      if (was !== undefined) {
        for (let i = to; i < order.length && !O.has(order[i]); i++) if ((wasAt.get(order[i]) ?? Infinity) < was) to = i + 1;
      }
      order.splice(to, 0, id);
    }
    prev = id;
  }

  const slots = order.map((id) => decided.get(id)!);
  const conflicts = slots.flatMap((s) => (s.kind === 'conflict' ? [s.conflict] : []));
  return { slots, conflicts };
}

function decide(id: string, base?: Block, ours?: Block, theirs?: Block): Slot | null {
  const block = (b: Block): Slot => ({ kind: 'block', block: b });
  const conflict = (kind: ConflictKind): Slot => ({
    kind: 'conflict',
    conflict: { id, kind, base, ours, theirs, key: conflictKey(ours, theirs) },
  });
  const same = (a?: Block, b?: Block) => !!a && !!b && sameBlock(a, b);
  const untouched = (a: Block) => same(a, base) && a.notes === base!.notes;

  if (ours && theirs) {
    // Footnotes merge beside the words, as buildDocx does in the file.
    const notes = mergedNotes(base, ours, theirs);
    if (same(ours, theirs)) return block(withNotes(theirs, notes));
    if (same(ours, base)) return block(withNotes(theirs, notes));
    if (same(theirs, base)) return block(withNotes(ours, notes));
    return conflict('both-changed');
  }
  if (ours) {
    if (!base) return block(ours); // added in the draft
    return untouched(ours) ? null : conflict('changed-deleted');
  }
  if (theirs) {
    if (!base) return block(theirs); // added to the main document
    return untouched(theirs) ? null : conflict('deleted-changed');
  }
  return null;
}

/** The stamp of a paragraph with both sides' footnote changes. If both changed them, the draft's will do: it differs from the main document's. */
function mergedNotes(base?: Block, ours?: Block, theirs?: Block): string | undefined {
  return ours && (!theirs || ours.notes !== base?.notes) ? ours.notes : theirs?.notes;
}

function withNotes(block: Block, notes: string | undefined): Block {
  if (block.notes === notes) return block;
  const out = { ...block };
  if (notes) out.notes = notes;
  else delete out.notes;
  return out;
}

/**
 * Turn a merge into a document using a person's choices.
 * Returns the ids still without a choice instead when any are left.
 */
export function resolve(result: MergeResult, choices: Map<string, Choice>): { doc: Doc; unresolved: [] } | { doc: null; unresolved: string[] } {
  const unresolved = result.conflicts.filter((c) => !choices.has(c.id)).map((c) => c.id);
  if (unresolved.length) return { doc: null, unresolved };
  const doc: Doc = [];
  for (const slot of result.slots) {
    if (slot.kind === 'block') { doc.push(slot.block); continue; }
    const c = slot.conflict;
    const choice = choices.get(c.id)!;
    if ('combined' in choice) {
      const shape = c.ours ?? c.theirs!;
      doc.push(withNotes({ id: c.id, type: shape.type, ...(shape.level ? { level: shape.level } : {}), runs: [{ text: choice.combined }] }, mergedNotes(c.base, c.ours, c.theirs)));
    } else {
      const picked = choice.take === 'ours' ? c.ours : c.theirs;
      if (picked) doc.push(picked);
    }
  }
  return { doc, unresolved: [] };
}

/**
 * Choices from an earlier attempt at this merge that still apply: those for
 * conflicts whose two sides haven't changed since (same key).
 */
export function carryOverChoices(result: MergeResult, saved: Map<string, SavedChoice>): Map<string, Choice> {
  const out = new Map<string, Choice>();
  for (const c of result.conflicts) {
    const s = saved.get(c.id);
    if (s && s.key === c.key) out.set(c.id, s.choice);
  }
  return out;
}

function conflictKey(ours?: Block, theirs?: Block): string {
  const part = (b?: Block) => (b ? `${formatKey(b)}\u0000${blockText(b)}` : '\u0000deleted');
  return `${part(ours)}\u0001${part(theirs)}`;
}

function byId(doc: Doc): Map<string, Block> {
  return new Map(doc.map((b) => [b.id, b]));
}

/**
 * The fewest ids that explain how `next` reordered the shared paragraphs
 * since `base`. When two paragraphs swap, this names only one of them.
 */
function moved(base: Doc, next: Doc): Set<string> {
  const inNext = new Set(next.map((b) => b.id));
  const inBase = new Set(base.map((b) => b.id));
  const a = base.map((b) => b.id).filter((id) => inNext.has(id));
  const b = next.map((x) => x.id).filter((id) => inBase.has(id));
  const kept = new Set(lcs(a, b));
  return new Set(b.filter((id) => !kept.has(id)));
}

/**
 * Every id whose order relative to some other shared paragraph changed
 * since `base`. Unlike `moved`, a swap names both paragraphs, so a draft's
 * move never overrides a reordering the main document already made.
 */
function reordered(base: Doc, next: Doc): Set<string> {
  const pos = new Map(base.map((b, i) => [b.id, i]));
  const shared = next.map((b) => b.id).filter((id) => pos.has(id));
  const out = new Set<string>();
  for (let i = 0; i < shared.length; i++) {
    for (let j = i + 1; j < shared.length; j++) {
      if (pos.get(shared[i])! > pos.get(shared[j])!) { out.add(shared[i]); out.add(shared[j]); }
    }
  }
  return out;
}
