/**
 * Builds the Word file for a merged version.
 *
 * It starts from the main document's file, so its page settings, styles,
 * headers and everything else stay as they were, and lays out the merged
 * paragraphs in the merged order:
 *
 * - A paragraph that reads exactly as in one of the files is that file's
 *   paragraph, formatting and all. From the draft's file, any pictures and
 *   links in it come along.
 * - A paragraph with new text (one combined on Settle conflicts) keeps the
 *   look of the paragraph it replaces, with the new words in it. Equations
 *   still in those words stay equations.
 * - Empty paragraphs and page breaks in the main file stay where they were.
 * - Footnotes and endnotes come along with their paragraph. One that either
 *   side added, reworded or removed since the draft started is merged too.
 * - Word comments come along too, on the words they're about. One that was
 *   deleted from the main document since the draft started stays deleted.
 *
 * Returns null when there's no safe way to build one: the files don't match
 * their versions' text, or a table or an equation on its own line was given new
 * words, which it can't take.
 */

import { type Document, type Element, XMLSerializer } from '@xmldom/xmldom';
import { strToU8, zipSync } from 'fflate';
import { type Block, type Doc, type Run, blockText, sameBlock } from '../versioning/types';
import { W, attr, children, equationText, fingerprint, first, headingLevels, isEquation, parse, readUnitsAs, unzipDocx } from './read';

const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CT = 'http://schemas.openxmlformats.org/package/2006/content-types';
const W14 = 'http://schemas.microsoft.com/office/word/2010/wordml';
const XML = 'http://www.w3.org/XML/1998/namespace';
const IMAGE = `${R}/image`;
const DOC = 'word/document.xml';
const DOC_RELS = relsOf(DOC);
const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  svg: 'image/svg+xml',
  emf: 'image/x-emf',
  wmf: 'image/x-wmf',
};

/** A version's file and the text saved with it. */
export interface Source {
  bytes: Uint8Array;
  content: Doc;
}

interface Opened {
  parts: Record<string, Uint8Array>;
  dom: Document;
  body: Element;
  /** Each top-level piece with the id of its block, or null for an empty paragraph, a page break… */
  pieces: { el: Element; id: string | null }[];
  /** `image` is what this file has, which can differ from the block's once a picture saved again has been kept (pictures.ts). */
  byId: Map<string, { el: Element; block: Block; image?: string }>;
  levels: Map<string, 1 | 2 | 3>;
  /** The file's footnotes and endnotes, once looked at; null if it has none. */
  notes: Map<NoteKind, NotesPart | null>;
}

/** Word keeps comments the way it keeps notes: a list in a part of its own, by id. */
type NoteKind = 'footnote' | 'endnote' | 'comment';
type NotesPart = { path: string; dom: Document };

/** A footnote or endnote in a paragraph. */
interface Note {
  /** Its kind and text, numbered when repeated ("Ibid."), so it can be found in another file. */
  key: string;
  /** The paragraph's text up to it. */
  before: string;
  ref: Element;
}

/** What a paragraph has of a comment: its text up to where the comment's words start and end, and up to its mark. A comment can span paragraphs. */
interface Comment {
  id: string;
  start?: string;
  end?: string;
  mark?: string;
}

/**
 * A new version's text, with a new stamp on each paragraph whose footnotes or
 * endnotes aren't as they were in the version `before` it. `before` has no
 * bytes when that version has no file; then nothing can be told.
 */
export function markNotes(before: { bytes: Uint8Array | null; content: Doc }, after: Source): Doc {
  const stamps = new Map(before.content.map((b) => [b.id, b.notes]));
  const was = before.bytes && open({ bytes: before.bytes, content: before.content });
  const now = was && open(after);
  // Google Docs turns endnotes into footnotes, and may space their text differently. Neither is a change.
  const text = (file: Opened, el: Element) => notesIn(file, el).map((n) => n.key.replace(/^\w+ /, '').replace(/[\s\u00a0]+/g, ' ')).join('\n');
  return after.content.map((b) => {
    const from = was?.byId.get(b.id);
    const to = now?.byId.get(b.id);
    const notes = from && to && text(was!, from.el) !== text(now!, to.el) ? fingerprint(strToU8(text(now!, to.el))) : stamps.get(b.id);
    return notes ? { ...b, notes } : b;
  });
}

