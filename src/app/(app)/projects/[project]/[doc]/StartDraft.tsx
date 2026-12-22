'use client';

import { useEffect, useRef, useState } from 'react';
import { useBusy } from '@/components/app/BusyScreen';
import { startDraft } from './write/actions';

/** "Start a draft": name what you'll work on, then write in your own copy of the main document. */
export function StartDraft({ projectId, documentId, primary }: { projectId: string; documentId: string; primary: boolean }) {
  const [asking, setAsking] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const { busy: starting, run, screen } = useBusy();
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (asking) ref.current?.focus();
  }, [asking]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Say what you’ll work on, in a few words.');
      ref.current?.focus();
      return;
    }
    run({ title: 'Starting your draft', steps: ['Making your own copy of the newest version'] }, async () => {
      // On success the action opens the new draft, so this only returns a problem.
      const result = await startDraft(projectId, documentId, name);
      if (!result) return;
      setError(result.message);
      ref.current?.focus();
    });
  }

  if (!asking) {
    return (
      <button className={`btn${primary ? ' primary' : ' quiet'}`} type="button" onClick={() => setAsking(true)}>
        {primary ? 'Start a draft' : 'New draft'}
      </button>
    );
  }

  return (
    <form className="card card-b field enter" onSubmit={submit} noValidate inert={starting}>
      {screen}
      <label htmlFor="draft-name">What will you work on?</label>
      <input
        ref={ref}
        id="draft-name"
        type="text"
        maxLength={120}
        placeholder="Write the introduction"
        autoComplete="off"
        value={name}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? 'draft-name-error' : 'draft-name-hint'}
        onChange={(e) => {
          setName(e.target.value);
          setError('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setAsking(false);
        }}
      />
      {error ? (
        <p className="alert" role="alert" id="draft-name-error">
          {error}
        </p>
      ) : (
        <p className="fine" id="draft-name-hint">
          Your draft starts as a copy of the main document. Only you can see it.
        </p>
      )}
      <div className="btn-row">
        <button className="btn primary" type="submit" disabled={starting}>
          {starting ? 'Starting…' : 'Start'}
        </button>
        <button className="btn quiet" type="button" onClick={() => setAsking(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
