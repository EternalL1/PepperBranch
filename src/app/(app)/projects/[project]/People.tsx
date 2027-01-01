'use client';

import { useRef } from 'react';
import { ConfirmDelete } from '@/components/app/ConfirmDelete';
import { attempt } from '@/lib/attempt';
import type { Project } from '@/lib/demo';
import { leaveProject, makeOwner, newInvite, removeMember } from '../actions';

/** `say` puts what happened at the top of the members list, as the person's row or buttons may be gone. */
type Say = { say: (text: string) => void };

/** Members → New link: turns off the invite link you've shared, in case it got around. */
export function NewInvite({ projectId, say }: { projectId: string } & Say) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="btn small quiet" type="button" onClick={() => dialog.current?.showModal()}>
        New link
      </button>
      <ConfirmDelete
        dialog={dialog}
        name="link"
        title="Replace the invite link?"
        keep="Keep it"
        button="Replace link"
        busy={{ title: 'Making a new link', steps: ['Turning the old one off'] }}
        remove={async () => {
          const problem = await attempt(() => newInvite(projectId), (message) => message);
          if (!problem) say('New link ready. The old one is off.');
          return problem;
        }}
      >
        The link you’ve shared stops working at once. People who already joined stay in the project.
      </ConfirmDelete>
    </>
  );
}

/** Members → Make owner, next to each person but you. */
export function MakeOwner({ projectId, userId, name, say }: { projectId: string; userId: string; name: string } & Say) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="btn small quiet" type="button" aria-label={`Make ${name} the owner`} onClick={() => dialog.current?.showModal()}>
        Make owner
      </button>
      <ConfirmDelete
        dialog={dialog}
        name={name}
        title={`Make ${name} the owner?`}
        keep="Cancel"
        button="Make owner"
        busy={{ title: `Making ${name} the owner`, steps: ['Handing the project over'] }}
        remove={async () => {
          const problem = await attempt(() => makeOwner(projectId, userId), (message) => message);
          if (!problem) say(`${name} owns this project now. You’re a member.`);
          return problem;
        }}
      >
        They’ll review drafts, invite and remove people, and can delete the project. You become a member, and only they can make you the owner again.
      </ConfirmDelete>
    </>
  );
}

/** Members → Remove, next to each person but you. */
export function RemoveMember({ projectId, userId, name, say }: { projectId: string; userId: string; name: string } & Say) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="btn small quiet remove" type="button" aria-label={`Remove ${name}`} onClick={() => dialog.current?.showModal()}>
        Remove
      </button>
      <ConfirmDelete
        dialog={dialog}
        name={name}
        title={`Remove ${name}?`}
        keep="Cancel"
        button="Remove"
        busy={{ title: `Removing ${name}`, steps: ['Closing the project to them'] }}
        remove={async () => {
          const problem = await attempt(() => removeMember(projectId, userId), (message) => message);
          if (!problem) say(`Removed ${name}. The invite link is new too.`);
          return problem;
        }}
      >
        They can’t open this project anymore. What they merged stays, and a draft they sent you can still be merged. The invite link you’ve shared stops working, so they
        can’t come back with it.
      </ConfirmDelete>
    </>
  );
}

/** Members → Leave project, for everyone but the owner. */
export function LeaveProject({ project }: { project: Project }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <div className="delete-project leave">
      <div>
        <strong>Leave this project</strong>
        <p className="meta">You’d need a new invite to come back.</p>
      </div>
      <button className="btn" type="button" onClick={() => dialog.current?.showModal()}>
        Leave project
      </button>
      <ConfirmDelete
        dialog={dialog}
        name={project.name}
        title={`Leave “${project.name}”?`}
        keep="Stay"
        button="Leave project"
        busy={{ title: `Leaving ${project.name}`, steps: ['Taking you off the members list'] }}
        // On success the action opens your projects, so this only returns a problem.
        remove={async () => (await attempt(() => leaveProject(project.id), (message) => message)) ?? null}
      >
        You can’t open it or your drafts in it anymore, unless the owner invites you again. What you merged stays.
      </ConfirmDelete>
    </div>
  );
}