/** Opens a version's file and pairs its pieces with the version's blocks; null if they don't line up. */
export function open(source: Source): Opened | null {
  let parts: Record<string, Uint8Array>;
  let read: ReturnType<typeof readUnitsAs>;
  try {
    parts = unzipDocx(source.bytes, true);
    read = readUnitsAs(parts, source.content.map(blockText));
  } catch {
    return null;
  }
  const byId: Opened['byId'] = new Map();
  const pieces: Opened['pieces'] = [];
  let i = 0;
  for (const u of read.units) {
    if (!u.block) {
      pieces.push({ el: u.el, id: null });
      continue;
    }
    const block = source.content[i++];
    if (!block || blockText(block) !== u.block.runs.map((r) => r.text).join('')) return null;
    byId.set(block.id, { el: u.el, block, image: u.block.image });
    pieces.push({ el: u.el, id: block.id });
  }
  if (i !== source.content.length) return null;
  return { parts, dom: read.dom, body: read.body, pieces, byId, levels: headingLevels(parts['word/styles.xml']), notes: new Map() };
}

/**
 * `others` are the draft's files, newest first, and `start` the version it
 * started from (which may also be one of them).
 */
export function buildDocx(main: Source, others: Source[], merged: Doc, start?: Source): Uint8Array | null {
  const base = open(main);
  if (!base) return null;
  const opened = new Map([...others, ...(start ? [start] : [])].map((s) => [s, open(s)]));
  const sources = others.map((s) => opened.get(s)).filter((s): s is Opened => !!s);
  const out = new Writer(base, (start && opened.get(start)) ?? undefined);

  // Empty paragraphs, page breaks and the like stay after the paragraph they followed.
  // If that paragraph is gone, they follow the one before it.
  const keep = new Set(merged.map((b) => b.id));
  const after = new Map<string | null, Element[]>();
  let anchor: string | null = null;
  let settings: Element | null = null;
  // Papers saved before equations were read have some with no paragraph of their own. One the draft took out, or changed (so it comes with the draft's text), goes.
  const lines = (file: Opened | undefined, all: boolean) => new Set((file?.pieces ?? []).filter((x) => all || !x.id).map((x) => equationLine(x.el)));
  const had = lines(start && (opened.get(start) ?? undefined), false);
  const has = lines(sources[0], true);
  for (const piece of base.pieces) {
    const line = piece.id ? '' : equationLine(piece.el);
    if (line && sources[0] && had.has(line) && !has.has(line)) continue;
    if (piece.id) {
      if (keep.has(piece.id)) anchor = piece.id;
    } else if (piece.el.localName === 'sectPr') {
      settings = piece.el;
    } else {
      after.set(anchor, [...(after.get(anchor) ?? []), piece.el]);
    }
  }

  const laid: Element[] = [];
  for (const block of merged) {
    const el = out.pieceFor(block, sources);
    if (!el) return null;
    laid.push(el);
  }
  for (const c of children(base.body)) base.body.removeChild(c);
  for (const el of after.get(null) ?? []) base.body.appendChild(el);
  merged.forEach((block, i) => {
    base.body.appendChild(laid[i]);
    for (const el of after.get(block.id) ?? []) base.body.appendChild(el);
  });
  if (settings) base.body.appendChild(settings);
  return out.finish();
}

class Writer {
  /** Each part's relationships, by the part's path. */
  private rels = new Map<string, Document>();
  private types: Document;
  private styleIds = new Set<string>();
  private numIds = new Set<string>();
  private relocated = new Map<Opened, Map<string, string | null>>();
  private n = 0;

  constructor(
    private base: Opened,
    private start: Opened | undefined,
  ) {
    this.types = parse(base.parts['[Content_Types].xml'] ?? strToU8(`<Types xmlns="${CT}"/>`));
    const styles = base.parts['word/styles.xml'];
    if (styles) for (const s of each(parse(styles), W, 'style')) this.styleIds.add(attr(s, 'styleId') ?? '');
    const numbering = base.parts['word/numbering.xml'];
    if (numbering) for (const num of each(parse(numbering), W, 'num')) this.numIds.add(attr(num, 'numId') ?? '');
  }

