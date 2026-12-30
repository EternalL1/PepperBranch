import { toast, toastProblem } from '@/components/app/Toaster';
import { SIGN_IN_AGAIN, attempt } from '@/lib/attempt';
import type { Doc } from '@/lib/versioning/types';
import { parseDoc } from '@/lib/versioning/validate';
import { type SaveStep, type SavedVersion, saveDraft, saveVersion } from '../actions';

export type Status = 'saved' | 'saving' | 'error' | 'signed-out' | 'changed';

/*
 * Nothing you type may get lost without a word. A draft's saver outlives its
 * page: while words are unsaved it keeps trying, asks before the tab closes,
 * and keeps a copy in this browser that the draft picks up when it's next
 * opened.
 */

const AFTER_TYPING = 900;
const RETRY = [5_000, 10_000, 20_000, 30_000];
const COPY = 'vdocs-unsaved:';
const TAB = crypto.randomUUID();
const KEEP_COPY = 7 * 24 * 60 * 60 * 1000;

/** The drafts with unsaved words in this tab. */
const unsaved = new Map<string, Saver>();
export const unsavedSaver = (draftId: string) => unsaved.get(draftId);

const askFirst = (e: BeforeUnloadEvent) => e.preventDefault();
const tryAgain = () => {
  if (!document.hidden) for (const s of unsaved.values()) void s.flush();
};
const copyAll = () => {
  for (const s of unsaved.values()) s.copy();
};

function track(saver: Saver, on: boolean) {
  const had = unsaved.size;
  if (on) unsaved.set(saver.id, saver);
  else if (unsaved.get(saver.id) === saver) unsaved.delete(saver.id);
  // Only while there's something to lose: this also keeps the browser from holding the page for Back.
  const listen = had === 0 && unsaved.size ? 'addEventListener' : had && !unsaved.size ? 'removeEventListener' : null;
  if (!listen) return;
  window[listen]('beforeunload', askFirst as EventListener);
  window[listen]('pagehide', copyAll);
  window[listen]('online', tryAgain);
  document[listen]('visibilitychange', tryAgain);
}

export type Copy = { by: string; at: number; from: string[]; content: Doc };

/** The words this browser kept for a draft, if any. */
export function readCopy(draftId: string): Copy | null {
  try {
    const copy = JSON.parse(localStorage.getItem(COPY + draftId) ?? 'null') as Copy | null;
    const content = copy && parseDoc(copy.content);
    if (content && Array.isArray(copy.from) && Date.now() - copy.at < KEEP_COPY) return { ...copy, content };
    if (copy) forgetCopy(draftId);
  } catch {
    // No storage, or not ours: nothing kept.
  }
  return null;
}

export function forgetCopy(draftId: string) {
  try {
    localStorage.removeItem(COPY + draftId);
  } catch {}
}

/** On sign-out: every draft's. Lab computers are shared. */
export function forgetUnsaved() {
  for (const s of [...unsaved.values()]) s.discard();
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(COPY)) localStorage.removeItem(key);
  } catch {}
}

let count = 0;

/** Saves one draft, a while after you stop typing. Saves run one after another, so an older one never lands after a newer one. */
export class Saver {
  readonly id: string;
  readonly key = ++count;
  readonly name: string;
  doc: Doc;
  status: Status = 'saved';
  dirty = false;
  /** Every rev this page has seen or made. Any other means the draft changed somewhere else. */
  readonly known: Set<string>;
  /** Which rev the draft could be at: its last known one, then any save whose reply never came. */
  #revs: string[];
  /** The last try, if it didn't get through. */
  #tried: { doc: Doc; step: SaveStep } | null = null;
  /** The draft changed somewhere else, so nothing more is saved from here: that would undo the newer changes. */
  #stopped = false;
  #held = false;
  #away = false;
  #warned = false;
  #fails = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #queue: Promise<unknown> = Promise.resolve();
  #listeners = new Set<() => void>();

  constructor(draft: { id: string; name: string; rev: string }, doc: Doc) {
    this.id = draft.id;
    this.name = draft.name;
    this.doc = doc;
    this.#revs = [draft.rev];
    this.known = new Set([draft.rev]);
  }

  subscribe = (listen: () => void) => {
    this.#listeners.add(listen);
    return () => void this.#listeners.delete(listen);
  };

  #set(status: Status) {
    this.status = status;
    for (const listen of this.#listeners) listen();
  }

