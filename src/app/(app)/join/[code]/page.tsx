import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { Oops } from '@/components/app/Oops';
import { PlainBar } from '@/components/app/PlainBar';
import { getInvite } from '@/lib/data';
import { colour, listInvites } from '@/lib/demo';
import { getSignedInEmail } from '@/lib/session';
import { joinProject } from './actions';
import { JoinForm } from './JoinForm';

type Props = { params: Promise<{ code: string }> };

export function generateStaticParams() {
  return listInvites().map((i) => ({ code: i.code }));
}

export const metadata: Metadata = { title: 'Join a project · PepperBranch' };

/** Where an invite link lands (design/join.html), or "This invite has expired" (design/error.html). */
export default function JoinPage({ params }: Props) {
  return (
    <>
      <PlainBar />
      <Suspense fallback={<main className="auth" />}>
        <Invite params={params} />
      </Suspense>
    </>
  );
}

async function Invite({ params }: Props) {
  const { code } = await params;
  const invite = await getInvite(code);
  if (!invite) notFound();
  const { project, from } = invite;

  if (invite.expired) {
    return (
      <Oops
        icon="link"
        title="This invite has expired"
        actions={
          <Link className="btn" href="/projects">
            Go to your projects
          </Link>
        }
      >
        Invite links to <strong className="text-ink">{project.name}</strong> last 7 days, and the owner can turn them off. Ask{' '}
        <span className={`person ${colour(from)}`}>
          <span className="av" aria-hidden="true">
            {from.name[0]}
          </span>
          {from.name}
        </span>{' '}
        for a new one.
      </Oops>
    );
  }

  return (
    <main className="auth">
      <div className={colour(from)}>
        <span className="av lg mb-4" aria-hidden="true">
          {from.name[0]}
        </span>
        <h1>
          {from.name} invited you to {project.name}
        </h1>
        <p className="lede">Join to write in this project with them. Other members will see your name and picture.</p>
      </div>
      <Suspense fallback={<div className="skel h-24" />}>
        <JoinAs code={code} projectName={project.name} />
      </Suspense>
    </main>
  );
}

/** Already signed in: one button. Otherwise, the email form. */
async function JoinAs({ code, projectName }: { code: string; projectName: string }) {
  const email = await getSignedInEmail();
  if (!email) return <JoinForm code={code} />;
  return (
    <>
      <form action={joinProject.bind(null, code)}>
        <button className="btn primary w-full" type="submit">
          Join {projectName}
        </button>
      </form>
      <p className="fine">
        You’re signed in as <strong className="text-ink [overflow-wrap:anywhere]">{email}</strong>.
      </p>
    </>
  );
}

