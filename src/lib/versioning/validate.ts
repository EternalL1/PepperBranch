/**
 * Checks a document that came from the browser before it's saved: the right
 * shape, nothing extra, and not too big. Returns a clean copy, or null.
 */

import { type Block, type Doc, type Run, normalizeRuns } from './types';

export const MAX_BLOCKS = 5000;
export const MAX_CHARS = 1_000_000;

export function parseDoc(input: unknown): Doc | null {
  if (!Array.isArray(input) || input.length > MAX_BLOCKS) return null;
  const doc: Doc = [];
  const ids = new Set<string>();
  let chars = 0;
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') return null;
    const b = raw as Record<string, unknown>;
    if (typeof b.id !== 'string' || !b.id || b.id.length > 64 || ids.has(b.id)) return null;
    if (b.type !== 'paragraph' && b.type !== 'heading') return null;
    if (b.type === 'heading' && b.level !== 1 && b.level !== 2 && b.level !== 3) return null;
    if (!Array.isArray(b.runs)) return null;
    const runs: Run[] = [];
    for (const r of b.runs as unknown[]) {
      if (!r || typeof r !== 'object') return null;
      const { text, bold, italic } = r as Record<string, unknown>;
      if (typeof text !== 'string' || (bold !== undefined && typeof bold !== 'boolean') || (italic !== undefined && typeof italic !== 'boolean')) return null;
      chars += text.length;
      runs.push({ text, ...(bold ? { bold: true } : {}), ...(italic ? { italic: true } : {}) });
    }
    if (chars > MAX_CHARS) return null;
    ids.add(b.id);
    const block: Block = { id: b.id, type: b.type, runs: normalizeRuns(runs) };
    if (b.type === 'heading') block.level = b.level as 1 | 2 | 3;
    if (b.image !== undefined) {
      if (typeof b.image !== 'string' || !/^[0-9a-f]{8}(,[0-9a-f]{8}){0,49}$/.test(b.image)) return null;
      block.image = b.image;
    }
    if (b.notes !== undefined) {
      if (typeof b.notes !== 'string' || !/^[0-9a-f]{8}$/.test(b.notes)) return null;
      block.notes = b.notes;
    }
    doc.push(block);
  }
  return doc;
}
