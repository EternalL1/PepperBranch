'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import type { LiveDraft } from '@/lib/data';
import { type Busy, BusyScreen, size } from '@/components/app/BusyScreen';

const HINT = 'Keep this tab open. A big file can take a minute on a slow connection.';
import { DOCX_TYPE, MAX_DOCX, uploadDocx } from '@/lib/docx/upload';
import { checkGoogleDoc, disconnectGoogle, updateFromGoogle, uploadDraftParts, uploadDraftVersion } from '../actions';
import { keepWordFile } from '../../wordFile';
import { changedFile } from './changedFile';
import '../../document.css';
import { SideColumn } from '@/components/app/SideColumn';
import { DeleteDraft } from './DeleteDraft';
import { toast } from '@/components/app/Toaster';

/**
 * Your draft of a Word document: download the file, edit it in Word or Google
 * Docs, then drop it anywhere on this page. Each upload is a new version of
 * the draft, and your changes open straight after.
 */
export function DraftUpload({
  ids,
  draft,
  documentHref,
  google,
  children,
}: {
  ids: { project: string; document: string };
  draft: LiveDraft['draft'];
  documentHref: string;
  /** Null when this site has no Google Drive set up; else your connected account, if any. */
  google: { account: { email: string | null } | null } | null;
  /** The draft's text as it stands, read-only. */
  children: React.ReactNode;
}) {
  const writable = draft.status === 'open' || draft.status === 'sent_back';
  const [over, setOver] = useState(false);
  const [file, setFile] = useState('');
  const [pending, startTransition] = useTransition();
  // While the upload runs, and until the changes page has opened.
  const busy = pending ? file : '';
  const [error, setError] = useState('');
  // The loading screen's steps, and the one under way.
  const [stage, setStage] = useState<Busy | null>(null);
  const depth = useRef(0);
  const path = usePathname();
  const back = GOOGLE_RESULTS[useSearchParams().get('google') ?? ''];
  const toasted = useRef(false);

  // Back from Google with good news: a toast, not a line that stays on the
  // page. Then the address loses ?google=, so a reload doesn't say it again.
  useEffect(() => {
    if (!back?.ok || toasted.current) return;
    toasted.current = true;
    toast(back.text);
    window.history.replaceState(null, '', path);
  }, [back, path]);
  const copy = draft.google?.current ? draft.google : null;
  const router = useRouter();
  // Whether your Google Doc has text that isn't in the draft yet; null until asked.
  const [edited, setEdited] = useState<boolean | null>(null);
  const [googleError, setGoogleError] = useState('');
  const asked = useRef(0);

  // When you come back from Google Docs: pick up a copy you just opened, and
  // see whether you edited it. At most every 10 seconds, so tab-hopping stays cheap.
  useEffect(() => {
    if (!writable || !google?.account) return;
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - asked.current < 10_000) return;
      asked.current = Date.now();
      router.refresh();
      if (!copy) return;
      void checkGoogleDoc(ids.project, ids.document, draft.id).then((r) => {
        if ('error' in r) return setGoogleError(r.error);
        setGoogleError('');
        setEdited(r.changed);
      });
    };
    check();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [writable, google?.account, copy, ids.project, ids.document, draft.id, router]);

  function update() {
    setError('');
    setFile('your Google Doc');
    setStage({ title: 'Updating from Google Docs', steps: ['Getting your Google Doc', 'Saving it and opening your changes'], at: 0 });
    startTransition(async () => {
      const result = await updateFromGoogle(ids.project, ids.document, draft.id);
      setStage(null);
      setError(result.error);
    });
  }
  const changesHref = `${documentHref}/write/${draft.id}/changes`;

  async function send(file: File) {
    setError('');
    if (!/\.docx$/i.test(file.name)) return setError(`${file.name} isn’t a Word file. Upload a .docx; from Google Docs, use File → Download → Microsoft Word.`);
    if (file.size > MAX_DOCX) return setError(`${file.name} is larger than 10 MB.`);
    setFile(file.name);
    const title = `Uploading ${file.name}`;
    const steps = (send: string) => ['Checking what changed', send, 'Saving it and opening your changes'];
    setStage({ title, steps: steps('Sending your changes'), at: 0 });
    const fail = (message: string) => {
      setStage(null);
      setError(message);
    };
    startTransition(async () => {
      // The new version's id, made here so the file is kept under it, and your
      // changes open without downloading it back.
      const version = crypto.randomUUID();
      await keepWordFile(file, `${documentHref}/download?version=${version}`);
      // Quickest: send only what changed since the version you edited from.
      const from = draft.file?.download;
      const changed = from && (await changedFile(file, `${documentHref}/download?version=${from}`, from, version));
      if (changed) {
        // One request sends and saves them, so they're one step.
        setStage({ title, steps: ['Checking what changed', `Sending your changes (${size(changed.size)}) and saving them`], at: 1 });
        // On success the action opens your changes, so this only returns a problem, or "send it all".
        const result = await uploadDraftParts(ids.project, ids.document, draft.id, changed.form);
        if (!result) return; // Saved: your changes are opening.
        if ('error' in result) return fail(result.error);
      }
      setStage({ title, steps: steps(`Sending the whole file (${size(file.size)})`), at: 1 });
      const path = await uploadDocx(ids.project, file);
      if (!path) return fail(`${file.name} couldn’t be uploaded. Check your connection and try again.`);
      setStage({ title, steps: steps(`Sending the whole file (${size(file.size)})`), at: 2 });
      // On success the action opens your changes, so this only returns a problem.
      const result = await uploadDraftVersion(ids.project, ids.document, draft.id, { name: file.name, path, version });
      if (result) fail(result.error);
    });
  }

  // Drop a file anywhere on the page. Counting enters and leaves keeps the
  // overlay up while the pointer crosses child elements.
  useEffect(() => {
    if (!writable) return;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current++;
      setOver(true);
    };
    const overPage = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setOver(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      const file = e.dataTransfer?.files[0];
      if (file && !busy) void send(file);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', overPage);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', overPage);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  });

  const picker = (text: ReactNode, className: string) => (
    <label className={`${className}${busy ? ' pointer-events-none opacity-60' : ''}`}>
      {text}
      <input
        type="file"
        accept={`.docx,${DOCX_TYPE}`}
        className="sr-only"
        disabled={!!busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void send(f);
        }}
      />
    </label>
  );
  // The one black button: Google Docs once it's connected, else uploading a Word file.
  const openInGoogle = (className: string) => (
    <form method="post" action="/google/open" target="_blank">
      <input type="hidden" name="project" value={ids.project} />
      <input type="hidden" name="document" value={ids.document} />
      <input type="hidden" name="draft" value={draft.id} />
      <button type="submit" className={className}>
        Open in Google Docs
      </button>
    </form>
  );

  return (
    <main className="wide" inert={!!busy}>
      {busy && stage && <BusyScreen hint={HINT} {...stage} />}
      <div className="page-head">
        <div>
          <h1>{draft.name}</h1>
          <p className="lede">Your private draft, started from version {draft.startedFrom}. Nobody else can see or change it.</p>
        </div>
        {writable && (
          <div className="actions">
            <Link className="btn" href={changesHref}>
              Review changes
            </Link>
            {copy ? (
              <button type="button" className="btn primary" disabled={!!busy} onClick={update}>
                {busy === 'your Google Doc' ? 'Updating…' : 'Update from Google Docs'}
              </button>
            ) : google?.account ? (
              openInGoogle('btn primary')
            ) : (
              picker(busy ? 'Uploading…' : 'Upload your version', 'btn primary')
            )}
          </div>
        )}
      </div>

      {draft.status === 'sent_back' && draft.reviewNote && (
        <section className="notice review-note">
          <div>
            <h2>Sent back to you</h2>
            <p className="doc whitespace-pre-line text-[17px] text-ink">“{draft.reviewNote}”</p>
          </div>
        </section>
      )}

      {/* One Update button, at the top; this says when it's worth pressing. */}
      {copy && edited && !busy && (
        <section className="notice">
          <div>
            <h2>Your Google Doc has new edits</h2>
            <p className="meta m-0">
              They aren’t in your draft yet. Use <strong>Update from Google Docs</strong> to bring them in and see what changed.
            </p>
          </div>
        </section>
      )}

      {googleError && !busy && !error && (
        <p className="alert m-0" role="alert">
          {googleError}
        </p>
      )}

      {/* "Connected, now open it" is stale once you have a copy. */}
      {/* Problems from Google stay on the page until you act; good news is a toast (above). */}
      {(busy || error || (back && !back.ok)) && (
        <p className={busy ? 'meta m-0' : 'alert m-0'} role={busy ? 'status' : 'alert'}>
          {busy ? `${busy === 'your Google Doc' ? 'Bringing back' : 'Uploading'} ${busy} and comparing it with your draft…` : error || back?.text}
        </p>
      )}

      <div className="layout">
        <div className="min-w-0">{children}</div>
        <SideColumn>
          {writable && google && (
            <section className="card card-b">
              <h2 className="m-0 mb-1 text-[1em] font-semibold">Edit in Google Docs</h2>
              {google.account ? (
                <>
                  <p className="meta m-0 mb-3">
                    {copy
                      ? 'Edit your copy in Google Docs; Google saves as you type. Then use Update from Google Docs, at the top.'
                      : draft.google
                        ? 'Your draft changed since you last opened it in Google Docs, so the button at the top opens a new copy with the newest text.'
                        : 'The button at the top makes a copy of your draft in your Google Drive and opens it.'}
                  </p>
                  {copy && openInGoogle('btn small')}
                  <p className={`meta m-0${copy ? ' mt-3' : ''}`}>
                    {google.account.email ? `Connected as ${google.account.email}. ` : 'Google Drive is connected. '}
                    <button type="button" className="link" onClick={() => void disconnectGoogle(path)}>
                      Disconnect
                    </button>
                  </p>
                </>
              ) : (
                <>
                  <p className="meta m-0 mb-3">Connect once, then open your draft in Google Docs and bring it back with one click. vDocs can only see the files it makes in your Drive.</p>
                  <a className="btn small" href={`/google/connect?next=${encodeURIComponent(path)}`}>
                    Connect Google Drive
                  </a>
                </>
              )}
            </section>
          )}
          {/* With Google Docs connected, Word is the exception: one line, not a card of steps. */}
          {writable && google?.account && (
            <p className="meta m-0 px-1">
              Prefer Word? <a href={`${documentHref}/download?version=${draft.file!.download}`}>Download .docx</a>, then drop the edited file on this page or{' '}
              {picker('upload it', 'cursor-pointer text-[var(--accent)] rounded-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent)]')}.
            </p>
          )}
          {writable && !google?.account && (
            <section className="card card-b">
              <h2 className="m-0 mb-3 text-[1em] font-semibold">{google ? 'Or use a Word file' : 'Update your draft'}</h2>
              <ol className="steps">
                <li>
                  <a className="btn small" href={`${documentHref}/download?version=${draft.file!.download}`}>
                    Download .docx
                  </a>
                  <span className="meta">{draft.versions.length ? 'Your newest upload.' : `Version ${draft.startedFrom} of the main document.`}</span>
                </li>
                <li>
                  Edit it in Word, or in Google Docs.
                  <span className="meta">In Google Docs, open it with File → Open → Upload; when you’re done, File → Download → Microsoft Word.</span>
                </li>
                <li>
                  <span>
                    Drop the saved file anywhere on this page, or use <strong>Upload your version</strong>.
                  </span>
                </li>
              </ol>
            </section>
          )}
          <section className="card">
            <div className="card-h">
              <h2>Versions in this draft</h2>
            </div>
            {draft.versions.length ? (
              <ol className="versions">
                {draft.versions.map((v) => (
                  <li key={v.id}>
                    <div>{v.note}</div>
                    <div className="meta">{v.when}</div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="meta m-0 px-5 pb-4">None yet. Each file you upload becomes one.</p>
            )}
          </section>
          <p className="meta m-0 px-1">
            When you’re ready, review your changes to send them to the main document. <Link href={documentHref}>Back to the main document</Link>
          </p>
          {writable && <DeleteDraft documentHref={documentHref} draftId={draft.id} name={draft.name} versions={draft.versions.length} />}
        </SideColumn>
      </div>

      {over && (
        <div className="drop-page" aria-hidden="true">
          <div>
            <strong>Drop to upload your version</strong>
            <span>A Word file (.docx)</span>
          </div>
        </div>
      )}
    </main>
  );
}

/** What to say when Google sends you back here. */
const GOOGLE_RESULTS: Record<string, { ok?: boolean; text: string }> = {
  // A toast: one short line. The next step is the black button at the top.
  connected: { ok: true, text: 'Google Drive connected' },
  cancelled: { text: 'Google Drive wasn’t connected, because you cancelled on Google’s page.' },
  'no-drive': { text: 'Google Drive wasn’t connected: on Google’s page, tick the box that lets vDocs see the files it makes.' },
  expired: { text: 'Connecting took too long. Try Connect Google Drive again.' },
  failed: { text: 'Google Drive didn’t answer. Try again in a moment.' },
  'not-connected': { text: 'vDocs can’t reach your Google Drive any more. Connect it again, then try again.' },
  locked: { text: 'This draft is waiting for review, so it can’t be changed now. Withdraw it first.' },
  'no-file': { text: 'This draft has no Word file to open in Google Docs.' },
};
