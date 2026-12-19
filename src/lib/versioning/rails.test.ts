import { describe, expect, it } from 'vitest';
import { Graph, type Version, layout } from './graph';
import { rails } from './rails';

let clock = 0;
function v(id: string, parents: string[], line = 'main'): Version {
  clock += 1;
  return { id, parents, line, authorId: line, note: id, createdAt: new Date(Date.UTC(2026, 11, 1, 0, clock)).toISOString() };
}

// Newest first: m2 (merge of ana), a1, m1. Ana's draft leaves m1 and joins m2.
const { rows, edges } = layout(new Graph([v('m1', []), v('a1', ['m1'], 'ana'), v('m2', ['m1', 'a1'])]));
const at = (id: string) => rails(rows, edges)[rows.findIndex((r) => r.version.id === id)];

describe('rails', () => {
  it('runs the main document straight down lane 0, past the draft between', () => {
    expect(at('m2')).toContainEqual({ kind: 'bottom', lane: 0, line: 'main' });
    expect(at('a1')).toContainEqual({ kind: 'full', lane: 0, line: 'main' });
    expect(at('m1')).toContainEqual({ kind: 'top', lane: 0, line: 'main' });
  });

  it('turns a draft out of the version it started from, and back in where it merges', () => {
    expect(at('m1')).toContainEqual({ kind: 'leave', lane: 0, toLane: 1, line: 'ana' });
    expect(at('a1')).toContainEqual({ kind: 'bottom', lane: 1, line: 'ana' });
    expect(at('a1')).toContainEqual({ kind: 'top', lane: 1, line: 'ana' });
    expect(at('m2')).toContainEqual({ kind: 'join', lane: 1, toLane: 0, line: 'ana' });
  });
});
