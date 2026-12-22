'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { SavedCloud } from '@/components/SavedCloud';
import { toast } from '@/components/app/Toaster';
import { colour, type DraftVersion, type HistoryEntry, type Section } from '@/lib/demo';
import './document.css';
import { SideColumn } from '@/components/app/SideColumn';

type Draft = { name: string; title: string; startedFrom: { version: number }; sections: Section[]; versions: DraftVersion[] };

/**
 * Ben's draft: the paper on a sheet, autosave, and "Save version" with a short
 * note. Demo data: edits and versions live on this page until the database.
 */
/**
 * `upstream` is what was merged into main after the draft started; `startText`
 * is the text of the main version the draft started from, one entry per section.
 */
export function Editor({ draft, upstream, startText, documentTitle, base }: { draft: Draft; upstream: HistoryEntry; startText: string[]; documentTitle: string; base: string }) {
  // A merged change clashes when the draft changed that same sentence too.
  const clashes = upstream.changes.map(([before]) => {
    const i = startText.indexOf(before);
    return i >= 0 && draft.sections[i] !== undefined && draft.sections[i].text !== startText[i];
  });
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [versions, setVersions] = useState(draft.versions);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState(false);
  const noteRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (asking) noteRef.current?.focus();
  }, [asking]);

  // "Saving…" while typing, "Saved" once the typing pauses.
  function onType() {
    setSaving(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaving(false), 600);
  }

  function saveVersion() {
    if (!note.trim()) {
      setNoteError(true);
      noteRef.current?.focus();
      return;
    }
    const saved = { note: note.trim(), when: 'Just now' };
    setVersions((v) => [saved, ...v]);
    toast(`Saved “${saved.note}” as a version`, { label: 'Undo', run: () => setVersions((v) => v.filter((x) => x !== saved)) });
    setNote('');
    setAsking(false);
  }

  function cancel() {
    setAsking(false);
    setNoteError(false);
  }

  return (
    <main className="wide">
      <div className="page-head">
        <div>
          <h1>{draft.name}</h1>
          <p className="lede">
            Your private draft, started from version {draft.startedFrom.version}. Nobody else can change it.{' '}
            <span className="saved" role="status">
              <SavedCloud saving={saving} size={18} />
              {saving ? 'Saving…' : 'Saved'}
            </span>
          </p>
        </div>
        <div className="actions">
          <button className="btn" type="button" onClick={() => setAsking(true)} aria-expanded={asking}>
            Save version
          </button>
          <Link className="btn primary" href={`${base}/review`}>
            Review changes
          </Link>
        </div>
      </div>

      <div className="layout">
        <article className="sheet" aria-label={`${documentTitle}, your draft`}>
          <p className="doc-title">{draft.title}</p>
          {draft.sections.map((s) => (
            <div key={s.id}>
              <h2 id={`h-${s.id}`}>{s.heading}</h2>
              <textarea className="para" aria-labelledby={`h-${s.id}`} defaultValue={s.text} rows={1} onInput={onType} />
            </div>
          ))}
        </article>

        <SideColumn>
          {asking && (
            <section className="card card-b field enter">
              <label htmlFor="note">What did you change?</label>
              <input
                ref={noteRef}
                id="note"
                type="text"
                placeholder="Fix the survey details"
                value={note}
                aria-invalid={noteError || undefined}
                aria-describedby={noteError ? 'note-error' : undefined}
                onChange={(e) => {
                  setNote(e.target.value);
                  setNoteError(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveVersion();
                  if (e.key === 'Escape') cancel();
                }}
              />
              {noteError && (
                <p className="alert" role="alert" id="note-error">
                  Add a short note first.
                </p>
              )}
              <div className="btn-row">
                <button className="btn primary" type="button" onClick={saveVersion}>
                  Save
                </button>
                <button className="btn quiet" type="button" onClick={cancel}>
                  Cancel
                </button>
              </div>
            </section>
          )}
          <section className={`notice ${colour(upstream.by)}`}>
            <span className="av" aria-hidden="true">
              {upstream.by.name[0]}
            </span>
            <div className="min-w-0 flex-1">
              <h2>The main document has changed</h2>
              <p>
                {upstream.by.name} merged changes into it after you started. You can keep writing and bring them together when you merge.
              </p>
              <button className="btn small mt-3" type="button" aria-expanded={previewing} aria-controls="upstream" onClick={() => setPreviewing((v) => !v)}>
                {previewing ? 'Hide changes' : 'Preview changes'}
              </button>
              {previewing && (
                <div id="upstream" className="upstream">
                  {upstream.changes.map(([before, after], i) => (
                    <div key={after}>
                      {before && (
                        <p className="doc">
                          <del>{before}</del>
                        </p>
                      )}
                      <p className="doc">
                        <ins className="author-ins">{after}</ins>
                      </p>
                      {/* Say so now, not only at merge time. */}
                      {clashes[i] && <p className="meta">You changed this sentence too, so you’ll choose between them when you merge.</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
          <section className="card">
            <div className="card-h">
              <h2>Versions in this draft</h2>
            </div>
            <ol className="versions">
              {versions.map((v, i) => (
                <li key={`${v.note}-${versions.length - i}`}>
                  <div>{v.note}</div>
                  <div className="meta">{v.when}</div>
                </li>
              ))}
            </ol>
          </section>
          <p className="meta m-0 px-1">Sample draft: your edits stay on this page until the database arrives.</p>
        </SideColumn>
      </div>
    </main>
  );
}
