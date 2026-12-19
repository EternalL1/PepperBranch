import type { GraphEdge, GraphRow } from './graph';

/*
 * The graph's lines, cut into one piece per row, so each row can draw its own
 * part and the lines stay joined however tall the rows are (a card that
 * opens just stretches its pieces). Rows are newest first; every edge runs
 * from an older row (the parent, lower down) up to a newer one.
 */
export type RailKind =
  /** From the row's top edge down to its node. */
  | 'top'
  /** From the node down to the row's bottom edge. */
  | 'bottom'
  /** Straight through the row. */
  | 'full'
  /** A draft starting: curves up out of the node at `lane` into `toLane`, then runs to the top edge. */
  | 'leave'
  /** A merge: comes up from the bottom edge in `lane` and curves into the node at `toLane`. */
  | 'join';

export interface Rail {
  kind: RailKind;
  lane: number;
  toLane?: number;
  /** Whose line it is ('main', or a draft), for its colour. */
  line: string;
}

export function rails(rows: GraphRow[], edges: GraphEdge[]): Rail[][] {
  const index = new Map(rows.map((r, i) => [r.version.id, i]));
  const out: Rail[][] = rows.map(() => []);
  for (const e of edges) {
    const below = index.get(e.from)!;
    const above = index.get(e.to)!;
    const child = rows[above].version;
    const parent = rows[below].version;
    const through = (lane: number, line: string) => {
      for (let i = above + 1; i < below; i++) out[i].push({ kind: 'full', lane, line });
    };
    if (e.fromLane === e.toLane) {
      out[below].push({ kind: 'top', lane: e.fromLane, line: child.line });
      through(e.fromLane, child.line);
      out[above].push({ kind: 'bottom', lane: e.toLane, line: child.line });
    } else if (e.toLane === 0) {
      // Merged into the main document: the draft's own lane runs up to the merge, then turns in.
      out[below].push({ kind: 'top', lane: e.fromLane, line: parent.line });
      through(e.fromLane, parent.line);
      out[above].push({ kind: 'join', lane: e.fromLane, toLane: 0, line: parent.line });
    } else {
      // A draft starting from an older version: it turns out at the start, then runs up its lane.
      out[below].push({ kind: 'leave', lane: e.fromLane, toLane: e.toLane, line: child.line });
      through(e.toLane, child.line);
      out[above].push({ kind: 'bottom', lane: e.toLane, line: child.line });
    }
  }
  return out;
}
