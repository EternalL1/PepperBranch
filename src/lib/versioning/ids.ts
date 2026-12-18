/**
 * Permanent, unique paragraph ids.
 *
 * Editors copy a block's attributes when it is split or pasted, so the same
 * id can turn up twice. `normalizeIds` runs after every edit and makes ids
 * unique again while keeping each original id on the block that is still
 * "the same paragraph", so diffs and merges keep lining up.
 */

import { type Doc, blockText } from './types';

/** A new id that has never been used. */
export function newId(): string {
  return crypto.randomUUID();
}

/**
 * Give every block a unique id.
 *
 * - Blocks without an id get a new one.
 * - When an id appears more than once (a split, or a paste of copied
 *   paragraphs), the copy most like the previous version of that paragraph
 *   keeps the id and the others get new ones. With no previous version, the
 *   first copy keeps it.
 *
 * @param doc      the document after an edit
 * @param previous the document before the edit, if known
 * @param makeId   id generator, injectable for tests
 */
export function normalizeIds(doc: Doc, previous?: Doc, makeId: () => string = newId): Doc {
  const before = new Map(previous?.map((b) => [b.id, blockText(b)]));
  const seen = new Map<string, number[]>();
  doc.forEach((b, i) => {
    if (!b.id) return;
    seen.set(b.id, [...(seen.get(b.id) ?? []), i]);
  });

  const keeper = new Map<string, number>();
  for (const [id, places] of seen) {
    if (places.length === 1 || !before.has(id)) {
      keeper.set(id, places[0]);
      continue;
    }
    const old = before.get(id)!;
    let best = places[0];
    let bestScore = -1;
    for (const i of places) {
      const score = similarity(old, blockText(doc[i]));
      if (score > bestScore) { best = i; bestScore = score; }
    }
    keeper.set(id, best);
  }

  const used = new Set(doc.map((b) => b.id).filter(Boolean));
  return doc.map((b, i) => {
    if (b.id && keeper.get(b.id) === i) return b;
    let id = makeId();
    while (used.has(id)) id = makeId();
    used.add(id);
    return { ...b, id };
  });
}

/**
 * How alike two texts are, from 0 to 1: the share of the old text that the
 * new text keeps at its start or end. A split keeps one side of the
 * original, so this picks the half holding more of it.
 */
export function similarity(oldText: string, newText: string): number {
  if (!oldText) return newText ? 0 : 1;
  let prefix = 0;
  while (prefix < oldText.length && prefix < newText.length && oldText[prefix] === newText[prefix]) prefix++;
  let suffix = 0;
  while (
    suffix < oldText.length - prefix &&
    suffix < newText.length - prefix &&
    oldText[oldText.length - 1 - suffix] === newText[newText.length - 1 - suffix]
  ) suffix++;
  return (prefix + suffix) / oldText.length;
}
