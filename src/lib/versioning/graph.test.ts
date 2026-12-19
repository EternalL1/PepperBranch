import { describe, expect, it } from 'vitest';
import { Graph, type Version, layout } from './graph';

let clock = 0;
function v(id: string, parents: string[], line = 'main'): Version {
  clock += 1;
  return { id, parents, line, authorId: 'ben', note: id, createdAt: new Date(Date.UTC(2026, 11, 1, 0, clock)).toISOString() };
}

// main: m1 ─ m2 ─────── m3 (merge of ana's draft) ─ m4 (merge of ben's draft)
// ana:        └ a1 ─ a2 ┘                            │
// ben:        └ b1 ──────────────────────────────────┘
const versions = [
  v('m1', []),
  v('m2', ['m1']),
  v('a1', ['m2'], 'ana'),
  v('b1', ['m2'], 'ben'),
  v('a2', ['a1'], 'ana'),
  v('m3', ['m2', 'a2']),
  v('m4', ['m3', 'b1']),
];
const graph = new Graph(versions);

describe('Graph', () => {
  it('finds where a draft started as the merge base', () => {
    expect(graph.mergeBase('b1', 'm3')).toBe('m2');
    expect(graph.mergeBase('a2', 'm2')).toBe('m2');
  });

  it('uses the merged draft version as the base after a merge', () => {
    // Ana keeps writing after her merge: her next merge compares against a2's merge, m3.
    const later = new Graph([...versions, v('a3', ['a2'], 'ana')]);
    expect(later.mergeBase('a3', 'm4')).toBe('a2');
  });

  it('knows which versions come before which', () => {
    expect(graph.isAncestor('m1', 'm4')).toBe(true);
    expect(graph.isAncestor('b1', 'm3')).toBe(false);
  });

  it('rejects a version whose parent is missing', () => {
    expect(() => new Graph([v('x', ['nope'])])).toThrow(/unknown parent/);
  });
});

describe('layout', () => {
  it('keeps the main document on lane 0 and gives each draft its own lane', () => {
    const { rows, lanes } = layout(graph);
    expect(rows[0].version.id).toBe('m4');
    expect(Object.fromEntries(rows.map((r) => [r.version.id, r.lane]))).toEqual({ m1: 0, m2: 0, m3: 0, m4: 0, a1: 1, a2: 1, b1: 2 });
    expect(lanes).toBe(3);
  });

  it('reuses a merged draft’s lane for a later draft, but never one still open', () => {
    // main: m1 ─ m2 (merge of ana) ─ m3 (merge of ben)
    // ana:   └ a1 ┘
    // ben:   └ b1 ─────────────────┘
    // carl:        └ c1 (open, starts after ana merged)
    const later = new Graph([
      v('n1', []),
      v('na', ['n1'], 'ana'),
      v('nb', ['n1'], 'ben'),
      v('n2', ['n1', 'na']),
      v('nc', ['n2'], 'carl'),
      v('n3', ['n2', 'nb']),
    ]);
    const { rows, lanes } = layout(later);
    expect(Object.fromEntries(rows.map((r) => [r.version.id, r.lane]))).toEqual({ n1: 0, n2: 0, n3: 0, na: 1, nb: 2, nc: 1 });
    expect(lanes).toBe(3);
  });

  it('draws one edge per parent, including both sides of a merge', () => {
    const { edges } = layout(graph);
    expect(edges.filter((e) => e.to === 'm3').map((e) => [e.from, e.fromLane])).toEqual([['m2', 0], ['a2', 1]]);
    expect(edges).toHaveLength(versions.reduce((n, x) => n + x.parents.length, 0));
  });
});