  #setDirty(dirty: boolean) {
    this.dirty = dirty;
    track(this, dirty);
  }

  change(doc: Doc) {
    this.doc = doc;
    this.#setDirty(true);
    if (this.#stopped) return;
    this.#set('saving');
    clearTimeout(this.#timer);
    this.#timer = setTimeout(this.flush, AFTER_TYPING);
  }

  flush = (): Promise<unknown> => {
    clearTimeout(this.#timer);
    if (!this.dirty || this.#stopped || this.#held) return this.#queue;
    this.copy();
    this.#queue = this.#queue.then(async () => {
      // The save before this one may have taken these words with it, or found a newer draft.
      if (!this.dirty || this.#stopped || this.#held) return;
      const { doc } = this;
      // The same words again are the same step: it may have worked, with only the reply lost.
      const step = this.#tried?.doc === doc ? this.#tried.step : this.#next();
      this.#tried = { doc, step };
      // A dropped connection throws. Uncaught, it would end the queue and no later save would run.
      const saved = await attempt(() => saveDraft(this.id, doc, step), (message) => (message === SIGN_IN_AGAIN ? 'signed-out' : 'failed'));
      if (saved === 'saved') this.#done(doc, step.rev);
      else if (saved === 'changed') this.#stop();
      else this.#failed(saved === 'signed-out' ? 'signed-out' : 'error');
    });
    return this.#queue;
  };

  /** "Name this version", in line with the autosaves. What you type meanwhile goes with the next autosave. */
  version(note: string): Promise<SavedVersion | undefined> {
    clearTimeout(this.#timer);
    const work = this.#queue.then(async (): Promise<SavedVersion | undefined> => {
      if (this.#stopped) return;
      const { doc } = this;
      const step = this.#next();
      const result: SavedVersion = await attempt(() => saveVersion(this.id, doc, note, step), (error) => ({ error }));
      if (!('error' in result)) this.#done(doc, step.rev);
      else if (result.changed) this.#stop();
      else if (this.dirty) this.#failed(result.error === SIGN_IN_AGAIN ? 'signed-out' : 'error');
      return result;
    });
    this.#queue = work;
    return work;
  }

  #next(): SaveStep {
    const step = { from: [...this.#revs], rev: crypto.randomUUID() as string };
    this.#revs.push(step.rev);
    this.known.add(step.rev);
    return step;
  }

  #done(doc: Doc, rev: string) {
    this.#revs = [rev];
    this.#tried = null;
    this.#fails = 0;
    if (this.doc !== doc) return; // You kept typing: the next save is on its way.
    this.#setDirty(false);
    this.#forgetCopy();
    this.#set('saved');
    if (this.#away && this.#warned) toast(`“${this.name}” is saved`);
    this.#warned = false;
  }

  #failed(why: 'error' | 'signed-out') {
    this.#set(why);
    clearTimeout(this.#timer);
    this.#timer = setTimeout(this.flush, RETRY[Math.min(this.#fails++, RETRY.length - 1)]);
  }

  #stop() {
    clearTimeout(this.#timer);
    this.#stopped = true;
    this.#setDirty(true);
    this.copy();
    this.#set('changed');
  }

  /** You're on the draft's page. */
  back() {
    this.#away = false;
  }

  /** You went to another page of vDocs. */
  leave() {
    if (this.#held) return this.discard();
    this.#away = true;
    this.copy();
    void this.flush().then(() => {
      if (!this.#away || !this.dirty || this.#held || this.#warned) return;
      this.#warned = true;
      if (this.#stopped) {
        // The copy is waiting for you in the draft.
        track(this, false);
        toastProblem(`“${this.name}” changed somewhere else, so your last words there aren’t in it. Open it to get them back.`);
      } else if (this.status === 'signed-out') toastProblem(`Your last words in “${this.name}” aren’t saved: you’re signed out. Sign in again in a new tab, and keep this one open.`);
      else toastProblem(`Your last words in “${this.name}” aren’t saved yet. Keep this tab open: vDocs keeps trying.`);
    });
  }

  /** While the draft is being deleted, there's nothing to save it to. */
  hold(held: boolean) {
    this.#held = held;
    if (!held) void this.flush();
    else clearTimeout(this.#timer);
  }

  /** Lets go of what isn't saved. */
  discard() {
    clearTimeout(this.#timer);
    this.#stopped = true;
    this.#setDirty(false);
    this.#forgetCopy();
  }

  copy() {
    if (!this.dirty) return;
    try {
      const copy: Copy = { by: TAB, at: Date.now(), from: this.#revs, content: this.doc };
      localStorage.setItem(COPY + this.id, JSON.stringify(copy));
    } catch {
      // Storage is off or full. The words are still on the page, and the tab still asks before it closes.
    }
  }

  /** Ours, not one from another tab with the same draft. */
  #forgetCopy() {
    if (readCopy(this.id)?.by === TAB) forgetCopy(this.id);
  }
}
