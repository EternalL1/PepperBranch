/**
 * Reads a Word file (.docx) into a document: its headings and paragraphs, with
 * bold and italic. The file itself is kept as it is; this is the text we
 * compare and merge.
 *
 * - Headings come from Word's Title and Heading 1–3 styles (and styles based on them).
 * - Hyperlinks, fields and content controls come in as their text.
 * - A table comes in as one block, "[Table] a | b / c | d", so a change in it shows.
 * - A paragraph that's only a picture comes in as "[Image]" with its alt text.
 *   Every paragraph with pictures also carries their fingerprints, so a swapped
 *   picture counts as a change.
 * - An equation comes in as one line of text, "E=mc^2". A paragraph that's only
 *   an equation comes in as "[Equation] E=mc^2".
 * - Empty paragraphs, page breaks and hidden text are left out.
 * - Files with tracked changes are refused: which text counts isn't settled yet.
 */

import { DOMParser, type Element, type Document } from '@xmldom/xmldom';
import { unzipSync } from 'fflate';
import { newId } from '../versioning/ids';
import { MAX_BLOCKS, MAX_CHARS } from '../versioning/validate';
import { type Block, type Doc, type Run, normalizeRuns } from '../versioning/types';

export const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const M = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
const V = 'urn:schemas-microsoft-com:vml';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
/** The most a part of the file may unpack to, so a tiny file can't unpack to gigabytes. */
const MAX_PART = 50 * 1024 * 1024;

export type DocxProblem = 'not-docx' | 'tracked' | 'too-long';

export class DocxError extends Error {
  constructor(readonly problem: DocxProblem) {
    super(problem);
  }
}

export function readDocx(bytes: Uint8Array, makeId: () => string = newId): Doc {
  return toDoc(readUnits(unzipDocx(bytes)).units, makeId);
}

function toDoc(units: Unit[], makeId: () => string = newId): Doc {
  return units.flatMap((u) => (u.block ? [{ id: makeId(), ...u.block }] : []));
}

/**
 * Reads a new file of a paper that may have been saved before equations were
 * read. Those have no equations in their text, and reading them all now would
 * make each one look added, once by each person uploading. So equations the
 * `earlier` file already had are read as they were then; new and changed ones
 * are read as usual. `earlier` is only asked for when the file has equations.
 */
export async function readDocxLike(bytes: Uint8Array, content: Doc, earlier: () => Promise<Uint8Array | null>): Promise<Doc> {
  const parts = unzipDocx(bytes);
  const { units } = readUnits(parts);
  const plain = readUnits(parts, false).units;
  if (units.every((u, i) => textOf(u) === textOf(plain[i]))) return toDoc(units);
  const file = await earlier();
  if (!file) return toDoc(units);
  const was = unzipDocx(file);
  const saved = readUnitsAs(was, content.map((b) => b.runs.map((r) => r.text).join(''))).units;
  // How many paragraphs with this text had an equation that wasn't read.
  const unread = new Map<string, number>();
  readUnits(was).units.forEach((u, i) => {
    if (textOf(u) !== textOf(saved[i])) unread.set(textOf(u), (unread.get(textOf(u)) ?? 0) + 1);
  });
  return toDoc(
    units.map((u, i) => {
      const left = unread.get(textOf(u)) ?? 0;
      if (left) unread.set(textOf(u), left - 1);
      return left ? plain[i] : u;
    }),
  );
}

/**
 * A version's file, read to match the text saved with it: each paragraph with
 * its equations, or without if that's how it was saved.
 */
