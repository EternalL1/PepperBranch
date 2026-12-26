'use client';

import { useState } from 'react';
import { useBusy } from '@/components/app/BusyScreen';
import { attempt } from '@/lib/attempt';
import { joinProject } from './actions';

/** Joins the project and opens it, or says why it couldn't. */
export function JoinButton({ code, projectName }: { code: string; projectName: string }) {
  const [error, setError] = useState('');
  const { busy, run, screen } = useBusy();
  return (
    <>
      {screen}
      <button
        className="btn primary"
        type="button"
        disabled={busy}
        onClick={() => {
          setError('');
          run({ title: `Joining ${projectName}`, steps: ['Adding you to the project'] }, async () => {
            // On success the action opens the project, so this only returns a problem.
            const result = await attempt(() => joinProject(code), (error) => ({ error }));
            if (result) setError(result.error);
          });
        }}
      >
        {busy ? 'Joining…' : `Join ${projectName}`}
      </button>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
