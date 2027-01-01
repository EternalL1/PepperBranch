'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Said, SaidMark, useSaid } from '@/components/app/Said';
import { useBusy } from '@/components/app/BusyScreen';
import { colour, practiceFile, practiceSide, type HistoryEntry } from '@/lib/demo';
import { type ComparedSide, type Comparison, compareVersions } from '@/lib/history';
import { lcs } from '@/lib/versioning/diff';
import { Graph, layout } from '@/lib/versioning/graph';
import { rails, type Rail } from '@/lib/versioning/rails';
import { attempt } from '@/lib/attempt';
import { restoreVersion } from './actions';
import { type Headings, VersionChanges } from './VersionChanges';
import '../document.css';

/*
 * Every version as a card beside the graph: the main document is the dark
 * line, and each draft leaves it in its author's colour and comes back where
 * it was merged. The graph is worked out from each version's parents
 * (lib/versioning), not drawn by hand. Picking a card shows its pages before
 * and after (VersionChanges) and, for an older main version, Compare and Restore. With `live` the versions
 * come from the database and Restore saves; without it they're the sample's.
 */
const LANE = 30; // between lanes
const PAD = 22; // from the edge to lane 0
const NODE_Y = 58; // the node's centre, from the top of its row: level with the card's title
const DAY_H = 34; // a day label above a card pushes its node down by this much
const CURVE = 40; // how tall a branch's turn is: tall enough to read as one smooth bend
const x = (lane: number) => PAD + lane * LANE;