  /** Null if the text is new and belongs in a table or content control, which can't take it. */
  pieceFor(block: Block, sources: Opened[]): Element | null {
    const inMain = this.base.byId.get(block.id);
    const inDraft = sources[0]?.byId.get(block.id);
    if (inMain && sameBlock(inMain.block, block)) {
      // The draft may have changed only a footnote here. If it changed the words too, you chose the main document's side.
      const was = this.start?.byId.get(block.id);
      if (inDraft && [block, was?.block].some((b) => b && sameBlock(inDraft.block, b))) this.mergeNotes(inMain.el, block.id, sources[0], inDraft.el);
      if (inDraft) this.addComments(inMain.el, sources[0], inDraft.el);
      return inMain.el;
    }
    for (const s of sources) {
      const found = s.byId.get(block.id);
      if (!found || !sameBlock(found.block, block)) continue;
      const el = this.bring(s, found.el);
      // The main document may have changed only a footnote here. If it changed the words too, you chose the draft's side.
      const was = this.start?.byId.get(block.id);
      if (inMain && (!was || sameBlock(inMain.block, was.block))) this.mergeNotes(el, block.id, this.base, inMain.el);
      if (inMain) this.addComments(el, this.base, inMain.el);
      return el;
    }
    // New text: keep the look of the paragraph it replaces.
    let like: Element | undefined = inMain?.el;
    if (!like) {
      for (const s of sources) {
        const found = s.byId.get(block.id);
        if (found) {
          like = this.bring(s, found.el);
          break;
        }
      }
    }
    if (like && like.localName !== 'p') return null;
    if ([inMain, inDraft].some((side) => side && blockText(side.block).startsWith('[Equation]'))) return null;
    const equations = inMain && inDraft ? equationsIn(inDraft.el).map((e) => ({ ...e, el: this.bring(sources[0], e.el) })) : [];
    // Equations that weren't read when a side was saved aren't in the words you saw, so they stay.
    const mine = inMain ?? sources.map((s) => s.byId.get(block.id)).find(Boolean);
    const unread = [...(mine && like ? equationsIn(like).filter((e) => !blockText(mine.block).includes(e.text)) : []), ...equations.filter((e) => inDraft && !blockText(inDraft.block).includes(e.text))];
    const el = this.rewrite(like ?? this.base.dom.createElementNS(W, 'w:p'), block, equations);
    for (const e of unread) if (!equationsIn(el).some((x) => x.text === e.text)) insertAt(el, e.words, e.el);
    if (inMain && inDraft) {
      this.mergeNotes(el, block.id, sources[0], inDraft.el);
      this.addComments(el, sources[0], inDraft.el);
    }
    return el;
  }

  /** A piece from another file, made to fit this one. `part` is where it's from and going, if not the document itself. */
  private bring(from: Opened, el: Element, part = { from: DOC, to: DOC, dom: this.base.dom }): Element {
    const copy = part.dom.importNode(el, true) as Element;
    const all = [copy, ...each(copy)];
    for (const e of all) {
      if (!e.parentNode && e !== copy) continue;
      if (e.namespaceURI === W) {
        // Bookmarks belong to the other file.
        if (['bookmarkStart', 'bookmarkEnd', 'proofErr', 'permStart', 'permEnd'].includes(e.localName ?? '')) {
          e.parentNode?.removeChild(e);
          continue;
        }
        if (isCommentMark(e)) {
          const id = part.to === DOC ? this.commentId(from, attr(e, 'id')) : null;
          if (id) e.setAttributeNS(W, 'w:id', id);
          else drop(e);
          continue;
        }
        const kind = noteKind(e);
        if (kind) {
          const id = this.copyNote(from, kind, attr(e, 'id'));
          const run = runOf(e);
          if (!id) {
            drop(run?.parentNode ? run : e);
            continue;
          }
          e.setAttributeNS(W, 'w:id', id);
          if (run) raise(run);
        }
        if (e.localName === 'footnoteRef' || e.localName === 'endnoteRef') {
          const run = runOf(e);
          if (run) raise(run);
        }
        if (['pStyle', 'rStyle', 'tblStyle'].includes(e.localName ?? '') && !this.styleIds.has(attr(e, 'val') ?? '')) {
          e.parentNode?.removeChild(e);
          continue;
        }
        if (e.localName === 'numPr' && !this.numIds.has(attr(first(e, 'numId'), 'val') ?? '')) {
          e.parentNode?.removeChild(e);
          continue;
        }
      }
      e.removeAttributeNS(W14, 'paraId');
      e.removeAttributeNS(W14, 'textId');
      // Pictures and links point at the other file's parts; bring those along.
      const refs: { name: string; value: string }[] = [];
      for (let i = 0; i < e.attributes.length; i++) {
        const a = e.attributes[i];
        if (a.namespaceURI === R) refs.push({ name: a.name, value: a.value });
      }
      for (const ref of refs) {
        const id = this.relocate(from, ref.value, part);
        if (id) e.setAttributeNS(R, ref.name, id);
        else drop(runOf(e) ?? e);
      }
    }
    return copy;
  }

