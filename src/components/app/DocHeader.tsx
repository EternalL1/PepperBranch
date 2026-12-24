import Link from 'next/link';
import { Suspense } from 'react';
import { Crumbs, TopBar } from './TopBar';

/** `live` is set for a real document, whose page links to its drafts and history itself; the tabs are the sample's. */
type Found = { project: { id: string; name: string }; document: { title: string }; base: string; live?: unknown };

/**
 * A document's bar and its two tabs, as on every document screen in the
 * mockups. Both come from the address, so they're read inside <Suspense>.
 * Without `current` there are no tabs: someone else's draft is under neither.
 */
export function DocHeader({ load, current }: { load: Promise<Found>; current?: 'draft' | 'history' }) {
  return (
    <>
      <TopBar
        crumbs={
          <Suspense>
            <DocCrumbs load={load} />
          </Suspense>
        }
      />
      {/* No placeholder: a real document has no tabs, so one would flash and push the page down. */}
      {current && (
        <Suspense>
          <DocTabs load={load} current={current} />
        </Suspense>
      )}
    </>
  );
}

async function DocCrumbs({ load }: { load: Promise<Found> }) {
  const { project, document } = await load;
  return <Crumbs crumbs={[{ label: project.name, href: `/projects/${project.id}` }, { label: document.title }]} />;
}

async function DocTabs({ load, current }: { load: Promise<Found>; current: 'draft' | 'history' }) {
  const { base, live } = await load;
  if (live) return null;
  return (
    <nav className="tabs" aria-label="Document">
      <Link href={base} aria-current={current === 'draft' ? 'page' : undefined}>
        My draft
      </Link>
      <Link href={`${base}/history`} aria-current={current === 'history' ? 'page' : undefined}>
        History
      </Link>
    </nav>
  );
}
