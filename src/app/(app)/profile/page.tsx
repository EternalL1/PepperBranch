import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { TopBar } from '@/components/app/TopBar';
import { signOut } from '@/app/sign-in/actions';
import { getSignedInEmail } from '@/lib/session';
import { listProjects } from '@/lib/demo';
import { ProfileForm } from './ProfileForm';
import './profile.css';

export const metadata: Metadata = { title: 'Your profile · PepperBranch' };

/** How other members see you (design/profile.html). Your name is demo data; the email is the one you signed in with. */
export default function ProfilePage() {
  return (
    <>
      <TopBar crumbs={[{ label: 'Projects', href: '/projects' }, { label: 'Your profile' }]} />
      <main>
        <div>
          <h1>Your profile</h1>
          <p className="lede">This is how other members see you in every project.</p>
        </div>
        <ProfileForm />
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
              {listProjects().length} · <Link href="/projects">See all</Link>
            </dd>
          </dl>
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
      </main>
    </>
  );
}

async function Email() {
  return <>{await getSignedInEmail()}</>;
}