  /** Copies one of the other file's notes into this file. Returns its new id, or null if it's not there. */
  private copyNote(from: Opened, kind: NoteKind, id: string | null): string | null {
    const source = notesOf(from, kind);
    const note = source && findNote(source, kind, id);
    if (!note) return null;
    let own = notesOf(this.base, kind);
    if (!own) {
      // This file has no notes yet: start its list with the other file's separator lines.
      own = { path: `word/${kind}s.xml`, dom: parse(from.parts[source.path]) };
      for (const n of each(own.dom, W, kind)) if (!isSeparator(n)) drop(n);
      this.base.notes.set(kind, own);
      this.addRel(DOC, `${R}/${kind}s`, `${kind}s.xml`, false);
      const type = this.types.createElementNS(CT, 'Override');
      type.setAttribute('PartName', `/${own.path}`);
      type.setAttribute('ContentType', `application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}s+xml`);
      this.types.documentElement!.appendChild(type);
    }
    const next = String(Math.max(0, ...each(own.dom, W, kind).map((n) => Number(attr(n, 'id')) || 0)) + 1);
    const copy = this.bring(from, note, { from: source.path, to: own.path, dom: own.dom });
    copy.setAttributeNS(W, 'w:id', next);
    own.dom.documentElement!.appendChild(copy);
    return next;
  }

  /**
   * Brings a paragraph's notes in line with the other side's: adds the ones
   * the other side added since the draft started, and takes out the ones it
   * removed. A reworded note is one of each.
   */
  private mergeNotes(el: Element, id: string, other: Opened, otherEl: Element) {
    const was = this.start?.byId.get(id);
    const before = new Set(was ? notesIn(this.start!, was.el).map((n) => n.key) : []);
    const theirs = notesIn(other, otherEl);
    const mine = notesIn(this.base, el);
    const has = (notes: Note[], key: string) => notes.some((n) => n.key === key);
    for (const n of theirs) {
      if (before.has(n.key) || has(mine, n.key)) continue;
      const run = noteRun(n.ref);
      if (!run) continue;
      const copy = other === this.base ? run : this.bring(other, run);
      if (children(copy).some(noteKind)) insertAt(el, n.before, copy);
    }
    for (const n of mine) {
      if (!before.has(n.key) || has(theirs, n.key)) continue;
      const run = runOf(n.ref);
      drop(n.ref);
      if (run && !children(run).some((c) => c.localName !== 'rPr')) drop(run);
    }
  }

  /** The id in this file of one of the other file's comments, copied here if it's new. Null if the main document deleted it. */
  private commentId(from: Opened, id: string | null): string | null {
    const key = commentKeys(from).get(id ?? '');
    if (!key) return null;
    for (const [own, k] of commentKeys(this.base)) if (k === key) return own;
    if (this.start && [...commentKeys(this.start).values()].includes(key)) return null;
    return this.copyNote(from, 'comment', id);
  }

  /** Adds the comments the other side put on a paragraph since the draft started. None are taken out: some editors drop comments when they save. */
  private addComments(el: Element, other: Opened, otherEl: Element) {
    const found = commentsIn(otherEl);
    if (!found.length) return;
    const keys = commentKeys(other);
    const before = new Set(this.start ? commentKeys(this.start).values() : []);
    const mine = new Set(commentsIn(el).map((c) => c.id));
    for (const c of found) {
      if (before.has(keys.get(c.id) ?? '')) continue;
      const id = other === this.base ? c.id : this.commentId(other, c.id);
      if (id && !mine.has(id)) this.placeComment(el, { ...c, id });
    }
  }

  private placeComment(el: Element, c: Comment) {
    const mark = (name: string) => {
      const e = this.base.dom.createElementNS(W, `w:${name}`);
      e.setAttributeNS(W, 'w:id', c.id);
      return e;
    };
    // Each goes in right after the words before it, so the last one placed comes first.
    if (c.mark !== undefined) {
      const run = this.base.dom.createElementNS(W, 'w:r');
      run.appendChild(mark('commentReference'));
      insertAt(el, c.mark, run);
    }
    if (c.end !== undefined) insertAt(el, c.end, mark('commentRangeEnd'));
    if (c.start !== undefined) insertAt(el, c.start, mark('commentRangeStart'));
  }

