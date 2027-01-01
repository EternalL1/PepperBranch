'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { SavedCloud } from '@/components/SavedCloud';
import { SideColumn } from '@/components/app/SideColumn';
import { useBriefly } from '@/components/app/Said';
import { toast } from '@/components/app/Toaster';
import { SIGN_IN_AGAIN } from '@/lib/attempt';
import type { DraftVersionRow, LiveDraft } from '@/lib/data';
import { type Doc, blockText } from '@/lib/versioning/types';
import '../../document.css';
import { DraftLinks } from './DraftLinks';
import { type Style, blank } from './edits';
import { Saver, forgetCopy, readCopy, unsavedSaver } from './saver';
import { type Around, Surface, docToHtml } from './surface';

const never = () => () => {};

/**
 * Your own draft: the paper on its sheet (surface.ts). Each paragraph and
 * heading keeps its permanent id, so later diffs and merges line up. What you
 * type is autosaved (saver.ts); "Name this version" keeps a named copy.
 */
export function DraftEditor({ draft, documentHref }: { draft: LiveDraft['draft']; documentHref: string }) {
  // The page keeps what you type when it gets the draft again, so a newer draft needs a new editor.
  const [open, setOpen] = useState(() => ({ draft, saver: start(draft) }));
  // Words kept from an earlier visit, that can't go in because the draft has changed since.
  const [kept, setKept] = useState<Doc | null>(null);

  // Words that weren't saved when you left, still being tried, or kept in this browser.
  useEffect(() => {
    const { saver } = open;
    const trying = unsavedSaver(draft.id);
    if (trying === saver) return;
    // The browser's storage can only be read here, once the page is up.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (trying) return setOpen({ draft, saver: trying });
    const copy = readCopy(draft.id);
    if (!copy) return;
    if (JSON.stringify(copy.content) === JSON.stringify(saver.doc)) return forgetCopy(draft.id);
    if (!copy.from.includes(draft.rev)) return setKept(copy.content);
    const back = start(draft);
    back.change(copy.content);
    setOpen({ draft, saver: back });
    toast('Brought back what you typed here before');
    // Only when the draft is opened, not each time the editor changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.id]);

  // The server sent a newer draft (after you withdrew it, say). With nothing unsaved here, show it.
  const { saver } = open;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!saver.known.has(draft.rev) && !saver.dirty) setOpen({ draft, saver: start(draft) });
  }, [draft, saver]);

  return (
    <Editor
      key={saver.key}
      draft={open.draft}
      name={draft.name}
      saver={saver}
      documentHref={documentHref}
      kept={kept}
      onKeptDone={() => {
        forgetCopy(draft.id);
        setKept(null);
      }}
    />
  );
}

const start = (draft: LiveDraft['draft']) => new Saver(draft, draft.content.length ? draft.content : [blank()]);

