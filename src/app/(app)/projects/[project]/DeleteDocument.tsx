'use client';

import type { RefObject } from 'react';
import { ConfirmDelete } from '@/components/app/ConfirmDelete';
import { toast } from '@/components/app/Toaster';
import { attempt } from '@/lib/attempt';
import { deleteDocument } from '../actions';

/** Checks before a document is deleted, since it takes everyone's work on it. Opened from the document's ⋮ menu. */
export function DeleteDocument({ dialog, projectId, documentId, title }: { dialog: RefObject<HTMLDialogElement | null>; projectId: string; documentId: string; title: string }) {
  return (
    <ConfirmDelete
      dialog={dialog}
      name={title}
      button="Delete document"
      busy={{ title: `Deleting ${title}`, steps: ['Removing it, its versions and its drafts'] }}
      remove={async () => {
        const problem = await attempt(() => deleteDocument(projectId, documentId), (message) => message);
        if (!problem) toast(`Deleted “${title}”`);
        return problem;
      }}
    >
      Its history goes with it, and so do everyone’s drafts, even private ones you can’t see. This can’t be undone.
    </ConfirmDelete>
  );
}