  /** Word wants each comment marked once, and its words to have a start and then an end. A comment across paragraphs may have lost one. */
  private tidyComments() {
    const marks = each(this.base.body).filter(isCommentMark);
    const at = (name: string, id: string | null) => marks.findIndex((e) => e.localName === name && attr(e, 'id') === id);
    const extra = marks.filter((e, i) => {
      const id = attr(e, 'id');
      if (at(e.localName!, id) !== i) return true;
      if (e.localName === 'commentReference') return false;
      const start = at('commentRangeStart', id);
      return at('commentReference', id) < 0 || start < 0 || at('commentRangeEnd', id) < start;
    });
    for (const e of extra) drop(e);
  }

  /** Copies one of the other file's relationships (a link, or a picture and its image) into this file. */
  private relocate(from: Opened, id: string, part: { from: string; to: string }): string | null {
    let known = this.relocated.get(from);
    if (!known) this.relocated.set(from, (known = new Map()));
    const key = `${part.from} ${id}`;
    if (known.has(key)) return known.get(key)!;
    let result: string | null = null;
    const rels = from.parts[relsOf(part.from)];
    const rel = rels && each(parse(rels), PKG, 'Relationship').find((r) => r.getAttribute('Id') === id);
    if (rel) {
      const type = rel.getAttribute('Type') ?? '';
      const target = rel.getAttribute('Target') ?? '';
      if (rel.getAttribute('TargetMode') === 'External') {
        result = this.addRel(part.to, type, target, true);
      } else if (type === IMAGE) {
        const bytes = from.parts[resolve(folderOf(part.from), target)];
        const ext = (/\.([a-z0-9]+)$/i.exec(target)?.[1] ?? '').toLowerCase();
        if (bytes && IMAGE_TYPES[ext]) {
          let name: string;
          do name = `media/pb${++this.n}.${ext}`;
          while (this.base.parts[`word/${name}`]);
          this.base.parts[`word/${name}`] = bytes;
          this.ensureType(ext);
          result = this.addRel(part.to, type, folderOf(part.to) === 'word' ? name : `/word/${name}`, false);
        }
      }
    }
    known.set(key, result);
    return result;
  }

  private addRel(part: string, type: string, target: string, external: boolean): string {
    let rels = this.rels.get(part);
    if (!rels) this.rels.set(part, (rels = parse(this.base.parts[relsOf(part)] ?? strToU8(`<Relationships xmlns="${PKG}"/>`))));
    const taken = new Set(each(rels, PKG, 'Relationship').map((r) => r.getAttribute('Id')));
    let id: string;
    do id = `rIdPb${++this.n}`;
    while (taken.has(id));
    const rel = rels.createElementNS(PKG, 'Relationship');
    rel.setAttribute('Id', id);
    rel.setAttribute('Type', type);
    rel.setAttribute('Target', target);
    if (external) rel.setAttribute('TargetMode', 'External');
    rels.documentElement!.appendChild(rel);
    return id;
  }

  private ensureType(ext: string) {
    const has = each(this.types, CT, 'Default').some((d) => (d.getAttribute('Extension') ?? '').toLowerCase() === ext);
    if (has) return;
    const d = this.types.createElementNS(CT, 'Default');
    d.setAttribute('Extension', ext);
    d.setAttribute('ContentType', IMAGE_TYPES[ext]);
    this.types.documentElement!.appendChild(d);
  }

  /** The paragraph with new words, keeping its paragraph settings, its notes, comments and equations, and the look of its first run. `more` are equations from the other side. */
  private rewrite(p: Element, block: Block, more: Equation[] = []): Element {
    const dom = this.base.dom;
    const pPr = first(p, 'pPr');
    const firstRun = p.getElementsByTagNameNS(W, 'r')[0];
    const look = firstRun && first(firstRun, 'rPr');
    const notes = notesIn(this.base, p).map((n) => ({ before: n.before, run: noteRun(n.ref) }));
    const comments = commentsIn(p);
    const equations = equationsIn(p);
    for (const e of more) if (!equations.some((x) => x.text === e.text)) equations.push(e);
    for (const c of children(p)) if (c !== pPr) p.removeChild(c);

    // Heading or not, as the merged text says.
    const style = this.styleFor(block);
    const props = pPr ?? (style !== undefined ? (p.insertBefore(dom.createElementNS(W, 'w:pPr'), p.firstChild) as Element) : undefined);
    if (props && style !== undefined) {
      const current = first(props, 'pStyle');
      if (style === null) {
        if (current && this.base.levels.has(attr(current, 'val') ?? '')) props.removeChild(current);
      } else if (!current || this.base.levels.get(attr(current, 'val') ?? '') !== block.level) {
        const el = current ?? (props.insertBefore(dom.createElementNS(W, 'w:pStyle'), props.firstChild) as Element);
        el.setAttributeNS(W, 'w:val', style);
      }
    }
    for (const piece of withEquations(block.runs, equations)) p.appendChild('text' in piece ? this.run(piece, look) : piece.el);
    for (const n of notes) if (n.run) insertAt(p, n.before, n.run);
    for (const c of comments) this.placeComment(p, c);
    return p;
  }

