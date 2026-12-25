'use client';

import { useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { CarlDiff } from '../CarlDiff';
import '../document.css';

type Step = 'ready' | 'waiting' | 'back';

/** Submit → waiting (locked, can withdraw). Open with ?step=back to see it after the owner sent it back. */
export function Submit() {
  const [step, setStep] = useState<Step>(useSearchParams().get('step') === 'back' ? 'back' : 'ready');
  const submitRef = useRef<HTMLButtonElement>(null);
  const withdrawRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Review your changes</h1>
          <p className="lede">You changed 1 paragraph. It doesn’t conflict with the main document.</p>
        </div>
        <div className="actions">
          {step === 'waiting' ? (
            <button
              ref={withdrawRef}
              className="btn"
              type="button"
              onClick={() => {
                setStep('ready');
                requestAnimationFrame(() => submitRef.current?.focus());
              }}
            >
              Withdraw
            </button>
          ) : (
            <button
              ref={submitRef}
              className="btn primary"
              type="button"
              onClick={() => {
                setStep('waiting');
                requestAnimationFrame(() => withdrawRef.current?.focus());
              }}
            >
              {step === 'back' ? 'Resubmit for review' : 'Submit for review'}
            </button>
          )}
        </div>
      </div>

      {step === 'ready' && (
        <section className="notice a1">
          <span className="av" aria-hidden="true">
            B
          </span>
          <div>
            <h2>Ben reviews changes in this project</h2>
            <p>When you submit, Ben can merge your draft or send it back with a note.</p>
          </div>
        </section>
      )}
      {step === 'waiting' && (
        <section className="notice enter a1" role="status">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="mt-0.5 flex-none">
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          <div>
            <h2>Waiting for Ben’s review</h2>
            <p>Your draft is locked so Ben reads exactly what will be merged. Withdraw it if you want to keep writing.</p>
          </div>
        </section>
      )}
      {step === 'back' && (
        <section className="notice a1">
          <span className="av" aria-hidden="true">
            B
          </span>
          <div>
            <h2>Ben sent this back</h2>
            <p className="doc text-[17px] text-ink">“Please say how much better you expect them to be, then resubmit.”</p>
          </div>
        </section>
      )}

      <CarlDiff yours locked={step === 'waiting'} />
    </>
  );
}
