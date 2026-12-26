'use client';

import Link from 'next/link';
import { useBusy } from '@/components/app/BusyScreen';
import { useState } from 'react';
import type { WordPart } from '@/lib/versioning/diff';
import type { Choice } from '@/lib/versioning/merge';
import type { Run } from '@/lib/versioning/types';
import { MAX_COMBINED } from '@/lib/versioning/review';
import { attempt } from '@/lib/attempt';
import { Runs } from '../../../DocDiff';
import { settleConflicts } from '../../actions';
import '../../../document.css';

/** One paragraph you and the main document both changed, ready to show. */
export type ConflictView = {
  id: string;
  key: string;
  /** The heading it sits under, for finding it. */
  section: string | null;
  /** What it said when your draft started ('' if new). */
  was: string;
  /** Your draft's text and the main document's, with the words changed since; null where that side deleted it. */
  ours: SideText | null;
  theirs: SideText | null;
  /** What sets the two sides apart. */
  differs: 'words' | 'formatting' | 'picture';
  /** A table, a picture or an equation on its own line: you keep one side whole, as they can't be combined by typing. */
  whole: boolean;
  /** Who last changed this paragraph in the main document, and in which version. */
  by: { name: string; number: number; colour: string };
};

type SideText = { text: string; parts: WordPart[]; runs: Run[]; style: string };

type Pick = { side: '' | 'ours' | 'theirs' | 'edit'; text: string };

export function SettleConflicts({
  ids,
  conflicts,
  you,
  main,
}: {
  ids: { project: string; document: string; draft: string };
  conflicts: ConflictView[];
  you: { name: string; colour: string };
  main: { colour: string; number: number };
}) {
  const [picks, setPicks] = useState<Record<string, Pick>>({});
  const [error, setError] = useState('');
  const { busy, run, screen } = useBusy();
  const changesHref = `/projects/${ids.project}/${ids.document}/write/${ids.draft}/changes`;
  const pickOf = (id: string): Pick => picks[id] ?? { side: '', text: '' };
  const settled = conflicts.filter((c) => {
    const p = pickOf(c.id);
    return p.side === 'ours' || p.side === 'theirs' || (p.side === 'edit' && p.text.trim());
  }).length;

  function set(id: string, next: Partial<Pick>) {
    setPicks((all) => ({ ...all, [id]: { ...pickOf(id), ...next } }));
    setError('');
  }

  function save() {
    if (settled < conflicts.length) {
      const left = conflicts.length - settled;
      setError(`Choose what ${left === 1 ? 'the last paragraph' : `the last ${left} paragraphs`} should say first.`);
      return;
    }
    const choices: Record<string, { key: string; choice: Choice }> = {};
    for (const c of conflicts) {
      const p = pickOf(c.id);
      choices[c.id] = { key: c.key, choice: p.side === 'edit' ? { combined: p.text } : { take: p.side as 'ours' | 'theirs' } };
    }
    run({ title: 'Updating your draft', steps: ['Putting in what you chose'] }, async () => {
      // On success the action opens your changes, now without conflicts.
      const result = await attempt(() => settleConflicts(ids.project, ids.document, ids.draft, choices), (error) => ({ error }));
      if (result) setError(result.error);
    });
  }

  return (
    <main inert={busy}>
      {screen}
      <div>
        <h1>
          <span className={`p ${you.colour}`}>You</span> and the <span className={`p ${main.colour}`}>main document</span> changed the same {conflicts.length === 1 ? 'paragraph' : 'paragraphs'}
        </h1>
        <p className="lede">
          Choose what each one should say. Your draft then catches up with version {main.number}, and you can merge or submit it as usual.
        </p>
      </div>

      {conflicts.map((c, i) => {
        const p = pickOf(c.id);
        return (
          <section key={c.id} className="conflict-one" aria-labelledby={`c-${c.id}`}>
            <h2 id={`c-${c.id}`} className="conflict-title">
              Conflict {i + 1} of {conflicts.length}
              {c.section ? `, in ${c.section}` : ''}
            </h2>
            {c.was ? (
              <p className="was">
                It used to say: <q>{c.was}</q>
              </p>
            ) : null}
            {c.differs !== 'words' && <p className="meta">Both say the same. Only the {c.differs} differs.</p>}
            <div className="sides" role="group" aria-label="Versions">
              <Side who={you.colour} title="Your draft" meta={you.name} picked={p.side === 'ours'} side={c.ours} was={c.was} differs={c.differs} keep="Keep mine" kept="Keeping yours" onPick={() => set(c.id, { side: 'ours' })} />
              <Side
                who={c.by.colour}
                title="Main document"
                meta={`Version ${c.by.number}, by ${c.by.name}`}
                picked={p.side === 'theirs'}
                side={c.theirs}
                was={c.was}
                differs={c.differs}
                keep="Keep the main document’s"
                kept="Keeping the main document’s"
                onPick={() => set(c.id, { side: 'theirs' })}
              />
            </div>
            {c.differs === 'words' && !c.whole && (
              <div className="combine">
                <label htmlFor={`combine-${c.id}`}>Or combine them yourself</label>
                <textarea
                  id={`combine-${c.id}`}
                  rows={2}
                  maxLength={MAX_COMBINED}
                  placeholder="Type the paragraph you both want"
                  value={p.text}
                  data-picked={p.side === 'edit' || undefined}
                  onFocus={() => p.text.trim() && set(c.id, { side: 'edit' })}
                  onChange={(e) => set(c.id, { text: e.target.value, side: e.target.value.trim() ? 'edit' : '' })}
                />
                {(c.theirs || c.ours) && (
                  <button
                    className="btn quiet"
                    type="button"
                    onClick={(e) => {
                      set(c.id, { text: (c.theirs ?? c.ours)!.text, side: 'edit' });
                      (e.currentTarget.previousElementSibling as HTMLTextAreaElement | null)?.focus();
                    }}
                  >
                    {c.theirs ? 'Start from the main document’s' : 'Start from yours'}
                  </button>
                )}
              </div>
            )}
            {c.differs === 'words' && c.whole && <p className="meta">Tables, pictures and equations on their own line can’t be combined here. Keep one side, then edit it in your own file.</p>}
          </section>
        );
      })}

      <section className="result" aria-live="polite">
        <div className="result-text">
          <strong>
            {settled} of {conflicts.length} settled
          </strong>
          <p className="meta">Everything else from the main document comes into your draft as it is.</p>
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
        </div>
        <Link className="btn quiet" href={changesHref}>
          Back
        </Link>
        <button className="btn primary" type="button" disabled={busy} onClick={save}>
          {busy ? 'Updating…' : 'Update your draft'}
        </button>
      </section>
    </main>
  );
}

