import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { DocHeader } from '@/components/app/DocHeader';
import { HeadSkeleton } from '@/components/app/Skeleton';
import { colour, practiceDraft, practiceFile, practiceHistory, practiceText } from '@/lib/demo';
import { diffDocs } from '@/lib/versioning/diff';
import { DocDiff } from '../DocDiff';
import { documentParams, loadDocument, type DocParams } from '../load';
import '../document.css';

export const generateStaticParams = documentParams;
export const metadata: Metadata = { title: 'Review your changes · vDocs' };

const before = practiceText('v1');
const after = practiceText('ben');
const diff = diffDocs(before, after);
const mine = practiceHistory.find((e) => e.id === practiceDraft.version)!;
// Ana's merge: what changed on main since the draft started.
const upstream = practiceHistory.find((e) => e.id === 'v2')!;
const conflicts = upstream.changes.filter(([was]) => mine.changes.some(([b]) => b === was)).length;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Your draft against the version it started from, side by side (design/review.html). */
export default function ReviewPage({ params }: DocParams) {
  const load = loadDocument(params);
  return (
    <>
      <DocHeader load={load} current="draft" />
      <main className="wide">
        <Suspense fallback={<HeadSkeleton />}>
          <ReviewHead load={load} changed={diff.changes} conflicts={conflicts} />
        </Suspense>
        <section className={`notice ${colour(upstream.by)}`}>
          <span className="av" aria-hidden="true">
            {upstream.by.name[0]}
          </span>
          <div>
            <h2>{upstream.by.name} changed one of these too</h2>
            <p>The main document changed the same sentence since you started, so you choose what it should say.</p>
          </div>
        </section>
        <DocDiff
          diff={diff}
          before={{ title: 'Before', meta: 'The version your draft started from' }}
          after={{ title: 'Your draft', meta: `${mine.message}, ${mine.when.replace(/^Today/, 'today')}` }}
          files={{ before: { src: practiceFile('v1'), doc: before }, after: { src: practiceFile('ben'), doc: after } }}
        />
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
            Settle {plural(conflicts, 'conflict')}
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
