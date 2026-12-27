'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { SavedCloud } from '@/components/SavedCloud';
import { toast, toastProblem } from '@/components/app/Toaster';
import type { DraftVersionRow, LiveDraft } from '@/lib/data';
import { newId } from '@/lib/versioning/ids';
import { type Block, type Doc, normalizeRuns } from '@/lib/versioning/types';
import { SIGN_IN_AGAIN, attempt } from '@/lib/attempt';
import { type SavedVersion, saveDraft, saveVersion } from '../actions';
import { caretOffset, nodeToRuns, onEdgeLine, placeCaret, runsToHtml } from './blocks';
import '../../document.css';
import { SideColumn } from '@/components/app/SideColumn';
import { DeleteDraft } from './DeleteDraft';

type Style = 'paragraph' | 'h1' | 'h2' | 'h3';
type Status = 'saved' | 'saving' | 'error' | 'signed-out' | 'changed';
/**
 * What React renders: one row per block, with its runs as they were when its
 * element was built. `rev` changes when the element must be rebuilt.
 */
type Row = { id: string; type: Block['type']; level?: 1 | 2 | 3; runs: Block['runs']; rev: number };

const never = () => () => {};

const blank = (): Block => ({ id: newId(), type: 'paragraph', runs: [] });
const rowOf = (b: Block, rev = 0): Row => ({ id: b.id, type: b.type, level: b.level, runs: b.runs, rev });
const styleOf = (b: Pick<Block, 'type' | 'level'>): Style => (b.type === 'heading' ? (`h${b.level ?? 1}` as Style) : 'paragraph');
const textLength = (b: Block) => b.runs.reduce((n, r) => n + r.text.length, 0);

/**
 * Your own draft: the paper on its sheet, written block by block. Each
 * paragraph and heading keeps its permanent id, so later diffs and merges
 * line up. What you type is autosaved; "Name this version" keeps a named copy.
 */
export function DraftEditor({ draft, documentHref }: { draft: LiveDraft['draft']; documentHref: string }) {
  // The page keeps what you type when it gets the draft again, so a newer draft needs a new editor.
  const [shown, setShown] = useState(draft);
  return <Editor key={shown.rev} draft={shown} latest={draft} documentHref={documentHref} onNewer={setShown} />;
}

