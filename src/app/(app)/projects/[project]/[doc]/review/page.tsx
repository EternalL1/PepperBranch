import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { DocHeader } from '@/components/app/DocHeader';
import { HeadSkeleton } from '@/components/app/Skeleton';
import { documentParams, loadDocument, type DocParams } from '../load';

export const generateStaticParams = documentParams;
export const metadata: Metadata = { title: 'Review your changes · PepperBranch' };

/** Your draft against the version it started from, side by side (design/review.html). */
export default function ReviewPage({ params }: DocParams) {
  const load = loadDocument(params);
  return (
    <>
      <DocHeader load={load} current="draft" />
      <main className="wide">
        <Suspense fallback={<HeadSkeleton />}>
          <ReviewHead load={load} />
        </Suspense>
        <ReviewDiff />
      </main>
    </>
  );
}

/** The heading and its actions: the only part whose links need the address. */
async function ReviewHead({ load }: { load: ReturnType<typeof loadDocument> }) {
  const { base } = await load;
  return (
        <div className="page-head">
          <div>
            <h1>Review your changes</h1>
            <p className="lede">You changed 2 paragraphs. 1 of them conflicts with the main document.</p>
          </div>
          <div className="actions">
            <Link className="btn" href={base}>
              Keep writing
            </Link>
            <Link className="btn primary" href={`${base}/conflict`}>
              Resolve 1 conflict
            </Link>
          </div>
        </div>
  );
}

/** The changes side by side. Demo data: always Ben's draft of the survey paper. */
function ReviewDiff() {
  return (
        <section className="card diff a1" aria-label="Changes side by side">
          <div className="diff-cols">
            <div>
              <strong>Before</strong>
              <span className="meta">The version your draft started from</span>
            </div>
            <div>
              <strong>Your draft</strong>
              <span className="meta">Fix the survey details, today, 3:25 PM</span>
            </div>
          </div>

          <h2 className="diff-sec">Introduction</h2>
          <div className="diff-row">
            <div>
              <span className="sign" aria-hidden="true">−</span>
              <p className="doc">
                <del>Introduction goes here.</del>
              </p>
            </div>
            <div>
              <span className="sign" aria-hidden="true">+</span>
              <p className="doc">
                <ins className="author-ins">Many students write papers in groups. Most share one online document and edit it at the same time.</ins>
              </p>
            </div>
          </div>

          <h2 className="diff-sec">Methodology</h2>
          <div className="diff-row">
            <div>
              <span className="sign" aria-hidden="true">−</span>
              <p className="doc">We surveyed 50 students.</p>
            </div>
            <div>
              <span className="sign" aria-hidden="true">+</span>
              <p className="doc">
                We surveyed 50 students <ins className="author-ins">in April</ins>.
              </p>
            </div>
          </div>
          <div className="diff-flag a2">
            <span className="av" aria-hidden="true">
              A
            </span>
            <span>
              <strong>Conflict.</strong> Ana also changed this sentence in the main document.
            </span>
            <Link className="btn small" href="conflict">
              Compare both versions
            </Link>
          </div>

          <h2 className="diff-sec">Results</h2>
          <div className="diff-row same">
            <div>
              <span className="sign" aria-hidden="true" />
              <p className="doc">Results go here.</p>
            </div>
            <div>
              <span className="sign" aria-hidden="true" />
              <p className="doc">Results go here.</p>
            </div>
          </div>
        </section>
  );
}
