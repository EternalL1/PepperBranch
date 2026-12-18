import type { Block, Run } from './types';

/** A paragraph. Text like "a **b** _c_" becomes runs: plain, bold, italic. */
export function p(id: string, text: string): Block {
  return { id, type: 'paragraph', runs: runs(text) };
}

export function h(id: string, text: string, level: 1 | 2 | 3 = 2): Block {
  return { id, type: 'heading', level, runs: runs(text) };
}

function runs(text: string): Run[] {
  return text.split(/(\*\*[^*]+\*\*|_[^_]+_)/).filter(Boolean).map((part) => {
    if (part.startsWith('**')) return { text: part.slice(2, -2), bold: true };
    if (part.startsWith('_') && part.endsWith('_') && part.length > 1) return { text: part.slice(1, -1), italic: true };
    return { text: part };
  });
}

/** Deterministic ids for tests: new-1, new-2, … */
export function counter(prefix = 'new'): () => string {
  let n = 0;
  return () => `${prefix}-${++n}`;
}