export function readUnitsAs(parts: Record<string, Uint8Array>, saved: string[]): ReturnType<typeof readUnits> {
  const read = readUnits(parts);
  const texts = read.units.map(textOf).filter(Boolean);
  if (texts.length === saved.length && texts.every((t, i) => t === saved[i])) return read;
  const plain = readUnits(parts, false).units;
  let at = 0;
  const units = read.units.map((u, i): Unit => {
    const asRead = textOf(u) === saved[at] || textOf(u) === textOf(plain[i]);
    const block = asRead || (plain[i].block && textOf(plain[i]) !== saved[at]) ? u.block : plain[i].block;
    if (block) at++;
    return { el: u.el, block };
  });
  return { ...read, units };
}

const textOf = (u: Unit) => u.block?.runs.map((r) => r.text).join('') ?? '';

/**
 * One top-level piece of the document body, in order: a paragraph, a table,
 * a content control, or something with no text for us (an empty paragraph, a
 * page break, the page settings). Each piece is at most one block, so a
 * version's blocks line up with its file's pieces when the file is rebuilt.
 */
export interface Unit {
  el: Element;
  block: Omit<Block, 'id'> | null;
}

export function readUnits(parts: Record<string, Uint8Array>, equations = true): { dom: Document; body: Element; units: Unit[] } {
  const main = parts['word/document.xml'];
  if (!main) throw new DocxError('not-docx');
  const levels = headingLevels(parts['word/styles.xml']);
  const print = pictureFingerprints(parts);
  const dom = parse(main);
  const root = dom.documentElement;
  const body = root && first(root, 'body');
  if (!body) throw new DocxError('not-docx');
  for (const tag of ['ins', 'del', 'moveFrom', 'moveTo']) {
    if (body.getElementsByTagNameNS(W, tag).length) throw new DocxError('tracked');
  }

  let blocks = 0;
  let chars = 0;
  const units = children(body).map((el): Unit => {
    let block = blockOf(el, levels, print, equations);
    if (block) block = { ...block, runs: normalizeRuns(block.runs) };
    if (!block?.runs.some((r) => r.text.trim())) return { el, block: null };
    chars += block.runs.reduce((n, r) => n + r.text.length, 0);
    if (++blocks > MAX_BLOCKS || chars > MAX_CHARS) throw new DocxError('too-long');
    return { el, block };
  });
  return { dom, body, units };
}

type Print = (rId: string) => string | null;

function blockOf(el: Element, levels: Map<string, 1 | 2 | 3>, print: Print, equations: boolean): Omit<Block, 'id'> | null {
  if (el.namespaceURI !== W) return null;
  if (el.localName === 'p') return paragraph(el, levels, print, equations);
  if (el.localName === 'tbl') return { type: 'paragraph', runs: [{ text: tableText(el, equations) }] };
  if (el.localName !== 'sdt' && el.localName !== 'customXml') return null;
  // A content control around paragraphs: one block for the lot.
  const inner: Omit<Block, 'id'>[] = [];
  const walk = (parent: Element) => {
    for (const c of children(parent)) {
      if (c.localName === 'sdt') {
        const content = first(c, 'sdtContent');
        if (content) walk(content);
      } else if (c.localName === 'customXml') walk(c);
      else {
        const b = blockOf(c, levels, print, equations);
        if (b && b.runs.some((r) => r.text.trim())) inner.push(b);
      }
    }
  };
  walk(el.localName === 'sdt' ? (first(el, 'sdtContent') ?? el) : el);
  if (inner.length <= 1) return inner[0] ?? null;
  const gallery = el.getElementsByTagNameNS(W, 'docPartGallery')[0];
  if (/table of contents/i.test(attr(gallery, 'val') ?? '')) return { type: 'paragraph', runs: [{ text: '[Table of contents]' }] };
  return { type: 'paragraph', runs: [{ text: inner.map((b) => b.runs.map((r) => r.text).join('')).join(' / ') }] };
}

const READ = new Set(['word/document.xml', 'word/styles.xml', 'word/_rels/document.xml.rels']);

