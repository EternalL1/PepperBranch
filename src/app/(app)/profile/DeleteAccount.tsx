'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { ConfirmDelete } from '@/components/app/ConfirmDelete';
import { attempt } from '@/lib/attempt';
import { deleteAccount } from './actions';

/** Profile → Delete account. The projects you own come first: deleting one takes everyone's work in it, so that's never done along the way. Or another member can take it over. */
export function DeleteAccount({ owned }: { owned: { id: string; name: string }[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  if (owned.length)
    return (
      <div>
        <h2>Delete account</h2>
        <p>
          First give the {owned.length === 1 ? 'project' : 'projects'} you own a new owner in Members, or delete {owned.length === 1 ? 'it' : 'them'} in Settings:{' '}
          {owned.map((p, i) => (
            <span key={p.id}>
              {i > 0 && ', '}
              <Link href={`/projects/${p.id}?tab=members`}>{p.name}</Link>
            </span>
          ))}
          .
        </p>
      </div>
    );
  return (
    <>
      <div>
        <h2>Delete account</h2>
        <p>Deletes your profile, your sign-in and the drafts you haven’t merged.</p>
      </div>
      <button className="btn text-danger" type="button" onClick={() => dialog.current?.showModal()}>
        Delete account
      </button>
      <ConfirmDelete
        dialog={dialog}
        name="delete"
        title="Delete your account?"
        button="Delete account"
        typeName
        busy={{ title: 'Deleting your account', steps: ['Removing your drafts, files and sign-in'] }}
        // On success the action opens the goodbye page, so this only returns a problem.
        remove={async () => (await attempt(() => deleteAccount(), (message) => message)) ?? null}
      >
        Drafts you haven’t merged go, even ones waiting for review. What you merged stays in your groups’ documents, without your name. This can’t be undone.
      </ConfirmDelete>
    </>
  );
}
