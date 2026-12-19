import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Fragment, Suspense, type ReactNode } from 'react';
import { Orchid } from '@/components/Orchid';
import { getSignedInEmail } from '@/lib/session';
import { signOut } from '@/app/sign-in/actions';
import { ThemeToggle } from './ThemeToggle';

export type Crumb = { label: string; href?: string };

/**
 * The app's floating pill bar (design/app.js, buildHeader): the logo, where
 * you are, and who's signed in. Only the account reads the session, inside
 * <Suspense>, so the rest of every page is still prerendered. On pages whose
 * trail comes from the URL, pass the trail already wrapped in <Suspense>.
 */
export function TopBar({ crumbs }: { crumbs: Crumb[] | ReactNode }) {
  return (
    <header className="top">
      <Link className="brand" href="/projects" aria-label="PepperBranch, your projects">
        <Orchid size={22} />
        <span className="max-sm:hidden">PepperBranch</span>
      </Link>
      <nav className="crumbs" aria-label="Breadcrumb">
        {Array.isArray(crumbs) ? <Crumbs crumbs={crumbs} /> : crumbs}
      </nav>
      <ThemeToggle />
      <Suspense fallback={<span aria-hidden="true" className="size-7 flex-none rounded-full bg-(--hover)" />}>
        <Account />
      </Suspense>
      <form action={signOut}>
        <button type="submit" className="btn quiet small text-ink!">
          Sign out
        </button>
      </form>
    </header>
  );
}

/** The trail itself: links back up, then where you are. Pass a list, or a suspended element that renders <Crumbs>. */
export function Crumbs({ crumbs }: { crumbs: Crumb[] }) {
  return crumbs.map((c, i) => (
    <Fragment key={c.label}>
      {i > 0 && <span aria-hidden="true">/</span>}
      {c.href ? <Link href={c.href}>{c.label}</Link> : <b aria-current="page">{c.label}</b>}
    </Fragment>
  ));
}

/** Your initial, and the address itself once there's room. Signed out, back to sign-in. */
async function Account() {
  const email = await getSignedInEmail();
  if (!email) redirect('/sign-in');
  return (
    <span className="a1 flex min-w-0 items-center gap-2 text-muted">
      <span className="av uppercase" aria-hidden="true">
        {email[0]}
      </span>
      <span className="truncate max-md:hidden">{email}</span>
      <span className="sr-only md:hidden">Signed in as {email}</span>
    </span>
  );
}
