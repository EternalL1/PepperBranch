'use client';

import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { Check } from '@/components/app/Check';
import { BusyScreen, size } from '@/components/app/BusyScreen';
import { attempt } from '@/lib/attempt';
import { FILES, kindOf } from '@/lib/files';
import { MAX_DOCX, uploadFile } from '@/lib/docx/upload';
import { keepWordFile } from '../[doc]/wordFile';
import { createDocument } from './actions';
import './new-document.css';

const OK_TYPES = /\.(docx|xlsx|md|txt)$/i;
const isStored = (f: File) => !!kindOf(f.name);
/** Markdown and text are read here and sent to the server, which takes at most 1 MB. Word and Excel files go straight to storage. */
const MAX_TEXT = 900 * 1024;

/**
 * Pick a file, then a title, which the file fills in. In a real
 * project the document is created and opened; in the practice project nothing is
 * saved, and the page says so instead of pretending.
 */
export function NewDocumentForm({ project }: { project: { id: string; name: string; live: boolean } }) {
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [over, setOver] = useState(false);
  const [title, setTitle] = useState('');
  const [titleError, setTitleError] = useState(false);
  const [created, setCreated] = useState('');
  const [failed, setFailed] = useState('');
  const [creating, startCreating] = useTransition();
  // The loading screen while a file uploads: which step is under way.
  const [at, setAt] = useState<number | null>(null);
  const pickRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  // The title the last file filled in: another file replaces it, unless you changed it.
  const filled = useRef('');

  function take(f: File) {
    if (!OK_TYPES.test(f.name)) {
      setFile(null);
      setFileError(`${f.name} can’t be opened here. ${/\.xls[a-z]?$/i.test(f.name) ? 'In Excel, save it as an Excel Workbook (.xlsx).' : 'Upload a Word file (.docx), an Excel file (.xlsx), Markdown (.md) or plain text (.txt).'}`);
      return;
    }
    if (f.size > (isStored(f) ? MAX_DOCX : MAX_TEXT)) {
      setFile(null);
      setFileError(`${f.name} is larger than ${isStored(f) ? '10 MB' : '900 KB'}.`);
      return;
    }
    setFile(f);
    setFileError('');
    if (!title.trim() || title === filled.current) {
      filled.current = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 200);
      setTitle(filled.current);
      setTitleError(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setFileError((err) => err || 'Choose a file to upload.');
      pickRef.current?.focus();
      return;
    }
    if (!title.trim()) {
      setTitleError(true);
      titleRef.current?.focus();
      return;
    }
    if (!project.live) {
      setCreated(title.trim());
      return;
    }
    setFailed('');
    setAt(0);
    startCreating(async () => {
      let upload: Parameters<typeof createDocument>[2];
      if (isStored(file)) {
        // Kept here while it uploads, so the new document opens without downloading it back.
        void keepWordFile(file);
        const sent = await uploadFile(project.id, file);
        if ('error' in sent) {
          setAt(null);
          setFailed(sent.error);
          return;
        }
        setAt(1);
        upload = { name: file.name, path: sent.path };
      } else {
        upload = { name: file.name, text: await file.text() };
      }
      // On success the action opens the new document, so this only returns a problem.
      const result = await attempt(
        () => createDocument(project.id, title, upload),
        (message) => ({ error: 'failed' as const, message }),
      );
      if (!result) return;
      setAt(null);
      if (result.error === 'title') {
        setTitleError(true);
        titleRef.current?.focus();
      } else if (result.error === 'file') {
        setFileError(result.message);
      } else {
        setFailed(result.message);
      }
    });
  }

  if (created) {
    return (
      <div className="done" role="status">
        <Check />
        <p>
          <strong>“{created}” is ready to create.</strong> This is a practice project, so it isn’t saved.
        </p>
        <Link href={`/projects/${project.id}`}>Back to {project.name}</Link>
      </div>
    );
  }

  return (
    <form className="card card-b flex flex-col gap-6" noValidate onSubmit={submit} inert={creating && at !== null}>
      {creating && at !== null && file && (
        <BusyScreen
          title={`Uploading ${file.name}`}
          steps={isStored(file) ? [`Sending the file (${size(file.size)})`, 'Reading it and creating the document'] : ['Reading it and creating the document']}
          at={isStored(file) ? at : 0}
          hint="Keep this tab open. A big file can take a minute on a slow connection."
        />
      )}
      <div className="field">
        <span className="font-semibold" id="file-label">
          File
        </span>
        {file ? (
          <div className="file">
            <span className="ic" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                <path d="M14 3v5h5M9 13h6M9 17h4" />
              </svg>
            </span>
            <div className="grow">
              <span className="name">{file.name}</span>
              <span className="meta">{Math.max(1, Math.round(file.size / 1024))} KB</span>
            </div>
            <button
              className="btn quiet small"
              type="button"
              onClick={() => {
                setFile(null);
                requestAnimationFrame(() => pickRef.current?.focus());
              }}
            >
              Remove
            </button>
          </div>
        ) : (
          <div
            className="drop"
            data-over={over || undefined}
            aria-invalid={!!fileError || undefined}
            onDragEnter={(e) => (e.preventDefault(), setOver(true))}
            onDragOver={(e) => (e.preventDefault(), setOver(true))}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              const f = e.dataTransfer.files[0];
              if (f) take(f);
            }}
          >
            <UploadIcon size={28} />
            <span>
              <strong>Drop a file here</strong> or{' '}
              <label className="btn quiet small">
                choose one
                <input
                  ref={pickRef}
                  type="file"
                  accept={`.docx,${FILES.word.type},.xlsx,${FILES.sheet.type},.md,.txt`}
                  className="sr-only"
                  aria-describedby={fileError ? 'file-error' : undefined}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) take(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </span>
            <span className="meta">Word (.docx) or Excel (.xlsx) up to 10 MB, or Markdown (.md) and plain text (.txt). From Google Docs or Sheets, use File → Download.</span>
          </div>
        )}
        {fileError && (
          <p className="alert" id="file-error" role="alert">
            {fileError}
          </p>
        )}
        <p className="fine">{file && kindOf(file.name) === 'sheet'
            ? 'The Excel file is kept exactly as it is, so everyone can download it. vDocs compares its values and formulas; charts, colours and comments stay in the file but aren’t compared.'
            : 'A Word file is kept exactly as it is, so everyone can download it. Its headings, paragraphs, bold and italic are what vDocs compares; tables and pictures show as one line each.'}</p>
      </div>

      <div className="field">
        <label htmlFor="title">Title</label>
        <input
          ref={titleRef}
          id="title"
          type="text"
          placeholder="Survey paper"
          autoComplete="off"
          maxLength={200}
          value={title}
          aria-invalid={titleError || undefined}
          aria-describedby={titleError ? 'title-error' : undefined}
          onChange={(e) => {
            setTitle(e.target.value);
            setTitleError(false);
          }}
        />
        {titleError && (
          <p className="alert" id="title-error" role="alert">
            Give the document a title.
          </p>
        )}
      </div>

      {failed && (
        <p className="alert" role="alert">
          {failed}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="fine flex-[1_1_260px]">This becomes the first version of the main document, saved under your name.</p>
        <div className="btn-row">
          <Link className="btn quiet" href={`/projects/${project.id}`}>
            Cancel
          </Link>
          <button className="btn primary" type="submit" disabled={creating}>
            {creating ? 'Creating…' : 'Create document'}
          </button>
        </div>
      </div>
    </form>
  );
}

function UploadIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" />
      <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}
