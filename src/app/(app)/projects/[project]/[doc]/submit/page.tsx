import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DocHeader } from '@/components/app/DocHeader';
import { documentParams, loadDocument, type DocParams } from '../load';
import { Submit } from './Submit';

export const generateStaticParams = documentParams;
export const metadata: Metadata = { title: 'Submit for review · PepperBranch' };

/**
 * A member's side of an owner-reviewed project (design/submit.html): submit,
 * wait with the draft locked, or see it sent back. Shown as Carl, since in
 * the demo you're the owner.
 */
export default function SubmitPage({ params }: DocParams) {
  const load = loadDocument(params);
  return (
    <>
      <DocHeader load={load} current="draft" />
      <main className="wide">
        <p className="notice" role="note">
          <span>
            <strong>Carl’s view.</strong> This is what a member sees when the owner reviews changes. You’re the owner, so your own drafts merge straight in.
          </span>
        </p>
        {/* Reads ?step=back, so it waits for the address. */}
        <Suspense>
          <Submit />
        </Suspense>
      </main>
    </>
  );
}
