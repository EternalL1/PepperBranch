import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { Fragment, Suspense, type ReactNode } from 'react';
import { Orchid } from '@/components/Orchid';
import { safeNext } from '@/lib/safeNext';
import { getSignedInEmail } from '@/lib/session';
import { ThemeToggle } from './ThemeToggle';

export type Crumb = { label: string; href?: string };

/**
 * The app's floating pill bar (design/app.js, buildHeader): the logo, where
 * you are, the light/dark switch, and who's signed in. The logo has no name
 * beside it: the trail already says where you are. Only the account reads the session, inside
 * <Suspense>, so the rest of every page is still prerendered. On pages whose
 * trail comes from the URL, pass the trail already wrapped in <Suspense>.
 */
export function TopBar({ crumbs }: { crumbs: Crumb[] | ReactNode }) {
  return (
    <header className="top">
      <Link className="brand" href="/projects" aria-label="vDocs, your projects">
        <Orchid size={22} />
      </Link>
      <nav className="crumbs" aria-label="Breadcrumb">
        {Array.isArray(crumbs) ? <Crumbs crumbs={crumbs} /> : crumbs}
      </nav>
      <ThemeToggle />
      <Suspense fallback={<span aria-hidden="true" className="size-7 flex-none rounded-full bg-(--hover)" />}>
        <Account />
      </Suspense>
    </header>
  );
}

/** The trail itself: links back up, then where you are. Phones show a back arrow and where you are. Pass a list, or a suspended element that renders <Crumbs>. */
export function Crumbs({ crumbs }: { crumbs: Crumb[] }) {
  const up = crumbs.findLast((c) => c.href);
  return (
    <>
      {up && (
        <Link className="crumb-up" href={up.href!} aria-label={`Back to ${up.label}`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 6-6 6 6 6" />
          </svg>
        </Link>
      )}
      {crumbs.map((c, i) => (
        <Fragment key={c.label}>
          {i > 0 && <span aria-hidden="true">/</span>}
          {c.href ? <Link href={c.href}>{c.label}</Link> : <b aria-current="page">{c.label}</b>}
        </Fragment>
      ))}
    </>
  );
}

/** Your initial and address, linking to your profile (where you sign out). Signed out, to sign-in, then back here. */
async function Account() {
  const email = await getSignedInEmail();
  if (!email) {
    const here = safeNext((await headers()).get('x-path'));
    redirect(here === '/projects' ? '/sign-in' : `/sign-in?next=${encodeURIComponent(here)}`);
  }
  return (
    <Link className="who a1" href="/profile" aria-label={`Your profile, ${email}`}>
      <span className="av uppercase" aria-hidden="true">
        {email[0]}
      </span>
      <span className="truncate max-md:hidden">{email}</span>
    </Link>
  );
}
