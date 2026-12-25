'use client';

import { MergeLabel } from '@/components/app/MergeLabel';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { Check } from '@/components/app/Check';
import '../document.css';

type Pick = '' | 'mine' | 'theirs' | 'edit';
const COMBINED = 'We will test the detector on 1,200 road photos taken in October.';

/** Keep mine, keep Ana's, or write the sentence yourself; then merge. Practice: the merge isn't saved. */
export function Conflict({ base }: { base: string }) {
  const [pick, setPick] = useState<Pick>('');
  const [text, setText] = useState('');
  const [error, setError] = useState(false);
  const [merged, setMerged] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const preview =
    pick === 'mine' ? (
      <>
        We will test the detector on 500 road photos <ins className="author-ins a1">taken in October</ins>.
      </>
    ) : pick === 'theirs' ? (
      <>
        We will test the detector on <ins className="author-ins a2">1,200</ins> road photos.
      </>
    ) : pick === 'edit' && text.trim() ? (
      text.trim()
    ) : null;

  function choose(p: Pick) {
    setPick(p);
    setError(false);
  }

  function merge() {
    if (preview) setMerged(true);
    else setError(true);
  }

  return (
    <main>
      <div>
        <h1>
          <span className="p a1">You</span> and <span className="p a2">Ana</span> changed the same sentence
        </h1>
        <p className="lede">Conflict 1 of 1, in Research Design. Choose what the main document should say.</p>
      </div>
      <p className="was">
        It used to say: <q>We will test the detector on 500 road photos.</q>
      </p>
      <div className="sides" role="group" aria-label="Versions">
        <Side who="a1" letter="B" title="Your draft" meta="Ben · today, 3:25 PM" picked={pick === 'mine'} off="Keep mine" on="Keeping yours" onPick={() => choose('mine')}>
          We will test the detector on 500 road photos <ins className="author-ins">taken in October</ins>.
        </Side>
        <Side who="a2" letter="A" title="Main document" meta="Ana · today, 2:10 PM" picked={pick === 'theirs'} off="Keep Ana’s" on="Keeping Ana’s" onPick={() => choose('theirs')}>
          We will test the detector on <del>500</del> <ins className="author-ins">1,200</ins> road photos.
        </Side>
      </div>
      <div className="combine">
        <label htmlFor="final">Or combine them yourself</label>
        <textarea
          ref={textRef}
          id="final"
          rows={2}
          placeholder="Type the sentence you both want"
          value={text}
          data-picked={pick === 'edit' || undefined}
          onFocus={() => text.trim() && choose('edit')}
          onChange={(e) => {
            setText(e.target.value);
            choose(e.target.value.trim() ? 'edit' : '');
          }}
        />
        <button
          className="btn quiet"
          type="button"
          onClick={() => {
            setText(COMBINED);
            choose('edit');
            textRef.current?.focus();
          }}
        >
          Start from Ana’s and add mine
        </button>
      </div>
      {merged ? (
        <div className="done" role="status">
          <Check />
          <p>Merged into the main document as version 3. Nothing was lost: both earlier versions are in History.</p>
          <Link href={`${base}/history`}>View history</Link>
        </div>
      ) : (
        <section className="result" aria-live="polite">
          <div className="result-text">
            <strong>The main document will say</strong>
            {preview ? <p className="doc">{preview}</p> : <p className="nothing">Nothing chosen yet.</p>}
            {error && (
              <p className="alert" role="alert">
                Choose a version or write one first.
              </p>
            )}
          </div>
          <Link className="btn quiet" href={`${base}/review`}>
            Back
          </Link>
          <button className="btn primary" type="button" onClick={merge}>
            <MergeLabel />
          </button>
        </section>
      )}
    </main>
  );
}

function Side(props: { who: string; letter: string; title: string; meta: string; picked: boolean; off: string; on: string; onPick: () => void; children: React.ReactNode }) {
  return (
    <section className={`side ${props.who}`} data-picked={props.picked || undefined}>
      <div className="side-head">
        <span className="av" aria-hidden="true">
          {props.letter}
        </span>
        <div>
          <h2>{props.title}</h2>
          <div className="meta">{props.meta}</div>
        </div>
      </div>
      <p className="doc">{props.children}</p>
      <button className="btn" type="button" aria-pressed={props.picked} onClick={props.onPick}>
        {props.picked ? props.on : props.off}
      </button>
    </section>
  );
}
