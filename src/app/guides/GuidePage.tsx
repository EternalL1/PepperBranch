import type { Metadata } from 'next';
import Link from 'next/link';
import { PROSE } from '@/components/LegalPage';
import { Orchid } from '@/components/Orchid';
import { GUIDES, type Guide } from './guides';

export function guideMetadata(slug: Guide): Metadata {
  const { title, description } = GUIDES[slug];
  return { title: `${title} · vDocs`, description, alternates: { canonical: `/guides/${slug}` } };
}

/** The guides' frame: the logo, a way to start, and readable text. Always light, like the landing page. */
export function GuideFrame({ children }: { children: React.ReactNode }) {
  return (
    <div data-page-theme="light" className="contents">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-6 pt-8">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold tracking-tight text-ink no-underline">
          <Orchid size={20} /> vDocs
        </Link>
        <nav className="flex gap-5 text-sm">
          <Link href="/guides" className="inline-flex min-h-11 items-center text-muted no-underline hover:text-ink">
            Guides
          </Link>
          <Link href="/get-started" className="inline-flex min-h-11 items-center font-medium text-ink no-underline hover:underline">
            Start a project
          </Link>
        </nav>
      </header>
      <main
        className={`${PROSE} [&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_table]:w-full [&_table]:min-w-[640px] [&_table]:border-collapse [&_table]:text-left [&_table]:text-sm
          [&_td]:border-t [&_td]:border-line [&_td]:py-3 [&_td]:pr-5 [&_td]:align-top [&_th]:py-3 [&_th]:pr-5 [&_th]:align-top [&_th]:font-semibold [&_tbody_th]:border-t [&_tbody_th]:border-line`}
      >
        {children}
      </main>
    </div>
  );
}

/** One guide: its question as the title, the short answer first, then the detail, where the facts come from, and the other guides. */
export function GuidePage({ slug, answer, sources = [], children }: { slug: Guide; answer: React.ReactNode; sources?: [name: string, url: string][]; children: React.ReactNode }) {
  const { title, description, updated } = GUIDES[slug];
  // The same facts for search engines (schema.org). Only our own words go in, so there is nothing to escape.
  const about = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description,
    dateModified: updated,
    mainEntityOfPage: `https://vdocs.site/guides/${slug}`,
    author: { '@type': 'Organization', name: 'vDocs', url: 'https://vdocs.site' },
  };
  return (
    <GuideFrame>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(about) }} />
      <article>
        <h1 className="text-4xl font-semibold tracking-tight text-balance">{title}</h1>
        <p className="text-sm text-muted">
          By vDocs. Updated <time dateTime={updated}>{new Date(updated).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}</time>
        </p>
        <p className="text-lg">{answer}</p>
        {children}
        {sources.length > 0 && (
          <>
            <h2>Sources</h2>
            <ul>
              {sources.map(([name, url]) => (
                <li key={url}>
                  <a href={url}>{name}</a>
                </li>
              ))}
            </ul>
          </>
        )}
      </article>
      <nav aria-label="More guides">
        <h2>More guides</h2>
        <GuideLinks except={slug} />
      </nav>
    </GuideFrame>
  );
}

export function GuideLinks({ except }: { except?: Guide }) {
  return (
    <ul>
      {(Object.keys(GUIDES) as Guide[])
        .filter((slug) => slug !== except)
        .map((slug) => (
          <li key={slug}>
            <Link href={`/guides/${slug}`}>{GUIDES[slug].title}</Link>
          </li>
        ))}
    </ul>
  );
}
