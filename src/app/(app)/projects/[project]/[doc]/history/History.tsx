'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast, toastProblem } from '@/components/app/Toaster';
import { useBusy } from '@/components/app/BusyScreen';
import { colour, practiceSections, type HistoryEntry } from '@/lib/demo';
import { lcs } from '@/lib/versioning/diff';
import { Graph, layout } from '@/lib/versioning/graph';
import { rails, type Rail } from '@/lib/versioning/rails';
import { attempt } from '@/lib/attempt';
import { restoreVersion } from './actions';
import '../document.css';

/*
 * Every version as a card beside the graph: the main document is the dark
 * line, and each draft leaves it in its author's colour and comes back where
 * it was merged. The graph is worked out from each version's parents
 * (lib/versioning), not drawn by hand. Picking a card opens its changes and,
 * for an older main version, Compare and Restore. With `live` the versions
 * come from the database and Restore saves; without it they're the sample's.
 */
const LANE = 30; // between lanes
const PAD = 22; // from the edge to lane 0
const NODE_Y = 58; // the node's centre, from the top of its row: level with the card's title
const DAY_H = 34; // a day label above a card pushes its node down by this much
const CURVE = 40; // how tall a branch's turn is: tall enough to read as one smooth bend
const x = (lane: number) => PAD + lane * LANE;

