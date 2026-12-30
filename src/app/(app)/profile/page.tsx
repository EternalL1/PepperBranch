import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { StartTutorial } from '@/components/app/Tutorial';
import { TopBar } from '@/components/app/TopBar';
import { signOut } from '@/app/sign-in/actions';
import { getSignedInEmail } from '@/lib/session';
import { getProfile, listProjects } from '@/lib/data';
import { hasSupabase } from '@/lib/supabase/config';
import { DeleteAccount } from './DeleteAccount';
import { ProfileForm } from './ProfileForm';
import './profile.css';

export const metadata: Metadata = { title: 'Your profile · vDocs' };

/** How other members see you (design/profile.html): your name from your profile, and the email you signed in with. */
export default function ProfilePage() {
  return (
    <>
      <TopBar crumbs={[{ label: 'Projects', href: '/projects' }, { label: 'Profile' }]} />
      <main>
        <div>
          <h1>Your profile</h1>
          <p className="lede">This is how other members see you in every project.</p>
        </div>
        <Suspense fallback={<div className="card card-b" style={{ minHeight: 240 }} aria-busy="true" />}>
          <Profile />
        </Suspense>
        <section className="card card-b">
          <dl className="facts">
            <dt>Email</dt>
            <dd>
              <Suspense fallback={<span className="skel w-48" />}>
                <Email />
              </Suspense>
            </dd>
            <dt>Signs in with</dt>
            <dd>Email</dd>
            <dt>Projects</dt>
            <dd>
              <Suspense fallback={<span className="skel w-16" />}>
                <ProjectCount />
              </Suspense>{' '}
              · <Link href="/projects">See all</Link>
            </dd>
          </dl>
        </section>
        <section className="card card-b out">
          <div>
            <h2>Tutorial</h2>
            <p>Learn vDocs by using it, in a practice project where nothing is saved.</p>
          </div>
          <StartTutorial />
        </section>
        <section className="card card-b out">
          <div>
            <h2>Sign out</h2>
            <p>Your drafts are saved. You can sign in again on any device.</p>
          </div>
          <form action={signOut}>
            <button className="btn" type="submit">
              Sign out
            </button>
          </form>
        </section>
        {hasSupabase && (
          <section className="card card-b out">
            <Suspense fallback={<span className="skel w-48" />}>
              <Delete />
            </Suspense>
          </section>
        )}
      </main>
    </>
  );
}

async function Email() {
  return <>{await getSignedInEmail()}</>;
}

async function Profile() {
  const profile = await getProfile();
  // Without Supabase there's no profile yet: the sample one is Ben's.
  return <ProfileForm initialName={profile?.name ?? 'Ben Okafor'} live={hasSupabase} />;
}

async function Delete() {
  return <DeleteAccount owned={(await listProjects()).filter((p) => p.role === 'Owner').map((p) => ({ id: p.id, name: p.name }))} />;
}

async function ProjectCount() {
  return <>{(await listProjects()).length}</>;
}
