'use client';

import { MergeLabel } from '@/components/app/MergeLabel';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { Check } from '@/components/app/Check';
import { CarlDiff } from '../../CarlDiff';
import '../../document.css';

type Step = 'deciding' | 'writing' | 'merged' | 'sent';

/** Merge Carl's draft, or say what to change. Practice: neither is saved. */
export function OwnerReview({ base, projectHref }: { base: string; projectHref: string }) {
  const [step, setStep] = useState<Step>('deciding');
  const [note, setNote] = useState('');
  const [error, setError] = useState(false);
  const whyRef = useRef<HTMLTextAreaElement>(null);

  function go(s: Step) {
    setStep(s);
    setError(false);
  }

  function send() {
    if (!note.trim()) {
      setError(true);
      whyRef.current?.focus();
      return;
    }
    go('sent');
  }

  return (
    <>
      <div className="page-head">
        <div className="a3">
          <h1>Add the expected results</h1>
          <p className="lede">
            <span className="chip by">Carl</span> submitted this draft today, 3:42 PM. It changes 1 paragraph and merges without conflicts.
          </p>
        </div>
        {step === 'deciding' && (
          <div className="actions">
            <button
              className="btn"
              type="button"
              onClick={() => {
                go('writing');
                requestAnimationFrame(() => whyRef.current?.focus());
              }}
            >
              Send back
            </button>
            <button className="btn primary" type="button" onClick={() => go('merged')}>
              <MergeLabel />
            </button>
          </div>
        )}
      </div>

      {step === 'writing' && (
        <section className="card card-b field">
          <label htmlFor="why">What should Carl change?</label>
          <textarea
            ref={whyRef}
            id="why"
            rows={3}
            placeholder="Please say how much better you expect them to be, then resubmit."
            value={note}
            aria-invalid={error || undefined}
            aria-describedby={error ? 'why-error' : undefined}
            onChange={(e) => {
              setNote(e.target.value);
              setError(false);
            }}
          />
          {error && (
            <p className="alert" id="why-error" role="alert">
              Tell Carl what to change first.
            </p>
          )}
          <div className="btn-row">
            <button className="btn primary" type="button" onClick={send}>
              Send back to Carl
            </button>
            <button className="btn quiet" type="button" onClick={() => go('deciding')}>
              Cancel
            </button>
          </div>
        </section>
      )}
      {step === 'merged' && (
        <div className="done" role="status">
          <Check />
          <p>
            <strong>Merged into the main document.</strong> It is now the newest version. You can restore an earlier one from History.
          </p>
          <Link href={`${base}/history`}>View history</Link>
        </div>
      )}
      {step === 'sent' && (
        <div className="done" role="status">
          <Check />
          <p>
            <strong>Sent back to Carl.</strong> Carl can edit the draft again and resubmit it. Your note: {note.trim()}
          </p>
          <Link href={`${base}/submit?step=back`}>See what Carl sees</Link>
        </div>
      )}

      <CarlDiff yours={false} />
      <p className="phone-only">
        <Link href={`${projectHref}?tab=reviews`}>Back to the project</Link>
      </p>
    </>
  );
}
