import type { Metadata } from 'next';
import Link from 'next/link';
import { GuideFrame } from './GuidePage';
import { GUIDES } from './guides';

export const metadata: Metadata = {
  title: 'Guides to writing papers as a group · vDocs',
  description: 'Short guides to writing a paper as a group: avoiding overwritten work, merging copies of a Word document, and keeping every version.',
  alternates: { canonical: '/guides' },
};

export default function GuidesPage() {
  return (
    <GuideFrame>
      <h1 className="text-4xl font-semibold tracking-tight text-balance">Guides to writing papers as a group</h1>
      {Object.entries(GUIDES).map(([slug, { title, description }]) => (
        <section key={slug}>
          <h2>
            <Link href={`/guides/${slug}`}>{title}</Link>
          </h2>
          <p>{description}</p>
        </section>
      ))}
    </GuideFrame>
  );
}