/** The file's parts. Only the ones the reader needs, unless `all`. */
export function unzipDocx(bytes: Uint8Array, all = false): Record<string, Uint8Array> {
  let tooBig = false;
  let total = 0;
  let parts: Record<string, Uint8Array>;
  try {
    parts = unzipSync(bytes, {
      filter: (f) => {
        if (!all && !READ.has(f.name) && !f.name.startsWith('word/media/')) return false;
        total += f.originalSize;
        if (f.originalSize > MAX_PART || total > 4 * MAX_PART) tooBig = true;
        return !tooBig;
      },
    });
  } catch {
    throw new DocxError('not-docx');
  }
  if (tooBig) throw new DocxError('too-long');
  return parts;
}

export function parse(xml: Uint8Array) {
  try {
    return new DOMParser({ onError: (level) => { if (level !== 'warning') throw new Error('bad xml'); } }).parseFromString(
      new TextDecoder().decode(xml),
      'text/xml',
    );
  } catch {
    throw new DocxError('not-docx');
  }
}

/** Element children only, in order. */
export function children(el: Element): Element[] {
  const out: Element[] = [];
  for (let n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 1) out.push(n as Element);
  return out;
}

export function first(el: Element, name: string): Element | undefined {
  return children(el).find((c) => c.namespaceURI === W && c.localName === name);
}

export function attr(el: Element | undefined, name: string): string | null {
  return el ? el.getAttributeNS(W, name) || el.getAttribute(`w:${name}`) || null : null;
}

/** On/off properties like bold: present means on, unless its value says off. */
function isOn(props: Element | undefined, name: string): boolean {
  const el = props && first(props, name);
  if (!el) return false;
  const v = attr(el, 'val');
  return v === null || !['0', 'false', 'off', 'none'].includes(v);
}

/** Which paragraph styles are headings, and their level (1–3), following "based on". */
export function headingLevels(stylesXml: Uint8Array | undefined): Map<string, 1 | 2 | 3> {
  const out = new Map<string, 1 | 2 | 3>();
  if (!stylesXml) return out;
  const styles = new Map<string, { name: string; basedOn: string | null }>();
  const list = parse(stylesXml).getElementsByTagNameNS(W, 'style');
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const id = attr(s, 'styleId');
    if (!id || attr(s, 'type') !== 'paragraph') continue;
    styles.set(id, { name: (attr(first(s, 'name'), 'val') ?? '').toLowerCase(), basedOn: attr(first(s, 'basedOn'), 'val') });
  }
  for (const id of styles.keys()) {
    const seen = new Set<string>();
    for (let at: string | null = id; at && !seen.has(at); at = styles.get(at)?.basedOn ?? null) {
      seen.add(at);
      const name = styles.get(at)?.name ?? '';
      const h = /^heading ([1-9])$/.exec(name);
      if (name === 'title' || h) {
        out.set(id, name === 'title' ? 1 : (Math.min(Number(h![1]), 3) as 1 | 2 | 3));
        break;
      }
    }
  }
  return out;
}

