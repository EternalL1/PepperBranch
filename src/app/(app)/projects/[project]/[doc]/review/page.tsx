import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { DocHeader } from '@/components/app/DocHeader';
import { HeadSkeleton } from '@/components/app/Skeleton';
import { colour, surveyDraft, surveyHistory, type Person } from '@/lib/demo';
import { diffDocs } from '@/lib/versioning/diff';
import type { Block } from '@/lib/versioning/types';
import { DocDiff } from '../DocDiff';
import { documentParams, loadDocument, type DocParams } from '../load';
import { ConflictPill } from './ConflictPill';
import '../document.css';

export const generateStaticParams = documentParams;
export const metadata: Metadata = { title: 'Review your changes · vDocs' };

/**
 * The draft and the version it started from as two documents, a heading and a
 * paragraph per section, plus the paragraphs that conflict: main changed them
 * too since the draft started. Demo data: Ben's draft, with Ana's merge (v2)
 * as what changed on main.
 */
function sampleReview() {
  const start = surveyHistory.find((e) => e.main && e.id === `v${surveyDraft.startedFrom.version}`)!;
  const upstream = surveyHistory.find((e) => e.id === 'v2')!;
  const block = (id: string, type: Block['type'], text: string): Block => ({ id, type, runs: [{ text }], ...(type === 'heading' ? { level: 1 as const } : {}) });
  const doc = (texts: string[]) => surveyDraft.sections.flatMap((s, i) => [block(`${s.id}-h`, 'heading', s.heading), block(s.id, 'paragraph', texts[i])]);
  const diff = diffDocs(doc(start.text!), doc(surveyDraft.sections.map((s) => s.text)));
  const conflicts = surveyDraft.sections.flatMap((s, i) => (s.text !== start.text![i] && upstream.text![i] !== start.text![i] ? [{ id: s.id, who: upstream.by, when: upstream.when, text: upstream.text![i] }] : []));
  return { diff, conflicts };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Your draft against the version it started from, side by side (design/review.html). */
export default function ReviewPage({ params }: DocParams) {
  const load = loadDocument(params);
  const { diff, conflicts: found } = sampleReview();
  const changed = diff.rows.filter((r) => r.kind !== 'same').length;
  const conflicts = found.map((c) => `conflict-${c.id}`);
  return (
    <>
      <DocHeader load={load} current="draft" />
      <main className="wide">
        <Suspense fallback={<HeadSkeleton />}>
          <ReviewHead load={load} changed={changed} conflicts={conflicts.length} />
        </Suspense>
        <DocDiff
          diff={diff}
          before={{ title: 'Before', meta: 'The version your draft started from' }}
          after={{ title: 'Your draft', meta: `${surveyDraft.versions[0].note}, ${surveyDraft.versions[0].when.replace(/^Today/, 'today')}` }}
          notes={Object.fromEntries(found.map((c) => [c.id, <ConflictNote key={c.id} {...c} />]))}
        />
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

/** The other person changed the same sentence: who, when, what they wrote, and the way forward. */
function ConflictNote({ id, who, when, text }: { id: string; who: Person; when: string; text: string }) {
  return (
    <div className={`diff-flag ${colour(who)}`} id={`conflict-${id}`} tabIndex={-1} data-conflict="">
      <span className="av" aria-hidden="true">
        {who.name[0]}
      </span>
      <span className="flag-text">
        <span className="flag-top">
          <b>{who.name} changed this too</b>
          <span className="flag-when">{when}</span>
        </span>
        <q className="flag-quote doc">{text}</q>
      </span>
      <Link className="btn small flag-go" href="conflict">
        Compare and choose
      </Link>
    </div>
  );
}
