'use client';

import { useState } from 'react';
import { Check } from '@/components/app/Check';
import { colour, type HistoryEntry } from '@/lib/demo';
import '../document.css';

/**
 * The version graph beside a list of versions; picking one shows its changes.
 * An older main version can be restored, as a new version, so nothing is lost.
 * Demo data: the restore isn't saved.
 */
export function History({ entries }: { entries: HistoryEntry[] }) {
  const [id, setId] = useState(entries[0].id);
  const [step, setStep] = useState<'' | 'ask' | 'done'>('');
  const entry = entries.find((e) => e.id === id)!;
  const current = id === entries[0].id;

  return (
    <div className="history">
      <section className="card graph" aria-label="Versions">
        <Graph />
        <ol>
          {entries.map((e) => (
            <li key={e.id} className={colour(e.by)}>
              <button
                className="ver"
                type="button"
                aria-pressed={e.id === id}
                onClick={() => {
                  setId(e.id);
                  setStep('');
                }}
              >
                <span className="txt">
                  <span className="msg">{e.message}</span>
                  <span className="meta">
                    {e.by.name}, {e.when}
                  </span>
                </span>
                {e.tag && <span className={`chip${e.main ? '' : ' by'}`}>{e.tag}</span>}
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section className={`card detail ${colour(entry.by)}`} aria-live="polite">
        <div className="detail-h">
          <span className="av" aria-hidden="true">
            {entry.by.name[0]}
          </span>
          <div>
            <h2>{entry.message}</h2>
            <span className="meta">
              {entry.by.name}, {entry.when}
            </span>
          </div>
        </div>
        {entry.changes.map(([before, after]) => (
          <div className="change" key={after}>
            {before && (
              <p className="doc">
                <del>{before}</del>
              </p>
            )}
            <p className="doc">
              <ins className="author-ins">{after}</ins>
            </p>
          </div>
        ))}
        <div className="foot">
          {current ? (
            <p className="meta m-0">This is the current main document.</p>
          ) : !entry.main ? (
            <p className="meta m-0">This version was saved in a draft.</p>
          ) : step === 'ask' ? (
            <>
              <p className="m-0">This adds the old text as a new version. Nothing gets deleted.</p>
              <div className="btn-row">
                <button className="btn primary" type="button" onClick={() => setStep('done')}>
                  Restore
                </button>
                <button className="btn quiet" type="button" onClick={() => setStep('')}>
                  Cancel
                </button>
              </div>
            </>
          ) : step === 'done' ? (
            <div className="done px-4! py-3!" role="status">
              <Check />
              <p>Restored as the newest version.</p>
            </div>
          ) : (
            <button className="btn self-start" type="button" onClick={() => setStep('ask')}>
              Restore this version
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

/** The branches, drawn for the seven demo versions: 64px rows, newest at the top. */
function Graph() {
  return (
    <svg aria-hidden="true" width="96" height="448" viewBox="0 0 96 448" fill="none" strokeWidth="2.5">
      <path d="M20 32V224M20 224V416" stroke="var(--ink)" />
      <path d="M20 32C20 72 76 56 76 96V160M76 160V288M76 288V352C76 392 20 376 20 416" stroke="var(--author-1)" />
      <path d="M48 96V160C48 200 20 184 20 224" stroke="var(--author-3)" />
      <path d="M20 224C20 264 48 248 48 288V352M48 352C48 392 20 376 20 416" stroke="var(--author-2)" />
      <g strokeWidth="3">
        <circle cx="20" cy="32" r="7" fill="var(--surface)" stroke="var(--ink)" />
        <circle cx="48" cy="96" r="7" fill="var(--author-3)" stroke="var(--author-3)" />
        <circle cx="76" cy="160" r="7" fill="var(--author-1)" stroke="var(--author-1)" />
        <circle cx="20" cy="224" r="7" fill="var(--surface)" stroke="var(--ink)" />
        <circle cx="76" cy="288" r="7" fill="var(--author-1)" stroke="var(--author-1)" />
        <circle cx="48" cy="352" r="7" fill="var(--author-2)" stroke="var(--author-2)" />
        <circle cx="20" cy="416" r="7" fill="var(--ink)" stroke="var(--ink)" />
      </g>
    </svg>
  );
}