  /** The style id for a block: a heading style of its level, null for a plain paragraph, undefined if this file has none. */
  private styleFor(block: Block): string | null | undefined {
    if (block.type !== 'heading') return null;
    for (const [id, level] of this.base.levels) if (level === (block.level ?? 1) && id !== 'Title') return id;
    return undefined;
  }

  private run(run: Run, look: Element | undefined): Element {
    const dom = this.base.dom;
    const r = dom.createElementNS(W, 'w:r');
    const rPr = look ? (look.cloneNode(true) as Element) : dom.createElementNS(W, 'w:rPr');
    for (const c of children(rPr)) if (['b', 'bCs', 'i', 'iCs'].includes(c.localName ?? '')) rPr.removeChild(c);
    // Word expects these right after the font settings.
    const before = children(rPr).find((c) => !['rStyle', 'rFonts'].includes(c.localName ?? '')) ?? null;
    if (run.bold) rPr.insertBefore(dom.createElementNS(W, 'w:b'), before);
    if (run.italic) rPr.insertBefore(dom.createElementNS(W, 'w:i'), before);
    if (rPr.firstChild) r.appendChild(rPr);
    run.text.split('\t').forEach((part, i) => {
      if (i) r.appendChild(dom.createElementNS(W, 'w:tab'));
      if (!part) return;
      const t = dom.createElementNS(W, 'w:t');
      t.setAttributeNS(XML, 'xml:space', 'preserve');
      t.appendChild(dom.createTextNode(part));
      r.appendChild(t);
    });
    return r;
  }

  finish(): Uint8Array {
    const parts = this.base.parts;
    this.tidyComments();
    parts[DOC] = xmlBytes(this.base.dom);
    for (const notes of this.base.notes.values()) if (notes) parts[notes.path] = xmlBytes(notes.dom);
    for (const [part, rels] of this.rels) parts[relsOf(part)] = xmlBytes(rels);
    parts['[Content_Types].xml'] = xmlBytes(this.types);
    return zipSync(parts, { level: 6 });
  }
}

/** Every element under a node, or only those with this name. */
function each(node: Document | Element, ns?: string, name?: string): Element[] {
  const list = ns && name ? node.getElementsByTagNameNS(ns, name) : node.getElementsByTagName('*');
  const out: Element[] = [];
  for (let i = 0; i < list.length; i++) out.push(list[i]);
  return out;
}

function runOf(el: Element): Element | null {
  for (let n: Element | null = el; n; n = n.parentNode as Element | null) if (n.namespaceURI === W && n.localName === 'r') return n;
  return null;
}

function drop(el: Element | null) {
  el?.parentNode?.removeChild(el);
}

function noteKind(el: Element): NoteKind | null {
  if (el.namespaceURI !== W) return null;
  return el.localName === 'footnoteReference' ? 'footnote' : el.localName === 'endnoteReference' ? 'endnote' : null;
}

/** The line Word draws above the notes is kept as a note too. */
function isSeparator(note: Element): boolean {
  return !['normal', null].includes(attr(note, 'type'));
}

function notesOf(file: Opened, kind: NoteKind): NotesPart | null {
  let part = file.notes.get(kind);
  if (part === undefined) {
    const rels = file.parts[DOC_RELS];
    const rel = rels && each(parse(rels), PKG, 'Relationship').find((r) => r.getAttribute('Type')?.endsWith(`/${kind}s`));
    const path = rel ? resolve('word', rel.getAttribute('Target') ?? '') : '';
    part = file.parts[path] ? { path, dom: parse(file.parts[path]) } : null;
    file.notes.set(kind, part);
  }
  return part;
}

