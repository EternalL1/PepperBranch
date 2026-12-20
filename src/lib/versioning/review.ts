/**
 * What a draft would do to the main document: its changes since it started,
 * and the merged result, or how many paragraphs conflict.
 */

import { type DocDiff, diffDocs } from './diff';
import { merge, resolve } from './merge';
import type { Doc } from './types';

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