function Editor({ draft, name, saver, documentHref, kept, onKeptDone }: { draft: LiveDraft['draft']; name: string; saver: Saver; documentHref: string; kept: Doc | null; onKeptDone: () => void }) {
  const writable = draft.status === 'open' || draft.status === 'sent_back';
  // The text shows before the page's script runs. Typing waits for it, or those words would never be saved.
  const ready = useSyncExternalStore(never, () => true, () => false);
  const status = useSyncExternalStore(saver.subscribe, () => saver.status, () => 'saved' as const);
  const [around, setAround] = useState<Around | null>(null);
  const paper = useRef<HTMLElement>(null);
  const surface = useRef<Surface>(null);
  // React draws the text once, then leaves it to the surface.
  const [html] = useState(() => ({ __html: docToHtml(saver.doc) }));
  const [first] = useState(saver.doc);

  const [versions, setVersions] = useState<DraftVersionRow[]>(draft.versions);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const [savingVersion, setSavingVersion] = useState(false);
  const noteRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  // "Review changes" was pressed, but what you typed isn't saved.
  const [stuck, setStuck] = useState(false);
  const [named, showNamed] = useBriefly();
  const [copied, showCopied] = useBriefly();
  const [copyFailed, setCopyFailed] = useState(false);
  const [opening, startOpening] = useTransition();

  // The page is hidden, not gone, when you go to another one: this runs again when you're back.
  useEffect(() => {
    if (!writable || !ready || !paper.current) return;
    surface.current ??= new Surface(
      first,
      (doc) => saver.change(doc),
      (next) => setAround((a) => (a && a.style === next.style && a.bold === next.bold && a.italic === next.italic ? a : next)),
    );
    const detach = surface.current.attach(paper.current);
    if (surface.current.doc !== saver.doc) surface.current.load(saver.doc);
    saver.back();
    return () => {
      detach();
      saver.leave();
    };
  }, [writable, ready, saver, first]);

  useEffect(() => {
    if (asking) noteRef.current?.focus();
  }, [asking]);

  /** Save what's on the page, then look over the changes before submitting or merging. */
  async function reviewChanges() {
    setLeaving(true);
    setStuck(false);
    await saver.flush();
    // The page is kept as it was for when you come back, so the button must be ready again.
    setLeaving(false);
    if (saver.dirty) return setStuck(true);
    startOpening(() => router.push(`${documentHref}/write/${draft.id}/changes`));
  }

  async function keepVersion() {
    if (!note.trim()) {
      setNoteError('Add a short note first.');
      noteRef.current?.focus();
      return;
    }
    setSavingVersion(true);
    const result = await saver.version(note);
    setSavingVersion(false);
    if (!result) return;
    if ('error' in result) {
      setNoteError(result.error);
      return;
    }
    setVersions((v) => [{ id: result.id, note: result.note, when: 'Just now' }, ...v]);
    showNamed();
    setNote('');
    setAsking(false);
  }

  const statusText = { saved: 'Saved', saving: 'Saving…', error: 'Not saved. Check your connection.', 'signed-out': 'Not saved. You’re signed out.', changed: 'Not saved.' }[status];

  return (
    <main className="wide">
      <div className="page-head">
        <div>
          <h1>{name}</h1>
          <p className="lede">Only you can see this draft. Started from version {draft.startedFrom}.</p>
        </div>
        {writable && (
          <div className="actions">
            <button className="btn" type="button" disabled={status === 'changed'} onClick={() => setAsking(true)} aria-expanded={asking} aria-live="polite">
              {named ? 'Named' : 'Name this version'}
            </button>
            <button className="btn primary" type="button" disabled={leaving || opening || status === 'changed'} onClick={() => void reviewChanges()}>
              {leaving ? 'Saving…' : opening ? 'Opening…' : 'Review changes'}
            </button>
          </div>
        )}
      </div>

      {stuck && status !== 'saved' && status !== 'changed' && (
        <p className="alert sm:text-right" role="alert">
          {status === 'signed-out' ? SIGN_IN_AGAIN : 'Your latest changes aren’t saved yet. Check your connection and try again.'}
        </p>
      )}

      {status === 'changed' && (
        <section className="notice scroll-mt-24 max-sm:flex-col" role="alert" id="newer-draft">
          <div>
            <h2>This draft changed somewhere else</h2>
            <p>You edited it in another tab or on another device, so what you type here isn’t saved anymore. Copy anything you want to keep, then open the newest draft.</p>
          </div>
          <button
            className="btn primary"
            type="button"
            onClick={() => {
              saver.discard();
              window.location.reload();
            }}
          >
            Open the newest draft
          </button>
        </section>
      )}

      {kept && status !== 'changed' && (
        <section className="notice max-sm:flex-col">
          <div>
            <h2>Words from an earlier visit weren’t saved</h2>
            <p>This draft has changed since, so they aren’t in it. Copy them if you still need them.</p>
            {copyFailed && (
              <p className="alert mt-1" role="alert">
                Your browser didn’t allow copying. Try again.
              </p>
            )}
          </div>
          <div className="btn-row">
            <button className="btn" type="button" onClick={onKeptDone}>
              Discard
            </button>
            <button
              className="btn primary"
              type="button"
              aria-live="polite"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(kept.map(blockText).join('\n'));
                  setCopyFailed(false);
                  showCopied();
                } catch {
                  setCopyFailed(true);
                }
              }}
            >
              {copied ? 'Copied' : 'Copy them'}
            </button>
          </div>
        </section>
      )}

      {draft.status === 'sent_back' && draft.reviewNote && (
        <section className="notice review-note">
          <div>
            <h2>Sent back to you</h2>
            <p className="doc whitespace-pre-line text-[17px] text-ink">“{draft.reviewNote}”</p>
          </div>
        </section>
      )}

      {asking && (
        <section className="card card-b field enter version-note">
          <label htmlFor="note">What did you change?</label>
          <input
            ref={noteRef}
            id="note"
            type="text"
            maxLength={200}
            placeholder="Fix the survey details"
            value={note}
            aria-invalid={!!noteError || undefined}
            aria-describedby={noteError ? 'note-error' : undefined}
            onChange={(e) => {
              setNote(e.target.value);
              setNoteError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void keepVersion();
              if (e.key === 'Escape') setAsking(false);
            }}
          />
          {noteError && (
            <p className="alert" role="alert" id="note-error">
              {noteError}
            </p>
          )}
          <div className="btn-row">
            <button className="btn primary" type="button" disabled={savingVersion} onClick={() => void keepVersion()}>
              {savingVersion ? 'Saving…' : 'Save'}
            </button>
            <button className="btn quiet" type="button" onClick={() => setAsking(false)}>
              Cancel
            </button>
          </div>
        </section>
      )}

      <div className="layout">
        <div className="min-w-0">
          {writable && (
            // Stays on screen as you scroll, so it also says whether your writing is saved.
            <div className="format-bar">
              <div className="contents" role="toolbar" aria-label="Formatting">
                <select
                  aria-label="Text style"
                  value={around?.style ?? 'paragraph'}
                  disabled={!around}
                  onChange={(e) => surface.current?.style(e.target.value as Style)}
                >
                  <option value="paragraph">Paragraph</option>
                  <option value="h1">Heading 1</option>
                  <option value="h2">Heading 2</option>
                  <option value="h3">Heading 3</option>
                </select>
                <button type="button" aria-label="Bold" title="Bold (⌘B)" aria-pressed={!!around?.bold} disabled={!around} onMouseDown={(e) => e.preventDefault()} onClick={() => surface.current?.format('bold')}>
                  <strong>B</strong>
                </button>
                <button type="button" aria-label="Italic" title="Italic (⌘I)" aria-pressed={!!around?.italic} disabled={!around} onMouseDown={(e) => e.preventDefault()} onClick={() => surface.current?.format('italic')}>
                  <em>I</em>
                </button>
              </div>
              <span className={`saved${status === 'saved' || status === 'saving' ? '' : ' text-danger'}`} role="status">
                {(status === 'saved' || status === 'saving') && <SavedCloud saving={status === 'saving'} size={18} />}
                <span>
                  {statusText}
                  {status === 'error' && <span className="wide-only"> vDocs keeps trying.</span>}
                  {status === 'signed-out' && <span className="wide-only"> Sign in again in a new tab, then come back here.</span>}
                  {/* In a long draft the note about it is off screen, above. */}
                  {status === 'changed' && (
                    <>
                      {' '}
                      <a href="#newer-draft">See why</a>
                    </>
                  )}
                </span>
              </span>
            </div>
          )}
          <article
            ref={paper}
            className="sheet writing"
            aria-label={`${name}, your draft`}
            {...(writable && ready && { role: 'textbox', 'aria-multiline': true })}
            contentEditable={writable && ready}
            suppressContentEditableWarning
            spellCheck
            dangerouslySetInnerHTML={html}
          />
        </div>

        <SideColumn>
          <section className="card">
            <div className="card-h">
              <h2>Versions in this draft</h2>
            </div>
            {versions.length ? (
              <ol className="versions">
                {versions.map((v) => (
                  <li key={v.id}>
                    <div>{v.note}</div>
                    <div className="meta">{v.when}</div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="meta m-0 px-[22px] pb-5">None yet. Name one when you reach a good point, with a note on what you changed.</p>
            )}
          </section>
          <div className="meta side-note">
            <p className="m-0">When you’re ready, review your changes to send them to the main document.</p>
            <Link className="back" href={documentHref}>
              <span aria-hidden="true">←</span> Back to the main document
            </Link>
          </div>
          {writable && <DraftLinks documentHref={documentHref} draftId={draft.id} name={name} versions={versions.length} onDeleting={(deleting) => saver.hold(deleting)} />}
        </SideColumn>
      </div>
    </main>
  );
}