function findNote(part: NotesPart, kind: NoteKind, id: string | null): Element | undefined {
  return each(part.dom, W, kind).find((n) => attr(n, 'id') === id && !isSeparator(n));
}

function isCommentMark(el: Element): boolean {
  return el.namespaceURI === W && ['commentRangeStart', 'commentRangeEnd', 'commentReference'].includes(el.localName ?? '');
}

/** The file's comments by id: who wrote each, when, and what it says, so one can be found in another file. */
function commentKeys(file: Opened): Map<string, string> {
  const part = notesOf(file, 'comment');
  return new Map((part ? each(part.dom, W, 'comment') : []).map((c) => [attr(c, 'id') ?? '', [attr(c, 'author'), attr(c, 'date'), each(c, W, 't').map((t) => t.textContent ?? '').join('')].join('\n')]));
}

function commentsIn(el: Element): Comment[] {
  const out = new Map<string, Comment>();
  let before = '';
  for (const e of each(el)) {
    before += charsOf(e);
    const id = isCommentMark(e) ? attr(e, 'id') : null;
    if (id === null) continue;
    const c = out.get(id) ?? { id };
    c[e.localName === 'commentRangeStart' ? 'start' : e.localName === 'commentRangeEnd' ? 'end' : 'mark'] ??= before;
    out.set(id, c);
  }
  return [...out.values()];
}

/** The text a run's child stands for, as readDocx reads it. */
function charsOf(el: Element): string {
  if (el.namespaceURI !== W || (el.parentNode as Element | null)?.localName !== 'r') return '';
  if (el.localName === 't') return el.textContent ?? '';
  if (el.localName === 'tab') return '\t';
  if (el.localName === 'noBreakHyphen') return '-';
  return el.localName === 'br' && attr(el, 'type') !== 'page' ? ' ' : '';
}

/** An equation in a paragraph: its text, and the paragraph's text up to it, with (`before`) and without (`words`) other equations. */
type Equation = { el: Element; text: string; before: string; words: string };

/** The equations of a paragraph, as text; empty if it has none. */
const equationLine = (el: Element) => equationsIn(el).map((e) => e.text).join(' ');

function equationsIn(p: Element): Equation[] {
  const out: Equation[] = [];
  let before = '';
  let words = '';
  for (const el of each(p)) {
    const text = isEquation(el) ? equationText(el) : '';
    if (text) out.push({ el, text, before, words });
    before += text || charsOf(el);
    words += charsOf(el);
  }
  return out;
}

/** New text with the equations that are still in it, as equations: at the same place, or anywhere if it couldn't be a plain word. */
function withEquations(runs: Run[], equations: Equation[]): (Run | { el: Element })[] {
  const text = runs.map((r) => r.text).join('');
  const found: { from: number; to: number; el: Element }[] = [];
  for (const e of equations) {
    let from = placeOf(text, e.before);
    if (!text.startsWith(e.text, from)) from = /^[\p{L}\p{N}\s]*$/u.test(e.text) ? -1 : text.indexOf(e.text);
    const to = from + e.text.length;
    if (from >= 0 && !found.some((f) => from < f.to && to > f.from)) found.push({ from, to, el: e.el });
  }
  found.sort((a, b) => a.from - b.from);
  const out: (Run | { el: Element })[] = [];
  const placed = new Set<Element>();
  let start = 0;
  for (const run of runs) {
    const end = start + run.text.length;
    let at = start;
    while (at < end) {
      const next = found.find((f) => f.to > at);
      if (next && next.from <= at) {
        if (!placed.has(next.el)) out.push({ el: next.el });
        placed.add(next.el);
        at = next.to;
      } else {
        const to = Math.min(end, next?.from ?? end);
        out.push({ ...run, text: text.slice(at, to) });
        at = to;
      }
    }
    start = end;
  }
  return out;
}

/** The notes in a paragraph or table, in order. */
function notesIn(file: Opened, el: Element): Note[] {
  const out: Note[] = [];
  const seen = new Map<string, number>();
  let before = '';
  for (const e of each(el)) {
    const kind = noteKind(e);
    if (!kind) {
      before += charsOf(e);
      continue;
    }
    const part = notesOf(file, kind);
    const note = part && findNote(part, kind, attr(e, 'id'));
    if (!note) continue;
    const text = `${kind} ${each(note, W, 't').map((t) => t.textContent ?? '').join('').trim()}`;
    const n = (seen.get(text) ?? 0) + 1;
    seen.set(text, n);
    out.push({ key: `${text} ${n}`, before, ref: e });
  }
  return out;
}

