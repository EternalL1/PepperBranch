import { type Block, type Doc, type Run, blockText } from '@/lib/versioning/types';
import { nodeToRuns, runsToHtml } from './blocks';
import { type Mark, type Point, type Span, type Style, blank, hasMark, isCaret, linesOf, replace, setStyle, styleOf, toggleMark } from './edits';

/** What the formatting bar shows. */
export type Around = { style: Style; bold: boolean; italic: boolean };
type Moment = { doc: Doc; sel: Span | null };
type Kind = 'type' | 'delete' | 'edit';

const UNDO_STEPS = 200;
/** Typing without a pause is undone a few seconds at a time, from the start of a word. */
const PAUSE = 1000;
const STRETCH = 3000;
const MARK: Record<string, Mark> = { formatBold: 'bold', formatItalic: 'italic' };
/** Changes inside one block that the browser makes itself, so keyboards, spelling and accents work as they do everywhere. */
const NATIVE = /^(insertText|insertReplacementText|insertTranspose|insertDictationResult|delete.*)$/;

const tagOf = (b: Block) => (b.type === 'heading' ? `h${(b.level ?? 1) + 1}` : 'p');
/** An empty block needs a <br>, or some browsers can't put the caret in it. */
const inside = (b: Block) => runsToHtml(b.runs) || '<br>';
const same = (a: Span | null, b: Span | null) => !!a && !!b && a.from.i === b.from.i && a.from.at === b.from.at && a.to.i === b.to.i && a.to.at === b.to.at;
const sameRuns = (a: Run[], b: Run[]) => a.length === b.length && a.every((r, i) => r.text === b[i].text && !!r.bold === !!b[i].bold && !!r.italic === !!b[i].italic);

/** The page's first HTML. Block ids are vDocs' own, checked when saved (validate.ts). */
export const docToHtml = (doc: Doc) => doc.map((b) => `<${tagOf(b)} data-block="${b.id.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"${b.type === 'heading' ? '' : ' class="read"'}>${inside(b)}</${tagOf(b)}>`).join('');

/**
 * The paper you write on: one editable element with an element for each block,
 * so selecting, copying and arrow keys work across paragraphs. The document is
 * the truth. The browser types inside a block, and we read that back; every
 * other change (a new paragraph, a deletion across two, paste, undo) is made
 * to the document first, then drawn.
 */
export class Surface {
  doc: Doc;
  #host: HTMLElement | null = null;
  #els = new Map<string, HTMLElement>();
  #watch: MutationObserver | null = null;
  #undo: Moment[] = [];
  #redo: Moment[] = [];
  #group: { kind: Kind; start: number; at: number; sel: Span | null } | null = null;
  #before: (Moment & { kind: Kind }) | null = null;
  #composing = false;
  #last: Span | null = null;
  #dragged: Span | null = null;
  #changed: (doc: Doc) => void;
  #moved: (around: Around) => void;

  constructor(doc: Doc, changed: (doc: Doc) => void, moved: (around: Around) => void) {
    this.doc = doc;
    this.#changed = changed;
    this.#moved = moved;
  }

