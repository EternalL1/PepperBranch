/**
 * What a draft would do to the main document: its changes since it started,
 * and the merged result, or how many paragraphs conflict.
 */

import { type DocDiff, diffDocs } from './diff';
import { type SavedChoice, carryOverChoices, merge, resolve } from './merge';
import { type Doc, sameBlock } from './types';

export interface MergePreview {
  /** The draft's own changes, against the version it started from. */
  diff: DocDiff;
  /** Paragraphs both the draft and the main document changed. */
  conflicts: number;
  /** The main document after merging, or null while there are conflicts. */
  merged: Doc | null;
}

export function previewMerge(base: Doc, ours: Doc, main: Doc): MergePreview {
  const diff = diffDocs(base, ours);
  const result = merge(base, ours, main);
  const out = resolve(result, new Map());
  return { diff, conflicts: result.conflicts.length, merged: out.doc };
}

/** The longest a combined paragraph can be. */
export const MAX_COMBINED = 10_000;

/**
 * Choices sent from the browser, checked: each conflict's key (so a choice
 * only counts while both sides still say what the person saw) and either a
 * side or combined text. Anything else is dropped.
 */
export function parseChoices(input: unknown): Map<string, SavedChoice> {
  const out = new Map<string, SavedChoice>();
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const [id, value] of Object.entries(input as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const { key, choice } = value as { key?: unknown; choice?: unknown };
    if (typeof key !== 'string' || !choice || typeof choice !== 'object') continue;
    const c = choice as { take?: unknown; combined?: unknown };
    if (c.take === 'ours' || c.take === 'theirs') out.set(id, { key, choice: { take: c.take } });
    else if (typeof c.combined === 'string' && c.combined.trim() && c.combined.length <= MAX_COMBINED) out.set(id, { key, choice: { combined: c.combined.trim() } });
  }
  return out;
}

/**
 * The draft with the main document brought in, using the person's choices
 * for the paragraphs both changed. Lists the conflicts still unsettled
 * instead, including any whose sides changed since the choice was made.
 */
export function settle(base: Doc, ours: Doc, main: Doc, saved: Map<string, SavedChoice>): { doc: Doc } | { unresolved: string[] } {
  const result = merge(base, ours, main);
  const out = resolve(result, carryOverChoices(result, saved));
  return out.doc ? { doc: out.doc } : { unresolved: out.unresolved };
}

/**
 * The version that last changed (or deleted) a paragraph, from versions in
 * order, the first being where the draft started. So a conflict names who
 * changed that paragraph, not whoever merged last.
 */
export function lastChange<V extends { content: Doc }>(versions: V[], id: string): V | undefined {
  const at = (v: V) => v.content.find((b) => b.id === id);
  for (let i = versions.length - 1; i > 0; i--) {
    const now = at(versions[i]);
    const was = at(versions[i - 1]);
    if (now && was ? !sameBlock(now, was) : now !== was) return versions[i];
  }
  return undefined;
}

export type SavedVersion = { id: string; content: Doc; file: string | null };

/**
 * The versions whose Word files show a draft's comparison as real pages: where
 * it started, and the draft. A draft with nothing uploaded yet still is the
 * version it started from, so that file stands for both sides. Null if a file
 * is missing, or the draft has edits its file doesn't.
 */
export function comparedFiles(base: SavedVersion, head: SavedVersion | undefined, working: Doc | null): { before: string; after: string } | null {
  const draft = head ?? base;
  if (!base.file || !draft.file || (working && !sameDoc(working, draft.content))) return null;
  return { before: base.id, after: draft.id };
}

function sameDoc(a: Doc, b: Doc) {
  return a.length === b.length && a.every((x, i) => x.id === b[i].id && sameBlock(x, b[i]));
}