function paragraph(p: Element, levels: Map<string, 1 | 2 | 3>, print: Print, equations: boolean): Omit<Block, 'id'> {
  const props = first(p, 'pPr');
  const level = levels.get(attr(first(props ?? p, 'pStyle'), 'val') ?? '');
  const runs: Run[] = [];
  let image = '';
  let words = false;
  const prints: string[] = [];

  const walk = (el: Element) => {
    for (const c of children(el)) {
      if (c.namespaceURI !== W) {
        // Pictures sit inside markup from other namespaces; anything else there but equations has no text for us.
        const text = equations && isEquation(c) ? equationText(c) : '';
        if (text) runs.push({ text });
        continue;
      }
      switch (c.localName) {
        case 'r':
          run(c);
          break;
        case 'hyperlink':
        case 'smartTag':
        case 'fldSimple':
        case 'customXml':
          walk(c);
          break;
        case 'sdt': {
          const content = first(c, 'sdtContent');
          if (content) walk(content);
          break;
        }
      }
    }
  };

  const run = (r: Element) => {
    const rPr = first(r, 'rPr');
    if (isOn(rPr, 'vanish')) return; // hidden text
    const bold = isOn(rPr, 'b');
    const italic = isOn(rPr, 'i');
    let text = '';
    for (const c of children(r)) {
      if (c.namespaceURI !== W) continue;
      if (c.localName === 't') text += c.textContent ?? '';
      else if (c.localName === 'tab') text += '\t';
      else if (c.localName === 'br' && attr(c, 'type') !== 'page') text += ' ';
      else if (c.localName === 'noBreakHyphen') text += '-';
      else if (c.localName === 'drawing' || c.localName === 'pict') {
        image ||= altText(c) || 'Image';
        for (const rId of pictureIds(c)) {
          const fp = print(rId);
          if (fp && prints.length < 50) prints.push(fp);
        }
      }
    }
    if (text.trim()) words = true;
    if (text) runs.push({ text, ...(bold ? { bold: true } : {}), ...(italic ? { italic: true } : {}) });
  };

  walk(p);
  const pictures = prints.length ? { image: prints.join(',') } : {};
  if (!runs.some((r) => r.text.trim()) && image) return { type: 'paragraph', runs: [{ text: image === 'Image' ? '[Image]' : `[Image: ${image}]` }], ...pictures };
  if (!runs.some((r) => r.text.trim())) return { type: 'paragraph', runs: [] };
  if (!words) return { type: 'paragraph', runs: [{ text: `[Equation] ${runs.map((r) => r.text).join('').trim()}` }], ...pictures };
  return level ? { type: 'heading', level, runs, ...pictures } : { type: 'paragraph', runs, ...pictures };
}

/** The relationship ids of the pictures in a drawing (DrawingML) or an older VML picture. */
function pictureIds(el: Element): string[] {
  const ids: string[] = [];
  const blips = el.getElementsByTagNameNS(A, 'blip');
  for (let i = 0; i < blips.length; i++) {
    const id = blips[i].getAttributeNS(R, 'embed');
    if (id) ids.push(id);
  }
  const vml = el.getElementsByTagNameNS(V, 'imagedata');
  for (let i = 0; i < vml.length; i++) {
    const id = vml[i].getAttributeNS(R, 'id');
    if (id) ids.push(id);
  }
  return ids;
}

/**
 * Looks up a picture's fingerprint by its relationship id: a short hash of the
 * picture file, so the same picture gives the same fingerprint in every file.
 * Linked (not embedded) pictures and missing files give none.
 */