  /** Starts listening on the element. Returns how to stop; it can start again later. */
  attach(host: HTMLElement): () => void {
    this.#host = host;
    this.#els = new Map([...host.children].map((el) => [(el as HTMLElement).dataset.block ?? '', el as HTMLElement]));
    this.#watch = new MutationObserver((records) => this.#read(records));
    this.#watch.observe(host, { childList: true, characterData: true, subtree: true });
    this.#tidy();
    const stop = new AbortController();
    const on = { signal: stop.signal };
    host.addEventListener('beforeinput', (e) => this.#beforeInput(e), on);
    host.addEventListener('input', () => this.#read(this.#watch!.takeRecords()), on);
    host.addEventListener('compositionstart', () => this.#startComposing(), on);
    host.addEventListener('compositionend', () => this.#endComposing(), on);
    host.addEventListener('keydown', (e) => this.#keydown(e), on);
    host.addEventListener('paste', (e) => this.#paste(e), on);
    host.addEventListener('dragstart', () => (this.#dragged = this.#selection()), on);
    host.addEventListener('dragend', () => (this.#dragged = null), on);
    host.addEventListener('drop', (e) => this.#drop(e), on);
    document.addEventListener('selectionchange', () => this.#select(), on);
    return () => {
      stop.abort();
      this.#read(this.#watch?.takeRecords() ?? []);
      this.#watch?.disconnect();
      this.#watch = null;
    };
  }

  /** Shows another document, with nothing to undo. */
  load(doc: Doc) {
    this.#undo = [];
    this.#redo = [];
    this.#group = null;
    this.#last = null;
    this.#draw(doc);
  }

  format(mark: Mark) {
    const sel = this.#selection() ?? this.#last;
    if (!sel) return;
    if (isCaret(sel)) {
      // Nothing selected: it's for what you type next, which only the browser can hold on to.
      this.#host?.focus();
      document.execCommand('styleWithCSS', false, 'false');
      document.execCommand(mark);
      this.#select();
    } else this.#edit(toggleMark(this.doc, sel, mark), sel);
  }

  style(style: Style) {
    const sel = this.#selection() ?? this.#last;
    if (sel) this.#edit(setStyle(this.doc, sel, style), sel);
  }

  // ── Changes ──

  /** Makes a change of our own: remember how it was, draw it, tell the page. */
  #edit(doc: Doc, sel: Span, kind: Kind = 'edit') {
    this.#remember({ doc: this.doc, sel: this.#selection() ?? this.#last }, kind);
    this.#draw(doc);
    this.#place(sel);
    this.#after();
  }

  #replace(span: Span, lines: Run[][], kind?: Kind) {
    const next = replace(this.doc, span, lines);
    this.#edit(next.doc, next.caret, kind);
  }

  #after() {
    if (this.#group) this.#group.sel = this.#selection();
    this.#changed(this.doc);
  }

  #remember(moment: Moment, kind: Kind) {
    const now = Date.now();
    const g = this.#group;
    const { sel } = moment;
    const wordStart = !!sel && /\s$/.test(blockText(moment.doc[sel.from.i] ?? blank()).slice(0, sel.from.at));
    if (g && kind !== 'edit' && g.kind === kind && now - g.at < PAUSE && (now - g.start < STRETCH || !wordStart) && same(g.sel, sel)) g.at = now;
    else {
      this.#undo.push(moment);
      if (this.#undo.length > UNDO_STEPS) this.#undo.shift();
      this.#group = { kind, start: now, at: now, sel: null };
    }
    this.#redo = [];
  }

  #step(from: Moment[], to: Moment[]) {
    const moment = from.pop();
    if (!moment) return;
    to.push({ doc: this.doc, sel: this.#selection() });
    this.#group = null;
    this.#draw(moment.doc);
    if (moment.sel) this.#place(moment.sel);
    this.#after();
  }

  // ── What the browser tells us ──

  #beforeInput(e: InputEvent) {
    const type = e.inputType;
    if (this.#composing || /Composition/.test(type)) return;
    if (type === 'historyUndo' || type === 'historyRedo') {
      e.preventDefault();
      return type === 'historyUndo' ? this.#step(this.#undo, this.#redo) : this.#step(this.#redo, this.#undo);
    }
    const sel = this.#selection();
    if (!sel) return;
    const range = e.getTargetRanges()[0];
    const target = (range && this.#span(range)) ?? sel;
    const text = e.data ?? e.dataTransfer?.getData('text/plain') ?? '';
    const typed = type === 'insertText';
    // Inside one block, with nothing selected (or a word the spelling check picked): the browser does it.
    if (NATIVE.test(type) && (isCaret(sel) || type === 'insertReplacementText') && target.from.i === target.to.i && this.#blockOf(window.getSelection()!.anchorNode) && !this.#atEdge(type, sel)) {
      this.#before = { doc: this.doc, sel, kind: typed ? 'type' : type.startsWith('delete') ? 'delete' : 'edit' };
      return;
    }
    e.preventDefault();
    if (typed || type === 'insertReplacementText' || type === 'insertFromYank') this.#replace(isCaret(sel) ? target : sel, linesOf(text, this.doc, { ...sel.from, at: sel.from.at + (isCaret(sel) ? 0 : 1) }), typed ? 'type' : 'edit');
    // A line break can't be saved inside a paragraph, so it starts a new one.
    else if (type === 'insertParagraph' || type === 'insertLineBreak') this.#replace(sel, [[], []]);
    else if (type.startsWith('delete')) this.#delete(type, sel, target);
    else if (MARK[type]) this.format(MARK[type]);
  }

  /** Deleting at a block's edge joins it to its neighbour. */
  #atEdge(type: string, { from }: Span) {
    if (!type.startsWith('delete')) return false;
    return /Forward$/.test(type) ? from.at === blockText(this.doc[from.i]).length : from.at === 0;
  }

  #delete(type: string, sel: Span, target: Span) {
    if (!isCaret(sel)) return this.#replace(sel, [[]]);
    const { i } = sel.from;
    if (!this.#atEdge(type, sel)) return this.#replace(target, [[]]);
    if (/Forward$/.test(type)) {
      if (i < this.doc.length - 1) this.#replace({ from: sel.from, to: { i: i + 1, at: 0 } }, [[]]);
    } else if (this.doc[i].type === 'heading') this.#edit(setStyle(this.doc, sel, 'paragraph'), sel); // A heading turns back into a paragraph first, as in most editors.
    else if (i > 0) this.#replace({ from: { i: i - 1, at: blockText(this.doc[i - 1]).length }, to: sel.from }, [[]]);
  }

  #startComposing() {
    const sel = this.#selection();
    // The browser would write over several blocks its own way, so clear them first.
    if (sel && sel.from.i !== sel.to.i) this.#replace(sel, [[]]);
    this.#before = { doc: this.doc, sel: this.#selection(), kind: 'edit' };
    this.#composing = true;
  }

  #endComposing() {
    this.#composing = false;
    this.#read(this.#watch?.takeRecords() ?? []);
    if (this.#before && this.#before.doc !== this.doc) this.#remember(this.#before, 'edit');
    this.#before = null;
    this.#tidy();
  }

  #keydown(e: KeyboardEvent) {
    const key = e.key.toLowerCase();
    if (e.isComposing || e.altKey || !(e.metaKey || e.ctrlKey)) return;
    const redo = (key === 'z' && e.shiftKey) || (key === 'y' && e.ctrlKey && !/Mac/.test(navigator.platform));
    if (key === 'b' || key === 'i') this.format(key === 'b' ? 'bold' : 'italic');
    else if (redo) this.#step(this.#redo, this.#undo);
    else if (key === 'z') this.#step(this.#undo, this.#redo);
    else return;
    e.preventDefault();
  }

  /** Pasting keeps the words, not the formatting; each line becomes its own paragraph. */
  #paste(e: ClipboardEvent) {
    e.preventDefault();
    const sel = this.#selection();
    const text = e.clipboardData?.getData('text/plain');
    if (sel && text) this.#replace(sel, linesOf(text, this.doc, sel.from));
  }

  /** Words dragged here: moved, if they come from this draft. */
  #drop(e: DragEvent) {
    e.preventDefault();
    const from = this.#dragged;
    this.#dragged = null;
    const p = 'caretPositionFromPoint' in document ? document.caretPositionFromPoint(e.clientX, e.clientY) : null;
    const r = p ? null : document.caretRangeFromPoint?.(e.clientX, e.clientY);
    const at = p ? this.#point(p.offsetNode, p.offset) : r ? this.#point(r.startContainer, r.startOffset) : null;
    const text = e.dataTransfer?.getData('text/plain');
    if (!at || !text) return;
    const before = (a: Point, b: Point) => a.i < b.i || (a.i === b.i && a.at <= b.at);
    if (!from) return this.#replace({ from: at, to: at }, linesOf(text, this.doc, at));
    if (before(from.from, at) && before(at, from.to)) return;
    // The later of the two first, so the earlier one's place still holds.
    const later = before(from.to, at);
    const lines = linesOf(text, this.doc, at);
    const moved = later ? replace(replace(this.doc, { from: at, to: at }, lines).doc, from, [[]]) : replace(replace(this.doc, from, [[]]).doc, { from: at, to: at }, lines);
    this.#edit(moved.doc, moved.caret);
  }

  /** Takes in what the browser, or a spelling extension, changed on the page. */
  #read(records: MutationRecord[]) {
    const host = this.#host;
    if (!records.length || !host) return;
    const before = this.#before ?? { doc: this.doc, sel: this.#last, kind: 'edit' as const };
    if (records.some((r) => r.target === host)) {
      // It added, split or removed whole blocks: take the page as it is, then draw it properly.
      const sel = this.#selection();
      const known = new Map(this.doc.map((b) => [b.id, b]));
      const next = [...host.childNodes].map((n): Block => {
        const b = known.get((n as HTMLElement).dataset?.block ?? '');
        if (b) known.delete(b.id);
        const el = document.createElement('div');
        el.append(n.cloneNode(true));
        return { ...(b ?? blank()), runs: nodeToRuns(el) };
      });
      this.#els.clear();
      host.replaceChildren();
      this.#draw(next.length ? next : [blank()]);
      if (sel) this.#place(sel);
    } else {
      const touched = new Set(records.map((r) => this.#blockOf(r.target)?.dataset.block));
      let any = false;
      const next = this.doc.map((b) => {
        const el = touched.has(b.id) && this.#els.get(b.id);
        const runs = el ? nodeToRuns(el) : b.runs;
        if (sameRuns(runs, b.runs)) return b;
        any = true;
        return { ...b, runs };
      });
      if (!any) return;
      this.doc = next;
    }
    if (!this.#composing) {
      this.#remember(before, before.kind);
      this.#before = null;
      this.#tidy();
    }
    this.#after();
  }

  // ── Drawing ──

  /** Shows the document, touching only the blocks that aren't the ones already there. */
  #draw(next: Doc) {
    const host = this.#host;
    const old = new Map(this.doc.map((b) => [b.id, b]));
    this.doc = next;
    if (!host) return;
    const keep = new Map<string, HTMLElement>();
    for (const b of next) {
      const el = this.#els.get(b.id);
      if (el && old.get(b.id) === b) keep.set(b.id, el);
    }
    for (const el of [...host.childNodes]) if (keep.get((el as HTMLElement).dataset?.block ?? '') !== el) el.remove();
    let at = host.firstChild;
    for (const b of next) {
      let el = keep.get(b.id);
      if (el && el === at) {
        at = at.nextSibling;
        continue;
      }
      if (!el) {
        el = document.createElement(tagOf(b));
        el.dataset.block = b.id;
        if (b.type === 'paragraph') el.className = 'read';
        el.innerHTML = inside(b);
        keep.set(b.id, el);
      }
      host.insertBefore(el, at);
    }
    this.#els = keep;
    this.#tidy();
  }

  /** The hint on an empty page, and somewhere for the caret in an emptied block. */
  #tidy() {
    const host = this.#host;
    if (!host) return;
    host.toggleAttribute('data-empty', this.doc.length === 1 && !blockText(this.doc[0]));
    const at = this.#last && this.#els.get(this.doc[this.#last.from.i]?.id);
    if (at && !at.firstChild) at.append(document.createElement('br'));
    // Drawing isn't typing.
    this.#watch?.takeRecords();
  }

  // ── The selection ──

  #blockOf(node: Node | null): HTMLElement | null {
    const el = node?.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node?.parentElement;
    const block = el?.closest<HTMLElement>('[data-block]');
    return block && block.parentElement === this.#host ? block : null;
  }

  #point(node: Node, offset: number): Point | null {
    const host = this.#host;
    if (!host?.contains(node)) return null;
    const last = this.doc.length - 1;
    // Select all can take the page itself, not the words in it.
    if (node === host) return offset < host.childNodes.length ? { i: Math.min(offset, last), at: 0 } : { i: last, at: blockText(this.doc[last]).length };
    const el = this.#blockOf(node);
    if (!el) return null;
    const i = this.doc.findIndex((b) => b.id === el.dataset.block);
    const before = document.createRange();
    before.selectNodeContents(el);
    before.setEnd(node, offset);
    return i < 0 ? null : { i, at: before.toString().length };
  }

  #span(r: AbstractRange): Span | null {
    const from = this.#point(r.startContainer, r.startOffset);
    const to = this.#point(r.endContainer, r.endOffset);
    if (!from || !to) return null;
    // Three clicks select a paragraph up to the start of the next one, which isn't part of it.
    if (to.i > from.i && to.at === 0 && from.at === 0) return { from, to: { i: to.i - 1, at: blockText(this.doc[to.i - 1]).length } };
    return { from, to };
  }

  #selection(): Span | null {
    const sel = window.getSelection();
    return sel?.rangeCount ? this.#span(sel.getRangeAt(0)) : null;
  }

  #select() {
    const sel = this.#selection();
    if (!sel) return;
    this.#last = sel;
    const b = this.doc[sel.from.i];
    const here = sel.from.i === sel.to.i ? this.#els.get(b.id) : undefined;
    for (const el of this.#host!.querySelectorAll('[data-current]')) if (el !== here) el.removeAttribute('data-current');
    here?.setAttribute('data-current', '');
    const has = (mark: Mark) => (isCaret(sel) ? document.queryCommandState(mark) : hasMark(this.doc, sel, mark));
    this.#moved({ style: styleOf(b), bold: has('bold'), italic: has('italic') });
  }

  /** Selects a part of the document, and scrolls to it. */
  #place({ from, to }: Span) {
    const host = this.#host;
    const sel = window.getSelection();
    if (!host || !sel) return;
    host.focus({ preventScroll: true });
    const [a, b] = [this.#spot(from), this.#spot(to)];
    sel.setBaseAndExtent(...a, ...b);
    this.#select();
    const range = document.createRange();
    range.setStart(...b);
    const at = range.getClientRects()[0] ?? this.#els.get(this.doc[Math.min(to.i, this.doc.length - 1)].id)!.getBoundingClientRect();
    // The bars at the top cover the first part of the page.
    const top = 150;
    const bottom = window.innerHeight - 40;
    if (at.top < top) window.scrollBy(0, at.top - top - 60);
    else if (at.bottom > bottom) window.scrollBy(0, at.bottom - bottom + 60);
  }

  /** Where a point is on the page. */
  #spot({ i, at }: Point): [Node, number] {
    const el = this.#els.get(this.doc[Math.min(i, this.doc.length - 1)].id)!;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let left = at;
    let last: Text | null = null;
    for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null) {
      if (left <= t.length) return [t, left];
      left -= t.length;
      last = t;
    }
    return last ? [last, last.length] : [el, 0];
  }
}