export function History({ entries, live }: { entries: HistoryEntry[]; live?: { canRestore: boolean } }) {
  const graph = useMemo(() => {
    const g = new Graph(entries.map((e) => ({ id: e.id, parents: e.parents, line: e.line, authorId: e.by.name, note: e.message, createdAt: e.createdAt })));
    const { rows, edges, lanes } = layout(g);
    return { rows, lanes, rails: rails(rows, edges) };
  }, [entries]);
  const byId = new Map(entries.map((e) => [e.id, e]));
  // Each line's colour is its author's; a draft is open until a main version takes it as a parent.
  const owner = new Map(entries.filter((e) => !e.main).map((e) => [e.line, e.by]));
  const merged = new Set(entries.filter((e) => e.main).flatMap((e) => e.parents.map((p) => byId.get(p)!.line)));
  // The newest main version; a draft may have saved something since.
  const current = graph.rows.find((r) => r.version.line === 'main')!.version.id;
  const width = PAD * 2 + (graph.lanes - 1) * LANE;
  const counts = new Map(entries.map((e) => [e.id, e.sheet ? changeCounts(e.changes) : wordCounts(e.changes)]));
  const biggest = Math.max(...[...counts.values()].map((c) => c.added + c.removed), 1);
  const days = dayLabels(graph.rows.map((r) => byId.get(r.version.id)!.when));

  // The open card, if any: the current version's to start with.
  const [id, setId] = useState<string | null>(current);
  const [hovered, setHovered] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [comparing, setComparing] = useState(false);
  const { busy: restoring, run, screen } = useBusy();
  const router = useRouter();

  function restore(e: HistoryEntry) {
    if (!live) {
      setAsking(false);
      toast(`Restored ${e.id} as the newest version`);
      return;
    }
    run({ title: `Restoring ${e.label ?? 'this version'}`, steps: ['Making it the newest version of the main document'] }, async () => {
      const result = await attempt(() => restoreVersion(e.id), (error) => ({ error }));
      setAsking(false);
      if ('error' in result) {
        toastProblem(result.error);
        return;
      }
      toast(`Restored ${e.label ?? 'that version'} as version ${result.number}`);
      router.refresh();
    });
  }

  // The branch a version belongs to, or for a merge the draft it brought in. Pointing at a card
  // lights that branch up and dims the others; with no pointer, the selected card's branch stays lit.
  const linesOf = (versionId: string) => {
    const e = byId.get(versionId)!;
    return new Set(e.main ? e.parents.map((p) => byId.get(p)!.line).filter((l) => l !== 'main') : [e.line]);
  };
  const lit = hovered ?? id;
  const focus = lit ? linesOf(lit) : new Set<string>();
  const dim = (line: string) => focus.size > 0 && line !== 'main' && !focus.has(line);

  /** Opens a card, or closes it if it's the open one. */
  function pick(next: string) {
    setId((open) => (open === next ? null : next));
    setAsking(false);
    setComparing(false);
  }

  return (
    <ol className="timeline" inert={restoring} style={{ '--rail': `${width}px` } as React.CSSProperties} onPointerLeave={() => setHovered(null)}>
      {/* A portal: it draws over the page, not in this list. */}
      {screen}
      {graph.rows.map((row, i) => {
        const e = byId.get(row.version.id)!;
        const selected = e.id === id;
        const open = !e.main && !merged.has(e.line);
        const tag = e.id === current ? 'Current main' : e.main ? null : `${e.by.name}’s draft${open ? ', not merged yet' : ''}`;
        const { added, removed } = counts.get(e.id)!;
        const nodeY = NODE_Y + (days[i] ? DAY_H : 0);
        return (
          <li
            key={e.id}
            className="vrow"
            style={{ '--i': Math.min(i, 8) } as React.CSSProperties}
            onPointerEnter={(ev) => ev.pointerType === 'mouse' && setHovered(e.id)}
          >
            <div className="rail" aria-hidden="true">
              <svg width="100%" height="100%">
                {graph.rails[i].map((r, k) => (
                  <RailPath
                    key={k}
                    rail={r}
                    width={width}
                    nodeY={nodeY}
                    className={`${r.line === 'main' ? 'main' : colour(owner.get(r.line)!)}${dim(r.line) ? ' dim' : ''}${focus.has(r.line) ? ' lit' : ''}`}
                  />
                ))}
              </svg>
              <span
                className={['node av', e.main && 'is-main', open && 'open', selected && 'on', dim(e.line) && 'dim', colour(e.by)].filter(Boolean).join(' ')}
                style={{ left: `${(x(row.lane) / width) * 100}%`, top: nodeY }}
              >
                {e.by.name[0]}
              </span>
            </div>

            {days[i] && <p className="day">{days[i]}</p>}
            <article
              className={`card vcard ${colour(e.by)}`}
              data-selected={selected || undefined}
              onKeyDown={(ev) => {
                // Escape closes an open card, and leaves you on its header.
                if (ev.key !== 'Escape' || !selected) return;
                pick(e.id);
                ev.currentTarget.querySelector<HTMLButtonElement>('.vhead')?.focus();
              }}
            >
              <button className="vhead" type="button" aria-expanded={selected} aria-controls={`v-${e.id}`} onClick={() => pick(e.id)}>
                <span className="vtop">
                  <span className="chip">{e.main ? (e.label ?? e.id) : 'Draft'}</span>
                  {tag && <span className={`chip${e.id === current ? ' now' : ' by'}`}>{tag}</span>}
                  <span className="when">{e.when}</span>
                </span>
                <span className="msg">{e.message}</span>
                <span className="vmeta">
                  <span>{e.by.name}</span>
                  <span className="stats" aria-label={e.sheet ? `${added} added or edited, ${removed} removed or replaced` : `${added} words added, ${removed} removed`}>
                    <span className="bar" aria-hidden="true">
                      <i className="add" style={{ width: `${(added / biggest) * 100}%` }} />
                      <i className="rem" style={{ width: `${(removed / biggest) * 100}%` }} />
                    </span>
                    <span className="plus">+{added}</span> <span className="minus">−{removed}</span> <span>{e.sheet ? 'changes' : 'words'}</span>
                  </span>
                </span>
              </button>

              {/* Always in the page, so opening can be animated; closed, it's inert and takes no space. */}
              <div className="vbody-wrap" data-open={selected || undefined} inert={!selected}>
                <div className="vbody-clip">
                  <div className="vbody" id={`v-${e.id}`}>
                    {e.changes.map(([before, after], k) => (
                      <div className="change" key={k}>
                        {before && (
                          <p className="doc">
                            <del>{before}</del>
                          </p>
                        )}
                        {after && (
                          <p className="doc">
                            <ins className="author-ins">{after}</ins>
                          </p>
                        )}
                      </div>
                    ))}
                    {e.changes.length === 0 && <p className="change meta m-0">{e.sheet ? 'No changes to the cells.' : 'No changes to the text.'}</p>}
                    {selected && comparing && e.compare && <CompareLive id={`compare-${e.id}`} rows={e.compare} />}
                    {selected && comparing && !e.compare && e.text && byId.get(current)!.text && <Compare id={`compare-${e.id}`} then={e.text} now={byId.get(current)!.text!} />}
                    <div className="vfoot">
                      {e.id === current ? (
                        <p className="meta m-0">This is the current main document.</p>
                      ) : !e.main ? (
                        <p className="meta m-0">Saved in {e.by.name}’s draft. Drafts reach the main document by merging, so there’s nothing to restore.</p>
                      ) : selected && asking ? (
                        <>
                          <p className="m-0 flex-1">This adds the old version as a new one. Nothing gets deleted.</p>
                          <div className="btn-row">
                            <button className="btn quiet small" type="button" onClick={() => setAsking(false)}>
                              Cancel
                            </button>
                            <button className="btn primary small" type="button" disabled={restoring} onClick={() => restore(e)}>
                              {restoring ? 'Restoring…' : 'Restore'}
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="btn-row ml-auto">
                          {live && !live.canRestore && <p className="meta m-0">Only the project owner can restore versions.</p>}
                          {(e.text || e.compare) && (
                            <button className="btn small" type="button" aria-expanded={selected && comparing} aria-controls={`compare-${e.id}`} onClick={() => setComparing((v) => !v)}>
                              {selected && comparing ? 'Hide the comparison' : 'Compare with current'}
                            </button>
                          )}
                          {(!live || live.canRestore) && (
                            <button className="btn small" type="button" onClick={() => setAsking(true)}>
                              Restore version
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </li>
        );
      })}
    </ol>
  );
}

/** The day over its first version: each version's own "Today, 2:10 PM" or "Yesterday", without the time. */
function dayLabels(whens: string[]): (string | null)[] {
  const days = whens.map((w) => w.replace(/^Today.*/, 'Today'));
  return days.map((d, i) => (d === days[i - 1] ? null : d));
}

/**
 * One row's piece of a line. Across, everything is a percentage of the rail,
 * so a narrower rail (on phones) just squeezes the graph; a turn is its own
 * stretched SVG whose stroke keeps its width. Down, lengths are in pixels and
 * anything past the row's edge is clipped by the row's own SVG.
 */
function RailPath({ rail: r, width, nodeY: NODE_Y, className }: { rail: Rail; width: number; nodeY: number; className: string }) {
  const pct = (lane: number) => (x(lane) / width) * 100;
  const a = pct(r.lane);
  const b = pct(r.toLane ?? r.lane);
  // A turn from lane a (bottom) to lane b (top), drawn in a 1×1 box stretched between them.
  const turn = (top: number) => (
    <svg x={`${Math.min(a, b)}%`} width={`${Math.abs(b - a)}%`} y={top} height={CURVE} viewBox="0 0 1 1" preserveAspectRatio="none" overflow="visible">
      <path d={a < b ? 'M0 1C0 .5 1 .5 1 0' : 'M1 1C1 .5 0 .5 0 0'} vectorEffect="non-scaling-stroke" />
    </svg>
  );
  return (
    <g className={className}>
      {r.kind === 'top' && <line x1={`${a}%`} x2={`${a}%`} y1={0} y2={NODE_Y} />}
      {r.kind === 'bottom' && <line x1={`${a}%`} x2={`${a}%`} y1={NODE_Y} y2="100%" />}
      {r.kind === 'full' && <line x1={`${a}%`} x2={`${a}%`} y1={0} y2="100%" />}
      {r.kind === 'leave' && (
        <>
          {turn(NODE_Y - CURVE)}
          <line x1={`${b}%`} x2={`${b}%`} y1={NODE_Y - CURVE} y2={0} />
        </>
      )}
      {r.kind === 'join' && (
        <>
          <line x1={`${a}%`} x2={`${a}%`} y1="100%" y2={NODE_Y + CURVE} />
          {turn(NODE_Y)}
        </>
      )}
    </g>
  );
}

/**
 * Words added and removed across a version's changes: the words both sides
 * share (in order) stay, the rest were added or removed. Uses the pure `lcs`,
 * not the diff library, which reads the clock and so can't run in a prerender.
 */
function wordCounts(changes: HistoryEntry['changes']) {
  let added = 0;
  let removed = 0;
  for (const [before, after] of changes) {
    const a = before.split(/\s+/).filter(Boolean);
    const b = after.split(/\s+/).filter(Boolean);
    const kept = lcs(a, b).length;
    added += b.length - kept;
    removed += a.length - kept;
  }
  return { added, removed };
}

/** A spreadsheet's changes: how many have something new, and how many replaced or removed something. */
function changeCounts(changes: HistoryEntry['changes']) {
  return { added: changes.filter(([, after]) => after).length, removed: changes.filter(([before]) => before).length };
}

/** The whole document then and now, section by section, so you know what a restore would change. */
function Compare({ id, then, now }: { id: string; then: string[]; now: string[] }) {
  return (
    <dl className="compare" id={id}>
      {practiceSections.map((heading, i) => (
        <div key={heading}>
          <dt>{heading}</dt>
          {then[i] === now[i] ? (
            <dd className="meta">The same in both.</dd>
          ) : (
            <>
              <dd>
                <span className="when">Then</span>
                <p className="doc">{then[i]}</p>
              </dd>
              <dd>
                <span className="when">Now</span>
                <p className="doc">{now[i]}</p>
              </dd>
            </>
          )}
        </div>
      ))}
    </dl>
  );
}

/** A real version against the current one: only the paragraphs that differ. */
function CompareLive({ id, rows }: { id: string; rows: NonNullable<HistoryEntry['compare']> }) {
  if (!rows.length) {
    return (
      <div className="compare" id={id}>
        <p className="meta m-0">It’s the same as the current version.</p>
      </div>
    );
  }
  return (
    <dl className="compare" id={id}>
      {rows.map((r, i) => (
        <div key={i}>
          <dt>{r.then && r.now ? 'Changed since' : r.then ? 'Removed since' : 'Added since'}</dt>
          <dd>
            <span className="when">Then</span>
            <p className="doc">{r.then || <span className="meta">Not there yet</span>}</p>
          </dd>
          <dd>
            <span className="when">Now</span>
            <p className="doc">{r.now || <span className="meta">Removed</span>}</p>
          </dd>
        </div>
      ))}
    </dl>
  );
}