/** A copy of the run a note's number is in, with only the number in it. */
function noteRun(ref: Element): Element | null {
  const run = runOf(ref);
  if (!run) return null;
  const at = children(run).indexOf(ref);
  const copy = run.cloneNode(true) as Element;
  children(copy).forEach((c, i) => {
    if (i !== at && c.localName !== 'rPr') copy.removeChild(c);
  });
  return copy;
}

/** Makes a note's number superscript if the style that did so isn't in this file. */
function raise(run: Element) {
  const props = first(run, 'rPr') ?? (run.insertBefore(run.ownerDocument!.createElementNS(W, 'w:rPr'), run.firstChild) as Element);
  if (first(props, 'rStyle') || first(props, 'vertAlign')) return;
  const el = run.ownerDocument!.createElementNS(W, 'w:vertAlign');
  el.setAttributeNS(W, 'w:val', 'superscript');
  props.insertBefore(el, children(props).find((c) => ['rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish'].includes(c.localName ?? '')) ?? null);
}

/** Puts a note's run into a paragraph after the words it followed, or at the end if those are gone. */
function insertAt(el: Element, before: string, note: Element) {
  const pieces = each(el).filter((e) => charsOf(e));
  const at = placeOf(pieces.map(charsOf).join(''), before);
  let end = 0;
  for (const piece of pieces) {
    const start = end;
    end += charsOf(piece).length;
    if (at > end || (at === 0 && before)) continue;
    const run = runOf(piece)!;
    if (at === 0) {
      run.parentNode!.insertBefore(note, run);
      return;
    }
    // Split the run where the note goes: what's left of this text, and everything after it, moves to a second run.
    const rest: Element[] = children(run).slice(children(run).indexOf(piece) + 1);
    if (at < end) {
      const tail = piece.cloneNode(true) as Element;
      tail.textContent = piece.textContent!.slice(at - start);
      piece.textContent = piece.textContent!.slice(0, at - start);
      for (const t of [piece, tail]) t.setAttributeNS(XML, 'xml:space', 'preserve');
      rest.unshift(tail);
    }
    if (rest.length && !noteKind(rest[0])) {
      const second = run.cloneNode(false) as Element;
      const props = first(run, 'rPr');
      if (props) second.appendChild(props.cloneNode(true));
      for (const c of rest) second.appendChild(c);
      run.parentNode!.insertBefore(second, run.nextSibling);
    }
    // After any notes already there, so several in one place keep their order.
    let next = run.nextSibling;
    while (next && next.nodeType === 1 && children(next as Element).some(noteKind)) next = next.nextSibling;
    run.parentNode!.insertBefore(note, next);
    return;
  }
  (el.localName === 'p' ? el : (each(el, W, 'p').at(-1) ?? el)).appendChild(note);
}

/** Where in `text` a note that followed `before` goes: after the longest ending of `before` still there. */
function placeOf(text: string, before: string): number {
  if (!before) return 0;
  if (text.startsWith(before)) return before.length;
  for (let n = Math.min(before.length, 60); n > 0; n--) {
    const words = before.slice(-n);
    // A few letters could be from any word; a full stop or comma is still a good place.
    if (n < 4 && /[\p{L}\p{N}\s]/u.test(words)) continue;
    let best = -1;
    for (let i = text.indexOf(words); i >= 0; i = text.indexOf(words, i + 1)) {
      if (best < 0 || Math.abs(i + n - before.length) < Math.abs(best - before.length)) best = i + n;
    }
    if (best >= 0) return best;
  }
  return text.length;
}

function folderOf(path: string): string {
  return path.slice(0, path.lastIndexOf('/'));
}

function relsOf(part: string): string {
  return `${folderOf(part)}/_rels/${part.slice(part.lastIndexOf('/') + 1)}.rels`;
}

/** A relationship target, from the folder its part is in. */
function resolve(folder: string, target: string): string {
  const out = target.startsWith('/') ? [] : folder.split('/');
  for (const seg of target.replace(/^\//, '').split('/')) {
    if (seg === '..') out.pop();
    else if (seg && seg !== '.') out.push(seg);
  }
  return out.join('/');
}

function xmlBytes(dom: Document): Uint8Array {
  const xml = new XMLSerializer().serializeToString(dom);
  return strToU8(xml.startsWith('<?xml') ? xml : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${xml}`);
}
