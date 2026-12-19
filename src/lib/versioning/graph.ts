/**
 * The version graph of one document.
 *
 * Every saved version points at its parent. A merge has two parents: the
 * main document and the draft merged into it. The main document is one
 * line; each draft is a line that starts from a main-document version.
 */

export interface Version {
  id: string;
  /** One parent, or two for a merge (main first, then the draft). None for the first version. */
  parents: string[];
  /** 'main', or the id of the draft the version was saved in. */
  line: string;
  authorId: string;
  note: string;
  /** ISO timestamp. */
  createdAt: string;
}

export class Graph {
  private readonly byId: Map<string, Version>;

  constructor(readonly versions: Version[]) {
    this.byId = new Map(versions.map((v) => [v.id, v]));
    for (const v of versions) {
      for (const p of v.parents) if (!this.byId.has(p)) throw new Error(`Version ${v.id} has an unknown parent ${p}`);
    }
  }

  get(id: string): Version {
    const v = this.byId.get(id);
    if (!v) throw new Error(`Unknown version ${id}`);
    return v;
  }

  /** The version itself and everything before it. */
  ancestors(id: string): Set<string> {
    const seen = new Set<string>();
    const stack = [id];
    while (stack.length) {
      const v = stack.pop()!;
      if (seen.has(v)) continue;
      seen.add(v);
      stack.push(...this.get(v).parents);
    }
    return seen;
  }

  /**
   * The newest version both `a` and `b` come from: what a three-way merge of
   * the two compares against. Null if they share no history.
   */
  mergeBase(a: string, b: string): string | null {
    const fromA = this.ancestors(a);
    const common = [...this.ancestors(b)].filter((id) => fromA.has(id));
    // Keep only common ancestors that no other common ancestor descends from.
    const lowest = common.filter((c) => !common.some((other) => other !== c && this.ancestors(other).has(c)));
    if (!lowest.length) return null;
    lowest.sort((x, y) => this.get(y).createdAt.localeCompare(this.get(x).createdAt));
    return lowest[0];
  }

  /** True if `ancestor` is `id` or comes before it. */
  isAncestor(ancestor: string, id: string): boolean {
    return this.ancestors(id).has(ancestor);
  }
}

export interface GraphRow {
  version: Version;
  /** Column: 0 is the main document, then one per draft, in order of appearance. */
  lane: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  fromLane: number;
  toLane: number;
}

/**
 * Rows and edges for drawing the graph, newest version first. The main
 * document keeps lane 0, so it always reads as the straight line.
 *
 * Each draft gets a lane from where it started until it's merged. A merged
 * draft's lane is free again, so a later draft reuses it instead of pushing
 * the graph wider; drafts that are open at the same time never share one.
 */
export function layout(graph: Graph): { rows: GraphRow[]; edges: GraphEdge[]; lanes: number } {
  const ordered = [...graph.versions].sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  const oldestFirst = [...ordered].reverse();

  // When each draft line starts (the version it branched from) and ends (its first merge), as ISO times.
  const spans = new Map<string, { start: string; end: string | null }>();
  for (const v of oldestFirst) {
    if (v.line === 'main' || spans.has(v.line)) continue;
    const fork = v.parents.map((p) => graph.get(p)).find((p) => p.line !== v.line);
    spans.set(v.line, { start: fork?.createdAt ?? v.createdAt, end: null });
  }
  for (const v of oldestFirst) {
    for (const p of v.parents) {
      const line = graph.get(p).line;
      const span = spans.get(line);
      if (span && line !== v.line && span.end === null) span.end = v.createdAt;
    }
  }

  const laneOf = new Map<string, number>([['main', 0]]);
  const laneFreeFrom: (string | null)[] = []; // index 0 is lane 1; null while the draft is still open
  for (const [line, span] of spans) {
    let free = laneFreeFrom.findIndex((end) => end !== null && end <= span.start);
    if (free === -1) free = laneFreeFrom.push(null) - 1;
    laneFreeFrom[free] = span.end;
    laneOf.set(line, free + 1);
  }

  const rows = ordered.map((version) => ({ version, lane: laneOf.get(version.line)! }));
  const lane = new Map(rows.map((r) => [r.version.id, r.lane]));
  const edges = ordered.flatMap((v) =>
    v.parents.map((p) => ({ from: p, to: v.id, fromLane: lane.get(p)!, toLane: lane.get(v.id)! })),
  );
  return { rows, edges, lanes: laneFreeFrom.length + 1 };
}