function Side(props: {
  who: string;
  title: string;
  meta: string;
  picked: boolean;
  side: ConflictView['ours'];
  was: string;
  differs: ConflictView['differs'];
  keep: string;
  kept: string;
  onPick: () => void;
}) {
  // With no words changed on this side, its formatting is the change, so show that instead of marks.
  const looks = props.side && (props.differs !== 'words' || props.side.text === props.was);
  return (
    <section className={`side ${props.who}`} data-picked={props.picked || undefined}>
      <div className="side-head">
        <div>
          <h3>{props.title}</h3>
          <div className="meta">{props.meta}</div>
        </div>
      </div>
      {props.side && looks ? (
        <div>
          <p className="doc">
            <Runs runs={props.side.runs} />
          </p>
          <p className="meta m-0">
            {props.side.style}
            {props.differs === 'words' ? '. The words are the same as before.' : ''}
          </p>
        </div>
      ) : props.side ? (
        <p className="doc">
          {props.side.parts.map((part, i) =>
            part.op === 'ins' ? (
              <ins key={i} className="author-ins">
                {part.text}
              </ins>
            ) : part.op === 'del' ? (
              <del key={i}>{part.text}</del>
            ) : (
              <span key={i}>{part.text}</span>
            ),
          )}
        </p>
      ) : (
        <p className="meta m-0">Deleted this paragraph.</p>
      )}
      <button className="btn" type="button" aria-pressed={props.picked} onClick={props.onPick}>
        {props.picked ? props.kept : props.side ? props.keep : 'Delete it'}
      </button>
    </section>
  );
}
