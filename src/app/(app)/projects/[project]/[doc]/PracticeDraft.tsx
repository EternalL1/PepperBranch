'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useBusy } from '@/components/app/BusyScreen';
import { SideColumn } from '@/components/app/SideColumn';
import { colour, practiceFile, type HistoryEntry } from '@/lib/demo';
import { WordPages } from './WordPages';
import './document.css';

/** Long enough to read each step of the pretend upload. */
const STEP_MS = 700;
const UPLOAD = ['Checking what changed', 'Sending your changes', 'Saving it and opening your changes'];

/**
 * Ben's draft of the practice thesis, laid out like a real draft of a Word
 * file (write/[draft]/DraftUpload.tsx): download it, edit it elsewhere,
 * upload it. Here the upload is pretend: Ben's edited copy is ready.
 * `upstream` is what was merged into main after the draft started; `clashes`
 * says which of those changes the draft made too.
 */
export function PracticeDraft({ draft, upstream, clashes, documentTitle, base }: { draft: { name: string; startedFrom: number }; upstream: HistoryEntry; clashes: boolean[]; documentTitle: string; base: string }) {
  const [previewing, setPreviewing] = useState(false);
  const [at, setAt] = useState(0);
  const { busy, run, screen } = useBusy(at);
  const router = useRouter();

  function upload() {
    setAt(0);
    run({ title: `Uploading ${documentTitle}.docx`, steps: UPLOAD }, async () => {
      for (let i = 1; i <= UPLOAD.length; i++) {
        await new Promise((done) => setTimeout(done, STEP_MS));
        if (i < UPLOAD.length) setAt(i);
      }
      router.push(`${base}/review`);
    });
  }

  return (
    <main className="wide" inert={busy}>
      {screen}
      <div className="page-head">
        <div>
          <h1>{draft.name}</h1>
          <p className="lede">Your private draft, started from version {draft.startedFrom}. Nobody else can see or change it.</p>
        </div>
        <div className="actions">
          <button className="btn primary" type="button" disabled={busy} onClick={upload}>
            {busy ? 'Uploading…' : 'Upload your version'}
          </button>
        </div>
      </div>

      <div className="layout">
        <WordPages src={practiceFile('v1')} label={`${documentTitle}, your draft`} fallback={<p className="notice">The pages couldn’t be shown. Reload to try again.</p>} />
        <SideColumn>
          <section className="card card-b">
            <h2 className="m-0 mb-3 text-[1em] font-semibold">Update your draft</h2>
            <ol className="steps">
              <li>
                <a className="btn small" href={practiceFile('v1')}>
                  Download .docx
                </a>
                <span className="meta">Version {draft.startedFrom} of the main document.</span>
              </li>
              <li>
                Edit it in Word, or in Google Docs.
                <span className="meta">In your own projects you can also connect Google Drive and skip the downloads.</span>
              </li>
              <li>
                <span>
                  Come back and use <strong>Upload your version</strong>.
                </span>
                <span className="meta">For practice, Ben’s edited copy is ready, so you don’t need a file.</span>
              </li>
            </ol>
          </section>
          <section className={`notice ${colour(upstream.by)}`}>
            <span className="av" aria-hidden="true">
              {upstream.by.name[0]}
            </span>
            <div className="min-w-0 flex-1">
              <h2>The main document has changed</h2>
              <p>{upstream.by.name} merged changes into it after you started. You can keep writing and bring them together when you merge.</p>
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
                      {clashes[i] && <p className="meta">Ben’s edited copy changes this sentence too, so you’ll choose between them when you merge.</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
          <p className="meta m-0 px-1">
            This is a practice draft, so nothing here is saved. <Link href={base.slice(0, base.lastIndexOf('/'))}>Back to the project</Link>
          </p>
        </SideColumn>
      </div>
    </main>
  );
}
