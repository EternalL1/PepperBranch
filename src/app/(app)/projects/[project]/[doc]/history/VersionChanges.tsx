'use client';

import { type MouseEvent, useEffect, useMemo, useState } from 'react';
import type { Comparison } from '@/lib/history';
import { DocDiff, Runs } from '../DocDiff';
import { SheetChanges, SheetTables } from '../SheetTables';
import { COMPARING } from '../WordDiff';
import { OpeningDocument, WordPages, WordWait } from '../WordPages';

/** A side's heading: what it is, and which version. `name` is the version in a sentence. */
type Heading = { title: string; meta: string; name: string };
export type Headings = { before: Heading; after: Heading };

/** When the loading card starts to fade in (.upload-card in app.css), in ms. */
const CARD_SHOWS = 300;

/**
 * One version beside another, drawn the way a draft's review draws them: the
 * two real pages with the changes marked, or a spreadsheet's table. Loaded
 * when you open it, as it needs both versions' whole text. The first version
 * has nothing before it, so it's just its pages.
 */
export function VersionChanges({
  load,
  src,
  kind,
  headings,
}: {
  load: (signal: AbortSignal) => Promise<Comparison | { error: string }>;
  src: (version: string) => string;
  /** What's coming, for the card shown meanwhile. */
  kind: 'first' | 'sheet' | 'pages';
  headings: (found: Comparison) => Headings;
}) {
  const [found, setFound] = useState<Comparison | { error: string }>();
  const [tries, setTries] = useState(0);
  // The loading card was already on screen: the pages' own one, next, carries on from it rather than fading in again.
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    const stop = new AbortController();
    const began = performance.now();
    load(stop.signal).then((c) => {
      if (stop.signal.aborted) return;
      setWaited(performance.now() - began > CARD_SHOWS);
      setFound(c);
    });
    return () => stop.abort();
    // `load` is a new function each render; the parent's key changes when what to load does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tries]);

  // Kept while the list around it changes (pointing at a card redraws it): a long paper takes a while to compare.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shown = useMemo(() => found && !('error' in found) && <Shown found={found} src={src} {...headings(found)} />, [found]);

  if (!found) {
    return kind === 'first' ? <OpeningDocument /> : <WordWait title="Comparing the versions" steps={kind === 'sheet' ? COMPARING.slice(0, 1) : COMPARING} at={0} />;
  }
  if (!('error' in found)) {
    return (
      <>
        {waited && <span className="waited" hidden />}
        {shown}
      </>
    );
  }
  function again(e: MouseEvent<HTMLButtonElement>) {
    // The button goes away: stay in the card.
    e.currentTarget.closest<HTMLElement>('.vbody')?.focus();
    setFound(undefined);
    setTries((n) => n + 1);
  }
  return (
    <div className="vnote" role="alert">
      <p className="m-0">{found.error}</p>
      <button className="btn small" type="button" onClick={again}>
        Try again
      </button>
    </div>
  );
}

function Shown({ found, src, before, after }: { found: Comparison; src: (version: string) => string } & Headings) {
  if (found.kind === 'first') {
    const { doc, file } = found.after;
    if (found.sheet) {
      return (
        <div className="vsheet">
          <SheetTables doc={doc} label={after.name} />
        </div>
      );
    }
    const text = (
      <article className="sheet" aria-label={after.name}>
        {doc.map((b) => (b.type === 'heading' ? <h3 key={b.id}><Runs runs={b.runs} /></h3> : <p key={b.id} className="read"><Runs runs={b.runs} /></p>))}
      </article>
    );
    return <div className="vpages">{file ? <WordPages src={src(file)} label={after.name} fallback={text} /> : text}</div>;
  }
  if (found.kind === 'sheet') {
    // A formula's result can change with nobody editing anything (RAND, TODAY): those still show, in grey.
    const results = found.diff.sheets.some((s) => s.rows.some((r) => r.cells.some((c) => c.kind === 'result')));
    if (!found.diff.changes && !results) return <p className="vnote meta m-0">The cells are the same in both.</p>;
    return <SheetChanges atChange diff={found.diff} before={before.name} after={after.name} />;
  }
  if (!found.diff.changes) return <p className="vnote meta m-0">The text is the same in both.</p>;
  const { before: b, after: a } = found;
  return <DocDiff atChange diff={found.diff} before={before} after={after} files={b.file && a.file ? { before: { src: src(b.file), doc: b.doc }, after: { src: src(a.file), doc: a.doc } } : undefined} />;
}
