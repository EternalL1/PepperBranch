'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { LiveDraft } from '@/lib/data';
import { DOCX_TYPE, MAX_DOCX, uploadDocx } from '@/lib/docx/upload';
import { uploadDraftVersion } from '../actions';
import '../../document.css';

/**
 * Your draft of a Word document: download the file, edit it in Word or Google
 * Docs, then drop it anywhere on this page. Each upload is a new version of
 * the draft, and your changes open straight after.
 */
export function DraftUpload({
  ids,
  draft,
  documentHref,
  children,
}: {
  ids: { project: string; document: string };
  draft: LiveDraft['draft'];
  documentHref: string;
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
  const depth = useRef(0);
  const changesHref = `${documentHref}/write/${draft.id}/changes`;

  async function send(file: File) {
    setError('');
    if (!/\.docx$/i.test(file.name)) return setError(`${file.name} isn’t a Word file. Upload a .docx; from Google Docs, use File → Download → Microsoft Word.`);
    if (file.size > MAX_DOCX) return setError(`${file.name} is larger than 10 MB.`);
    setFile(file.name);
    startTransition(async () => {
      const path = await uploadDocx(ids.project, file);
      if (!path) {
        setError(`${file.name} couldn’t be uploaded. Check your connection and try again.`);
        return;
      }
      // On success the action opens your changes, so this only returns a problem.
      const result = await uploadDraftVersion(ids.project, ids.document, draft.id, { name: file.name, path });
      setError(result.error);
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

  const choose = (
    <label className={`btn primary${busy ? ' pointer-events-none opacity-60' : ''}`}>
      {busy ? 'Uploading…' : 'Upload your version'}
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

  return (
    <main className="wide">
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
            {choose}
          </div>
        )}
      </div>

      {draft.status === 'sent_back' && draft.reviewNote && (
        <section className="notice review-note">
          <div>
            <h2>Sent back to you</h2>
            <p className="doc text-[17px] text-ink">“{draft.reviewNote}”</p>
          </div>
        </section>
      )}

      {(busy || error) && (
        <p className={busy ? 'meta m-0' : 'alert m-0'} role={busy ? 'status' : 'alert'}>
          {busy ? `Uploading ${busy} and comparing it with your draft…` : error}
        </p>
      )}

      <div className="layout">
        <div className="min-w-0">{children}</div>
        <aside>
          {writable && (
            <section className="card card-b">
              <h2 className="m-0 mb-3 text-[1em] font-semibold">Update your draft</h2>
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
                  Drop the saved file anywhere on this page, or use <strong>Upload your version</strong>.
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
        </aside>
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
