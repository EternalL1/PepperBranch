import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { Orchid } from '@/components/Orchid';
import { getSignedInEmail } from '@/lib/session';
import { signOut } from '../sign-in/actions';

export const metadata: Metadata = { title: 'Your projects · PepperBranch' };

/**
 * Where you land after signing in (design/projects.html). There's no database
 * yet, so it's always the "No projects yet" state; the project cards arrive
 * with Supabase (Step 2).
 */
export default function ProjectsPage() {
  return (
    <>
      <header className="glass sticky top-3 z-10 mx-3 mt-3 flex h-12 items-center justify-between gap-3 rounded-full px-2 text-[13px] lg:mx-auto lg:max-w-5xl">
        <Link href="/" className="inline-flex items-center gap-2 pl-2.5 text-sm font-semibold tracking-tight text-ink no-underline">
          <Orchid size={20} /> PepperBranch
        </Link>
        <div className="flex min-w-0 items-center gap-1">
          {/* Only this reads the session, so the rest of the page is prerendered. */}
          <Suspense fallback={<span aria-hidden="true" className="mx-2 size-6 flex-none rounded-full bg-(--hover)" />}>
            <Account />
          </Suspense>
          <form action={signOut}>
            <button
              type="submit"
              className="inline-flex h-8 items-center rounded-full px-3.5 whitespace-nowrap text-ink transition-[background-color,transform] duration-150 hover:bg-(--hover) active:scale-[0.97]"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 pt-14 pb-24">
        <h1 className="text-[34px] leading-tight font-bold tracking-[-0.03em]">Your projects</h1>
        <p className="mt-2 text-pretty text-muted">Each project is a group of people and the documents they write together.</p>

        <section className="glass mt-10 flex flex-col items-center rounded-[28px] px-6 py-16 text-center">
          <span aria-hidden="true" className="mb-5 inline-flex size-14 items-center justify-center rounded-2xl bg-(--hover) text-muted">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <path d="M12 11v5M9.5 13.5h5" />
            </svg>
          </span>
          <h2 className="text-xl font-semibold tracking-[-0.015em]">No projects yet</h2>
          <p className="mt-2 max-w-md text-pretty text-muted">
            Start a project for your group, then send them an invite link. If someone invited you, open the link they sent.
          </p>
          {/* Honest while there's no database; becomes the "New project" button with Step 2. */}
          <p className="mt-6 text-[0.9em] text-pretty text-muted">Creating projects arrives with the database, the next step.</p>
        </section>
      </main>
    </>
  );
}

/** Who's signed in: your initial, and the address itself once there's room. Signed out, back to sign-in. */
async function Account() {
  const email = await getSignedInEmail();
  if (!email) redirect('/sign-in');
  return (
    <span className="flex min-w-0 items-center gap-2 px-2 text-muted">
      <span
        aria-hidden="true"
        className="inline-flex size-6 flex-none items-center justify-center rounded-full bg-(--author-1) text-xs font-semibold text-(--on-author) uppercase"
      >
        {email[0]}
      </span>
      <span className="hidden truncate sm:inline">{email}</span>
      <span className="sr-only sm:hidden">Signed in as {email}</span>
    </span>
  );
}
