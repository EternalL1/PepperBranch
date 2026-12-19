import type { Metadata } from 'next';
import { DocHeader } from '@/components/app/DocHeader';
import { surveyHistory } from '@/lib/demo';
import { documentParams, loadDocument, type DocParams } from '../load';
import { History } from './History';

export const generateStaticParams = documentParams;
export const metadata: Metadata = { title: 'History · PepperBranch' };

/**
 * Every version of the document as a graph, and what each one changed
 * (design/history.html). Only the bar and tabs depend on the address.
 */
export default function HistoryPage({ params }: DocParams) {
  return (
    <>
      <DocHeader load={loadDocument(params)} current="history" />
      <main className="wide">
        <div className="page-head">
          <div>
            <h1>History</h1>
            <p className="lede">The dark line is the main document. Coloured lines are drafts, in each author’s colour. Hollow circles are merges.</p>
          </div>
        </div>
        <History entries={surveyHistory} />
      </main>
    </>
  );
}
