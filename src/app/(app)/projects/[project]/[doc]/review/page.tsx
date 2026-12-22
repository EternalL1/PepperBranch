import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Orchid } from '@/components/Orchid';
import { DocHeader } from '@/components/app/DocHeader';
import { HeadSkeleton } from '@/components/app/Skeleton';
import { colour, surveyDraft, surveyHistory } from '@/lib/demo';
import { wordDiff } from '@/lib/versioning/diff';
import { documentParams, loadDocument, type DocParams } from '../load';
import { ConflictPill } from './ConflictPill';

export const generateStaticParams = documentParams;
export const metadata: Metadata = { title: 'Review your changes · vDocs' };

/**
 * Each section of the draft against the version it started from. A section
 * conflicts when main changed it too since then. Demo data: Ben's draft, with
 * Ana's merge (v2) as what changed on main.
 */
function reviewRows() {
  const start = surveyHistory.find((e) => e.main && e.id === `v${surveyDraft.startedFrom.version}`)!;
  const upstream = surveyHistory.find((e) => e.id === 'v2')!;
  return surveyDraft.sections.map((s, i) => {
    const before = start.text![i];
    const changed = s.text !== before;
    return { ...s, before, parts: changed ? wordDiff(before, s.text) : null, conflictWith: changed && upstream.text![i] !== before ? upstream.by : null, conflictWhen: upstream.when, conflictText: upstream.text![i] };
  });
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Your draft against the version it started from, side by side (design/review.html). */
export default function ReviewPage({ params }: DocParams) {
  const load = loadDocument(params);
  const rows = reviewRows();
  const changed = rows.filter((r) => r.parts).length;
  const conflicts = rows.filter((r) => r.conflictWith).map((r) => `conflict-${r.id}`);
  return (
    <>
      <DocHeader load={load} current="draft" />
      <main className="wide">
        <Suspense fallback={<HeadSkeleton />}>
          <ReviewHead load={load} changed={changed} conflicts={conflicts.length} />
        </Suspense>
        <ReviewDiff rows={rows} />
        <ConflictPill ids={conflicts} />
      </main>
    </>
  );
}

/** The heading and its actions: the only part whose links need the address. */
async function ReviewHead({ load, changed, conflicts }: { load: ReturnType<typeof loadDocument>; changed: number; conflicts: number }) {
  const { base } = await load;
  return (
    <div className="page-head">
      <div>
        <h1>Review your changes</h1>
        <p className="lede">
          You changed {plural(changed, 'paragraph')}.{' '}
          {conflicts === 0 ? 'None of them conflict with the main document.' : `${conflicts === changed && conflicts > 1 ? 'All' : conflicts} of them ${conflicts === 1 ? 'conflicts' : 'conflict'} with the main document.`}
        </p>
      </div>
      <div className="actions">
        <Link className="btn" href={base}>
          Keep writing
        </Link>
        {conflicts > 0 ? (
          <Link className="btn primary" href={`${base}/conflict`}>
            Resolve {plural(conflicts, 'conflict')}
          </Link>
        ) : (
          <Link className="btn primary" href={`${base}/submit`}>
            Submit for review
          </Link>
        )}
      </div>
    </div>
  );
}

/** The changes side by side: removed words struck through on the left, added words in your colour on the right. */
function ReviewDiff({ rows }: { rows: ReturnType<typeof reviewRows> }) {
  return (
    <section className={`card diff ${colour(surveyDraft.by)}`} aria-label="Changes side by side">
      <div className="diff-cols">
        <div>
          <strong>Before</strong>
          <span className="meta">The version your draft started from</span>
        </div>
        <div>
          <strong>Your draft</strong>
          <span className="meta">{surveyDraft.versions[0].note}, {surveyDraft.versions[0].when.replace(/^Today/, 'today')}</span>
        </div>
      </div>

      {rows.map((r) => (
        <div key={r.id}>
          <h2 className="diff-sec">{r.heading}</h2>
          {r.parts ? (
            <div className="diff-row">
              <div>
                <span className="sign" aria-hidden="true">
                  −
                </span>
                <p className="doc">{r.parts.map((p, i) => (p.op === 'del' ? <del key={i}>{p.text}</del> : p.op === 'same' ? p.text : null))}</p>
              </div>
              <div>
                <span className="sign" aria-hidden="true">
                  +
                </span>
                <p className="doc">
                  {r.parts.map((p, i) =>
                    p.op === 'ins' ? (
                      <ins key={i} className="author-ins">
                        {p.text}
                      </ins>
                    ) : p.op === 'same' ? (
                      p.text
                    ) : null,
                  )}
                </p>
              </div>
            </div>
          ) : (
            <div className="diff-row same">
              <div>
                <span className="sign" aria-hidden="true" />
                <p className="doc">{r.before}</p>
              </div>
              <div>
                <span className="sign" aria-hidden="true" />
                <p className="doc">{r.text}</p>
              </div>
            </div>
          )}
          {r.conflictWith && (
            <div className={`diff-flag ${colour(r.conflictWith)}`} id={`conflict-${r.id}`} tabIndex={-1} data-conflict="">
              {/* A note from the other person, anchored under the sentence you both changed: who and when, what
                  they wrote instead, and the one way forward. */}
              <span className="flag-who" aria-hidden="true">
                <span className="av">{r.conflictWith.name[0]}</span>
                <span className="flag-badge">
                  <Orchid size={11} />
                </span>
              </span>
              <span className="flag-text">
                <span className="flag-top">
                  <b>{r.conflictWith.name} changed this too</b>
                  <span className="flag-when">{r.conflictWhen}</span>
                </span>
                <span className="flag-msg">Their version, now in the main document:</span>
                <q className="flag-quote doc">{r.conflictText}</q>
              </span>
              <Link className="btn small flag-go" href="conflict">
                Compare and choose
              </Link>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