export function History({ entries, live }: { entries: HistoryEntry[]; live?: { project: string; document: string; canRestore: boolean } }) {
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
  const counts = new Map(entries.map((e) => [e.id, e.cells !== undefined ? changeCounts(e.changes) : wordCounts(e.changes)]));
  const biggest = Math.max(...[...counts.values()].map((c) => c.added + c.removed), 1);
  const days = dayLabels(graph.rows.map((r) => byId.get(r.version.id)!.when));

  // The open card, if any. None to start with: the list is the overview, and the pages take most of the screen.
  const [id, setId] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [comparing, setComparing] = useState(false);
  const { busy: restoring, run, screen } = useBusy();
  const router = useRouter();
  // The version a restore made: its card says so once the list has it. In the practice project, the one you picked.
  const [restored, setRestored] = useSaid();
  const [problem, setProblem] = useState('');
  const isRestored = (e: HistoryEntry) => restored !== null && (live ? e.main && e.label === restored : e.id === restored);
  const arrived = !!live && entries.some(isRestored);
  useEffect(() => {
    if (arrived) window.scrollTo({ top: 0 });
  }, [arrived]);

  function restore(e: HistoryEntry) {
    if (!live) {
      setAsking(false);
      setRestored(e.id);
      return;
    }
    run({ title: `Restoring ${e.label ?? 'this version'}`, steps: ['Making it the newest version of the main document'] }, async () => {
      const result = await attempt(() => restoreVersion(e.id), (error) => ({ error }));
      if ('error' in result) return setProblem(result.error);
      // Closed, so the list shows its new top: the version just made.
      setId(null);
      setAsking(false);
      setRestored(`v${result.number}`);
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

  /** What a version changed or, with `now`, how the current version differs from it. */
  const compare = (e: HistoryEntry, now: boolean, signal: AbortSignal): Promise<Comparison | { error: string }> => {
    if (live) {
      const from = `/projects/${live.project}/${live.document}/history/compare?version=${e.id}${now ? '&against=current' : ''}`;
      const work = () => fetch(from, { signal }).then((r) => r.json() as Promise<Comparison | { error: string }>);
      // Stopped because you opened another one: nobody is waiting for this answer.
      return attempt(() => work().catch((e) => (signal.aborted ? { error: '' } : Promise.reject(e))), (error) => ({ error }));
    }
    const [a, b] = now ? [e.id, current] : [e.parents[0], e.id];
    return Promise.resolve(compareVersions(a ? practiceSide(a) : undefined, practiceSide(b), false));
  };
  // By what was loaded, not by this list: someone may have merged a newer version since, and the one before may not be on the page.
  const headings = (e: HistoryEntry, now: boolean, found: Comparison): Headings => {
    const nameOf = (side: Pick<ComparedSide, 'number'>) => (side.number ? `Version ${side.number}` : `${e.by.name}’s draft`);
    const after = nameOf(found.after);
    if (now && found.kind !== 'first') {
      const before = nameOf(found.before);
      return { before: { title: before, meta: e.when, name: before }, after: { title: 'Now', meta: `${after}, the current one`, name: `${after}, the current one` } };
    }
    const before = found.kind !== 'first' && found.before.number ? nameOf(found.before) : 'the save before';
    return { before: { title: 'Before', meta: before, name: before }, after: { title: 'After', meta: after, name: after } };
  };

  // An opened card goes to the top of the screen, so its pages fit under it. At once: closing the one above already moved it.
  useLayoutEffect(() => {
    const card = id && list.current?.querySelector('.vcard[data-selected]');
    if (!card) return;
    // Still rising into place, just after the page opened: measured there, it would land a little too high.
    for (const a of card.getAnimations()) a.finish();
    card.scrollIntoView({ block: 'start' });
  }, [id]);

  // Escape closes the open card, and leaves you on its header. Listened for on the page: a click in the
  // pages, or on a button in Safari, leaves the focus nowhere.
  useEffect(() => {
    if (!id) return;
    const onKey = (ev: KeyboardEvent) => {
      const card = list.current?.querySelector('.vcard[data-selected]');
      const on = document.activeElement;
      if (ev.key !== 'Escape' || ev.defaultPrevented || !card || (on && on !== document.body && !card.contains(on))) return;
      setId(null);
      setAsking(false);
      setComparing(false);
      card.querySelector<HTMLButtonElement>('.vhead')?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [id]);

  /** Opens a card, or closes it if it's the open one. */
  function pick(next: string) {
    setId((open) => (open === next ? null : next));
    setRestored(null);
    setProblem('');
    setAsking(false);
    setComparing(false);
  }

  /** Asks before restoring, or stops asking. The button pressed goes away, so the focus stays in the card. */
  function ask(ev: React.MouseEvent<HTMLButtonElement>, sure: boolean) {
    ev.currentTarget.closest<HTMLElement>('.vbody')?.focus({ preventScroll: true });
    setProblem('');
    setAsking(sure);
  }

  return (
    <>
      <span className="sr-only" role="status">
        {arrived && `Restored as version ${restored!.slice(1)}`}
      </span>
      <ol ref={list} className="timeline" inert={restoring} style={{ '--rail': `${width}px` } as React.CSSProperties} onPointerLeave={() => setHovered(null)}>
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
              <article className={`card vcard ${colour(e.by)}`} data-selected={selected || undefined}>
                <button className="vhead" type="button" data-version={e.id} aria-expanded={selected} aria-controls={selected ? `v-${e.id}` : undefined} onClick={() => pick(e.id)}>
                  <span className="vtop">
                    <span className="chip">{e.main ? (e.label ?? e.id) : 'Draft'}</span>
                    {tag && <span className={`chip${e.id === current ? ' now' : ' by'}`}>{tag}</span>}
                    {!!live && isRestored(e) && <SaidMark>Just restored</SaidMark>}
                    <span className="when">{e.when}</span>
                  </span>
                  <span className="msg">{e.message}</span>
                  <span className="vmeta">
                    <span>{e.by.name}</span>
                    <span className="stats">
                      <span className="bar" aria-hidden="true">
                        <i className="add" style={{ width: barWidth(added, biggest) }} />
                        <i className="rem" style={{ width: barWidth(removed, biggest) }} />
                      </span>
                      {e.cells === undefined ? inWords(added, removed) : `${e.cells.toLocaleString('en-US')} ${e.first ? 'sheet' : 'change'}${e.cells === 1 ? '' : 's'}`}
                    </span>
                    <span className="see">
                      {selected ? 'Close' : e.first ? 'See the document' : 'See what changed'}
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </span>
                  </span>
                </button>

                {selected && (
                  <div className="vbody" id={`v-${e.id}`} tabIndex={-1}>
                    <VersionChanges
                      key={comparing ? current : 'before'}
                      load={(signal) => compare(e, comparing, signal)}
                      src={(v) => (live ? `/projects/${live.project}/${live.document}/download?version=${v}` : practiceFile(v))}
                      kind={e.first && !comparing ? 'first' : e.cells !== undefined ? 'sheet' : 'pages'}
                      headings={(found) => headings(e, comparing, found)}
                    />
                    <div className="vfoot">
                      {e.id === current ? (
                        <p className="meta m-0">This is the current main document.</p>
                      ) : !e.main ? (
                        <p className="meta m-0">Saved in {e.by.name}’s draft. Drafts reach the main document by merging, so there’s nothing to restore.</p>
                      ) : asking ? (
                        <>
                          {problem ? (
                            <p className="alert flex-1" role="alert">
                              {problem}
                            </p>
                          ) : (
                            <p className="m-0 flex-1">This adds the old version as a new one. Nothing gets deleted.</p>
                          )}
                          <div className="btn-row">
                            <button className="btn quiet small" type="button" onClick={(ev) => ask(ev, false)}>
                              Cancel
                            </button>
                            <button className="btn primary small" type="button" disabled={restoring} onClick={() => restore(e)}>
                              {restoring ? 'Restoring…' : 'Restore'}
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="btn-row ml-auto">
                          {!live && isRestored(e) && <Said>{`Restored ${e.id} as the newest version`}</Said>}
                          {live && !live.canRestore && <p className="meta m-0">Only the project owner can restore versions.</p>}
                          <button className="btn small" type="button" onClick={() => setComparing((v) => !v)}>
                            {!comparing ? 'Compare with current' : e.first ? 'See the document' : 'See what changed'}
                          </button>
                          {(!live || live.canRestore) && (
                            <button className="btn small" type="button" onClick={(ev) => ask(ev, true)}>
                              Restore version
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </article>
            </li>
          );
        })}
      </ol>
    </>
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

/** A small change next to a big one still shows as a dot. */
const barWidth = (n: number, biggest: number) => (n ? `max(4px, ${(n / biggest) * 100}%)` : 0);

/** "6 words added, 3 removed" */
function inWords(added: number, removed: number) {
  const words = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'word' : 'words'}`;
  if (added && removed) return `${words(added)} added, ${removed.toLocaleString('en-US')} removed`;
  if (added || removed) return `${words(added || removed)} ${added ? 'added' : 'removed'}`;
  return 'No words changed';
}

/** For the bar of a spreadsheet's card: how many changes have something new, and how many replaced or removed something. */
function changeCounts(changes: HistoryEntry['changes']) {
  return { added: changes.filter(([, after]) => after).length, removed: changes.filter(([before]) => before).length };
}