function pictureFingerprints(parts: Record<string, Uint8Array>): Print {
  const targets = new Map<string, string>();
  const rels = parts['word/_rels/document.xml.rels'];
  if (rels) {
    const list = parse(rels).getElementsByTagNameNS(PKG, 'Relationship');
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const id = r.getAttribute('Id');
      const target = r.getAttribute('Target');
      if (!id || !target || r.getAttribute('TargetMode') === 'External') continue;
      targets.set(id, target.startsWith('/') ? target.slice(1) : `word/${target}`.replace(/[^/]+\/\.\.\//g, ''));
    }
  }
  const done = new Map<string, string | null>();
  return (rId) => {
    if (!done.has(rId)) {
      const bytes = parts[targets.get(rId) ?? ''];
      done.set(rId, bytes ? fingerprint(bytes) : null);
    }
    return done.get(rId)!;
  };
}

/** FNV-1a, 32 bits, as 8 hex digits: enough to tell one picture from another. */
export function fingerprint(bytes: Uint8Array): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

function altText(drawing: Element): string {
  const props = drawing.getElementsByTagNameNS(WP, 'docPr')[0];
  return (props?.getAttribute('descr') || props?.getAttribute('title') || '').trim();
}

/** An equation, or a line of them. Not the parts inside one. */
export function isEquation(el: Element): boolean {
  return el.namespaceURI === M && (el.localName === 'oMathPara' || (el.localName === 'oMath' && (el.parentNode as Element | null)?.localName !== 'oMathPara'));
}

/** An equation as one line of text: x^2, x_1, (a+b)/(c), √(x). Enough to read it, and to see that it changed. */
export function equationText(el: Element): string {
  const part = (name: string) => children(el).filter((c) => c.namespaceURI === M && c.localName === name).map(inside).join('');
  const inside = (e: Element) => children(e).filter((c) => !c.localName?.endsWith('Pr')).map(equationText).join('');
  const small = (s: string) => ([...s].length > 1 ? `(${s})` : s);
  const sub = () => (part('sub') ? `_${small(part('sub'))}` : '');
  const sup = () => (part('sup') ? `^${small(part('sup'))}` : '');
  /** A sign set in the properties of a part of the equation; '' means it's hidden, null that Word's usual one is used. */
  const sign = (name: string) => {
    const props = children(el).find((c) => c.localName === `${el.localName}Pr`);
    const e = props && children(props).find((c) => c.localName === name);
    return e ? (e.getAttributeNS(M, 'val') ?? e.getAttribute('m:val') ?? '') : null;
  };
  switch (el.localName) {
    case 't':
      return el.textContent ?? '';
    case 'f':
      return `(${part('num')})/(${part('den')})`;
    case 'sSub':
    case 'sSup':
    case 'sSubSup':
      return `${part('e')}${sub()}${sup()}`;
    case 'sPre':
      return `${sub()}${sup()}${part('e')}`;
    case 'rad':
      return `${part('deg') ? `${small(part('deg'))}` : ''}√(${part('e')})`;
    case 'nary':
      return `${sign('chr') ?? '∫'}${sub()}${sup()} ${part('e')}`;
    case 'd':
      return `${sign('begChr') ?? '('}${children(el).filter((c) => c.localName === 'e').map(inside).join(sign('sepChr') ?? '|')}${sign('endChr') ?? ')'}`;
    case 'm':
      return `[${children(el).filter((c) => c.localName === 'mr').map((r) => children(r).map(inside).join(', ')).join('; ')}]`;
    case 'limLow':
    case 'limUpp':
      return `${part('e')}${el.localName === 'limLow' ? '_' : '^'}${small(part('lim'))}`;
    case 'acc':
    case 'groupChr':
      return `${part('e')}${sign('chr') ?? (el.localName === 'acc' ? '\u0302' : '\u23df')}`;
    case 'oMathPara':
      return children(el).filter((c) => c.localName === 'oMath').map(equationText).join(' ');
    default:
      return inside(el);
  }
}

/** A table as one line: cells split by " | ", rows by " / ". */
function tableText(tbl: Element, equations: boolean): string {
  const rows: string[] = [];
  for (const tr of children(tbl).filter((c) => c.localName === 'tr')) {
    const cells = children(tr)
      .filter((c) => c.localName === 'tc' || c.localName === 'sdt')
      .map((tc) => {
        const all = tc.getElementsByTagName('*');
        let s = '';
        for (let i = 0; i < all.length; i++) {
          if (all[i].namespaceURI === W && all[i].localName === 't') s += all[i].textContent ?? '';
          else if (equations && isEquation(all[i])) s += equationText(all[i]);
        }
        return s.trim();
      });
    rows.push(cells.join(' | '));
  }
  return `[Table] ${rows.join(' / ')}`;
}

/** What to tell the person when their file is refused. */
export function docxMessage(name: string, e: DocxError): string {
  switch (e.problem) {
    case 'tracked':
      return `${name} has tracked changes. In Word, accept or reject them (Review → Accept), save, and upload it again.`;
    case 'too-long':
      return `${name} is too long to bring in.`;
    default:
      return `${name} doesn’t look like a Word document. Save it as .docx and try again.`;
  }
}