function Editor({ draft, latest, documentHref, onNewer }: { draft: LiveDraft['draft']; latest: LiveDraft['draft']; documentHref: string; onNewer: (d: LiveDraft['draft']) => void }) {
  const writable = draft.status === 'open' || draft.status === 'sent_back';
  // The text shows before the page's script runs. Typing waits for it, or those words would never be saved.
  const ready = useSyncExternalStore(never, () => true, () => false);
  // The document itself lives in a ref: typing updates it without re-rendering the block being typed in.
  const [initial] = useState<Doc>(() => (draft.content.length ? structuredClone(draft.content) : [blank()]));
  const doc = useRef<Doc>(initial);
  const [rows, setRows] = useState<Row[]>(() => initial.map((b) => rowOf(b)));
  const els = useRef(new Map<string, HTMLElement>());
  const focusNext = useRef<{ id: string; at: number } | null>(null);
  const [current, setCurrent] = useState<{ id: string; style: Style; bold: boolean; italic: boolean } | null>(null);

  const [status, setStatus] = useState<Status>('saved');
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  // Which rev the draft could be at: its last known one, then any save whose reply never came.
  const revs = useRef([draft.rev]);
  // Every rev this page has seen or made. Any other means the draft changed somewhere else.
  const known = useRef(new Set([draft.rev]));
  // It did, so nothing more is saved from here: that would undo the newer changes.
  const stopped = useRef(false);

  const [versions, setVersions] = useState<DraftVersionRow[]>(draft.versions);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const [savingVersion, setSavingVersion] = useState(false);
  const noteRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [opening, startOpening] = useTransition();
  // Why the last save didn't work, for when you try to leave.
  const problem = useRef<'error' | 'signed-out'>('error');

  const nextRev = useCallback(() => {
    const step = { from: [...revs.current], rev: crypto.randomUUID() as string };
    revs.current.push(step.rev);
    known.current.add(step.rev);
    return step;
  }, []);

  const stop = useCallback(() => {
    clearTimeout(timer.current);
    stopped.current = true;
    dirty.current = true;
    setStatus('changed');
  }, []);

  // The server sent a newer draft (after you withdrew it, say). With nothing unsaved here, show it.
  useEffect(() => {
    if (!known.current.has(latest.rev) && !dirty.current) onNewer(latest);
  }, [latest, onNewer]);

  // Saves run one after another, so an older save never lands after a newer one.
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (!dirty.current || stopped.current) return queue.current;
    queue.current = queue.current.then(async () => {
      // The save before this one may have taken these words with it, or found a newer draft.
      if (!dirty.current || stopped.current) return;
      dirty.current = false;
      const step = nextRev();
      // A dropped connection throws. Uncaught, it would end the queue and no later save would run.
      const saved = await attempt(() => saveDraft(draft.id, structuredClone(doc.current), step), (message) => (message === SIGN_IN_AGAIN ? 'signed-out' : 'failed'));
      if (saved === 'changed') return stop();
      if (saved === 'saved') {
        revs.current = [step.rev];
        if (!dirty.current) setStatus('saved');
        return;
      }
      dirty.current = true;
      problem.current = saved === 'signed-out' ? 'signed-out' : 'error';
      setStatus(problem.current);
    });
    return queue.current;
  }, [draft.id, nextRev, stop]);

  const changed = useCallback(() => {
    dirty.current = true;
    if (stopped.current) return;
    setStatus('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 900);
  }, [flush]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      void flush();
    };
  }, [flush]);

  // After a split, join or style change, put the caret where it belongs.
  useLayoutEffect(() => {
    const f = focusNext.current;
    if (!f) return;
    const el = els.current.get(f.id);
    if (el) placeCaret(el, f.at);
    focusNext.current = null;
  }, [rows]);

  useEffect(() => {
    if (asking) noteRef.current?.focus();
  }, [asking]);

  // Bold and italic buttons show what's under the caret.
  useEffect(() => {
    const update = () => {
      const sel = window.getSelection();
      const node = sel?.anchorNode;
      const el = node && (node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement)?.closest<HTMLElement>('[data-block]');
      if (!el) return;
      const b = doc.current.find((x) => x.id === el.dataset.block);
      if (b) setCurrent({ id: b.id, style: styleOf(b), bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic') });
    };
    document.addEventListener('selectionchange', update);
    return () => document.removeEventListener('selectionchange', update);
  }, []);

  const index = (id: string) => doc.current.findIndex((b) => b.id === id);

  function read(id: string) {
    const el = els.current.get(id);
    const b = doc.current[index(id)];
    if (el && b) b.runs = nodeToRuns(el);
  }

  function onInput(id: string) {
    read(id);
    changed();
  }

  /** Enter: everything after the caret moves to a new paragraph below. */
  function split(id: string) {
    const el = els.current.get(id);
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!range.collapsed) range.deleteContents();
    const after = document.createRange();
    after.setStart(range.startContainer, range.startOffset);
    after.setEnd(el, el.childNodes.length);
    const tail = nodeToRuns(after.extractContents());
    const i = index(id);
    doc.current[i].runs = nodeToRuns(el);
    const next: Block = { id: newId(), type: 'paragraph', runs: tail };
    doc.current.splice(i + 1, 0, next);
    focusNext.current = { id: next.id, at: 0 };
    setRows((r) => [...r.slice(0, i), rowOf(doc.current[i], r[i].rev + 1), rowOf(next), ...r.slice(i + 1)]);
    changed();
  }

  /** Backspace at the start of a block: join it onto the end of the one above. */
  function joinUp(id: string) {
    const i = index(id);
    if (i <= 0) return false;
    read(id);
    const prev = doc.current[i - 1];
    const at = textLength(prev);
    prev.runs = normalizeRuns([...prev.runs, ...doc.current[i].runs]);
    doc.current.splice(i, 1);
    focusNext.current = { id: prev.id, at };
    setRows((r) => [...r.slice(0, i - 1), rowOf(prev, r[i - 1].rev + 1), ...r.slice(i + 1)]);
    changed();
    return true;
  }

  function setStyle(id: string, style: Style) {
    const i = index(id);
    const el = els.current.get(id);
    if (i < 0) return;
    read(id);
    const b = doc.current[i];
    if (style === 'paragraph') {
      b.type = 'paragraph';
      delete b.level;
    } else {
      b.type = 'heading';
      b.level = Number(style[1]) as 1 | 2 | 3;
    }
    focusNext.current = { id, at: (el && caretOffset(el)) ?? textLength(b) };
    setRows((r) => r.map((x, k) => (k === i ? rowOf(b, x.rev + 1) : x)));
    setCurrent((c) => (c && c.id === id ? { ...c, style } : c));
    changed();
  }

  function format(command: 'bold' | 'italic') {
    if (!current) return;
    document.execCommand('styleWithCSS', false, 'false');
    document.execCommand(command);
    onInput(current.id);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLElement>, id: string) {
    const el = e.currentTarget;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && (e.key === 'b' || e.key === 'i')) {
      e.preventDefault();
      format(e.key === 'b' ? 'bold' : 'italic');
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      split(id);
      return;
    }
    const sel = window.getSelection();
    const atStart = sel?.isCollapsed && caretOffset(el) === 0;
    if (e.key === 'Backspace' && atStart) {
      // A heading turns back into a paragraph first, as in most editors.
      const b = doc.current[index(id)];
      if (b?.type === 'heading') {
        e.preventDefault();
        setStyle(id, 'paragraph');
      } else if (joinUp(id)) e.preventDefault();
      return;
    }
    const i = index(id);
    if (e.key === 'ArrowUp' && i > 0 && onEdgeLine(el, 'first')) {
      e.preventDefault();
      const prev = doc.current[i - 1];
      placeCaret(els.current.get(prev.id)!, textLength(prev));
    } else if (e.key === 'ArrowDown' && i < doc.current.length - 1 && onEdgeLine(el, 'last')) {
      e.preventDefault();
      placeCaret(els.current.get(doc.current[i + 1].id)!, 0);
    }
  }

  /** Pasting keeps the words, not the formatting; each line becomes its own paragraph. */
  function onPaste(e: React.ClipboardEvent<HTMLElement>, id: string) {
    e.preventDefault();
    const lines = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').split(/\n+/);
    if (lines.length === 1) {
      document.execCommand('insertText', false, lines[0]);
      return;
    }
    document.execCommand('insertText', false, lines[0]);
    const el = els.current.get(id);
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    const after = document.createRange();
    after.setStart(sel.getRangeAt(0).startContainer, sel.getRangeAt(0).startOffset);
    after.setEnd(el, el.childNodes.length);
    const tail = nodeToRuns(after.extractContents());
    const i = index(id);
    doc.current[i].runs = nodeToRuns(el);
    const middle = lines.slice(1, -1).map((t): Block => ({ id: newId(), type: 'paragraph', runs: t.trim() ? [{ text: t }] : [] }));
    const last = lines[lines.length - 1];
    const end: Block = { id: newId(), type: 'paragraph', runs: normalizeRuns([{ text: last }, ...tail]) };
    doc.current.splice(i + 1, 0, ...middle, end);
    focusNext.current = { id: end.id, at: last.length };
    setRows((r) => [...r.slice(0, i), rowOf(doc.current[i], r[i].rev + 1), ...middle.map((b) => rowOf(b)), rowOf(end), ...r.slice(i + 1)]);
    changed();
  }

  /** Save what's on the page, then look over the changes before submitting or merging. */
  async function reviewChanges() {
    setLeaving(true);
    await flush();
    if (dirty.current) {
      setLeaving(false);
      if (!stopped.current) toastProblem(problem.current === 'signed-out' ? SIGN_IN_AGAIN : 'Your latest changes aren’t saved yet. Check your connection and try again.');
      return;
    }
    // The page is kept as it was for when you come back, so the button must be ready again.
    setLeaving(false);
    startOpening(() => router.push(`${documentHref}/write/${draft.id}/changes`));
  }

  async function keepVersion() {
    if (!note.trim()) {
      setNoteError('Add a short note first.');
      noteRef.current?.focus();
      return;
    }
    setSavingVersion(true);
    clearTimeout(timer.current);
    // In line with the autosaves. What you type meanwhile is dirty again, so the next autosave takes it.
    const work = queue.current.then(async (): Promise<SavedVersion | undefined> => {
      if (stopped.current) return;
      const unsaved = dirty.current;
      dirty.current = false;
      const step = nextRev();
      const result: SavedVersion = await attempt(() => saveVersion(draft.id, structuredClone(doc.current), note, step), (error) => ({ error }));
      if (!('error' in result)) {
        revs.current = [step.rev];
        if (!dirty.current) setStatus('saved');
      } else if (result.changed) stop();
      else if (unsaved || dirty.current) {
        dirty.current = true;
        problem.current = result.error === SIGN_IN_AGAIN ? 'signed-out' : 'error';
        setStatus(problem.current);
      }
      return result;
    });
    queue.current = work;
    const result = await work;
    setSavingVersion(false);
    if (!result) return;
    if ('error' in result) {
      setNoteError(result.error);
      return;
    }
    setVersions((v) => [{ id: result.id, note: result.note, when: 'Just now' }, ...v]);
    toast(`Named this version “${result.note}”`);
    setNote('');
    setAsking(false);
  }

  const statusText = { saved: 'Saved', saving: 'Saving…', error: 'Not saved. Check your connection.', 'signed-out': 'Not saved. You’re signed out.', changed: 'Not saved.' }[status];

  return (
    <main className="wide">
      <div className="page-head">
        <div>
          <h1>{draft.name}</h1>
          <p className="lede">
            Your private draft, started from version {draft.startedFrom}. Nobody else can see or change it.
          </p>
        </div>
        {writable && (
          <div className="actions">
            <button className="btn" type="button" disabled={status === 'changed'} onClick={() => setAsking(true)} aria-expanded={asking}>
              Name this version
            </button>
            <button className="btn primary" type="button" disabled={leaving || opening || status === 'changed'} onClick={() => void reviewChanges()}>
              {leaving ? 'Saving…' : opening ? 'Opening…' : 'Review changes'}
            </button>
          </div>
        )}
      </div>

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
              dirty.current = false;
              window.location.reload();
            }}
          >
            Open the newest draft
          </button>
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
                  value={current?.style ?? 'paragraph'}
                  disabled={!current}
                  onChange={(e) => current && setStyle(current.id, e.target.value as Style)}
                >
                  <option value="paragraph">Paragraph</option>
                  <option value="h1">Heading 1</option>
                  <option value="h2">Heading 2</option>
                  <option value="h3">Heading 3</option>
                </select>
                <button type="button" aria-label="Bold" title="Bold (⌘B)" aria-pressed={!!current?.bold} disabled={!current} onMouseDown={(e) => e.preventDefault()} onClick={() => format('bold')}>
                  <strong>B</strong>
                </button>
                <button type="button" aria-label="Italic" title="Italic (⌘I)" aria-pressed={!!current?.italic} disabled={!current} onMouseDown={(e) => e.preventDefault()} onClick={() => format('italic')}>
                  <em>I</em>
                </button>
              </div>
              <span className={`saved${status === 'saved' || status === 'saving' ? '' : ' text-danger'}`} role="status">
                {(status === 'saved' || status === 'saving') && <SavedCloud saving={status === 'saving'} size={18} />}
                <span>
                  {statusText}
                  {status === 'error' && <span className="wide-only"> It will try again as you type.</span>}
                  {status === 'signed-out' && <span className="wide-only"> Sign in again in a new tab, then keep typing here.</span>}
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
          <article className="sheet writing" aria-label={`${draft.name}, your draft`}>
            {rows.map((row) => (
              <EditableBlock
                key={`${row.id}:${row.rev}`}
                row={row}
                editable={writable && ready}
                placeholder={rows.length === 1 ? 'Start writing…' : undefined}
                bind={(el) => {
                  els.current.set(row.id, el);
                  // A rebuilt block's old element may be cleaned up after the new one is in place.
                  return () => {
                    if (els.current.get(row.id) === el) els.current.delete(row.id);
                  };
                }}
                onInput={() => onInput(row.id)}
                onKeyDown={(e) => onKeyDown(e, row.id)}
                onPaste={(e) => onPaste(e, row.id)}
              />
            ))}
          </article>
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
              <p className="meta m-0 px-5 pb-4">None yet. Name one when you reach a good point, with a note on what you changed.</p>
            )}
          </section>
          <p className="meta m-0 px-1">
            When you’re ready, review your changes to send them to the main document. <Link href={documentHref}>Back to the main document</Link>
          </p>
          {writable && <DeleteDraft documentHref={documentHref} draftId={draft.id} name={draft.name} versions={versions.length} />}
        </SideColumn>
      </div>
    </main>
  );
}

/**
 * One paragraph or heading. Its text comes with the page, and is then left
 * to the browser: row.runs never changes for a key, so React never sets it again.
 */
function EditableBlock({
  row,
  editable,
  placeholder,
  bind,
  onInput,
  onKeyDown,
  onPaste,
}: {
  row: Row;
  editable: boolean;
  placeholder?: string;
  bind: (el: HTMLElement) => () => void;
  onInput: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void;
  onPaste: (e: React.ClipboardEvent<HTMLElement>) => void;
}) {
  const Tag = row.type === 'heading' ? (`h${(row.level ?? 1) + 1}` as 'h2' | 'h3' | 'h4') : 'p';
  return (
    <Tag
      ref={(el: HTMLElement | null) => (el ? bind(el) : undefined)}
      className={row.type === 'heading' ? undefined : 'read'}
      data-block={row.id}
      data-placeholder={placeholder}
      contentEditable={editable}
      suppressContentEditableWarning
      dangerouslySetInnerHTML={{ __html: runsToHtml(row.runs) }}
      spellCheck
      onInput={onInput}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
    />
  );
}
