'use client';

import { useRef } from 'react';
import { ConfirmDelete } from '@/components/app/ConfirmDelete';
import type { Project } from '@/lib/demo';
import { attempt } from '@/lib/attempt';
import { deleteProject } from '../actions';

/** Settings → Delete project. Deleting takes you to your projects. */
export function DeleteProject({ project }: { project: Project }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const documents = project.documents.length;
  const others = project.members.length - 1;
  return (
    <div className="delete-project">
      <div>
        <strong>Delete this project</strong>
        <p className="meta">For everyone in it, with all its documents.</p>
      </div>
      <button className="btn" type="button" onClick={() => dialog.current?.showModal()}>
        Delete project
      </button>
      <ConfirmDelete
        dialog={dialog}
        name={project.name}
        button="Delete project"
        typeName
        busy={{ title: `Deleting ${project.name}`, steps: ['Removing its documents and files'] }}
        // On success the action opens your projects, so this only returns a problem.
        remove={async () => (await attempt(() => deleteProject(project.id), (message) => message)) ?? null}
      >
        {documents > 0 && `${documents === 1 ? 'Its document goes' : `All ${documents} documents go`} with it, history and everyone’s drafts included, even private ones you can’t see. `}
        {others > 0 && `${others === 1 ? 'The other member loses' : `The ${others} other members lose`} access. `}
        This can’t be undone.
      </ConfirmDelete>
    </div>
  );
}
