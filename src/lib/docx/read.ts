/**
 * Reads a Word file (.docx) into a document: its headings and paragraphs, with
 * bold and italic. The file itself is kept as it is; this is the text we
 * compare and merge.
 *
 * - Headings come from Word's Title and Heading 1–3 styles (and styles based on them).
 * - Hyperlinks, fields and content controls come in as their text.
 * - A table comes in as one block, "[Table] a | b / c | d", so a change in it shows.
 * - A paragraph that's only a picture comes in as "[Image]" with its alt text.
 * - Empty paragraphs, page breaks and hidden text are left out.
 * - Files with tracked changes are refused: which text counts isn't settled yet.
 */

import { DOMParser, type Element } from '@xmldom/xmldom';
import { unzipSync } from 'fflate';
import { newId } from '../versioning/ids';
import { MAX_BLOCKS, MAX_CHARS } from '../versioning/validate';
import { type Block, type Doc, type Run, normalizeRuns } from '../versioning/types';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
/** The most a part of the file may unpack to, so a tiny file can't unpack to gigabytes. */
const MAX_PART = 50 * 1024 * 1024;

export type DocxProblem = 'not-docx' | 'tracked' | 'too-long';

export class DocxError extends Error {
  constructor(readonly problem: DocxProblem) {
    super(problem);
  }
}

export function readDocx(bytes: Uint8Array, makeId: () => string = newId): Doc {
  const parts = unzip(bytes);
  const main = parts['word/document.xml'];
  if (!main) throw new DocxError('not-docx');
  const levels = headingLevels(parts['word/styles.xml']);
  const root = parse(main).documentElement;
  const body = root && first(root, 'body');
  if (!body) throw new DocxError('not-docx');
  for (const tag of ['ins', 'del', 'moveFrom', 'moveTo']) {
    if (body.getElementsByTagNameNS(W, tag).length) throw new DocxError('tracked');
  }

  const doc: Doc = [];
  let chars = 0;
  const push = (block: Omit<Block, 'id'>) => {
    block.runs = normalizeRuns(block.runs);
    if (!block.runs.length) return;
    chars += block.runs.reduce((n, r) => n + r.text.length, 0);
    if (doc.length >= MAX_BLOCKS || chars > MAX_CHARS) throw new DocxError('too-long');
    doc.push({ id: makeId(), ...block });
  };

  const walk = (parent: Element) => {
    for (const el of children(parent)) {
      if (el.localName === 'p') push(paragraph(el, levels));
      else if (el.localName === 'tbl') push({ type: 'paragraph', runs: [{ text: tableText(el) }] });
      else if (el.localName === 'sdt') {
        const content = first(el, 'sdtContent');
        if (content) walk(content);
      } else if (el.localName === 'customXml') walk(el);
    }
  };
  walk(body);
  return doc;
}

function unzip(bytes: Uint8Array): Record<string, Uint8Array> {
  let tooBig = false;
  let parts: Record<string, Uint8Array>;
  try {
    parts = unzipSync(bytes, {
      filter: (f) => {
        if (f.name !== 'word/document.xml' && f.name !== 'word/styles.xml') return false;
        if (f.originalSize > MAX_PART) tooBig = true;
        return !tooBig;
      },
    });
  } catch {
    throw new DocxError('not-docx');
  }
  if (tooBig) throw new DocxError('too-long');
  return parts;
}

function parse(xml: Uint8Array) {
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
function children(el: Element): Element[] {
  const out: Element[] = [];
  for (let n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 1) out.push(n as Element);
  return out;
}

function first(el: Element, name: string): Element | undefined {
  return children(el).find((c) => c.namespaceURI === W && c.localName === name);
}

function attr(el: Element | undefined, name: string): string | null {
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
function headingLevels(stylesXml: Uint8Array | undefined): Map<string, 1 | 2 | 3> {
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

function paragraph(p: Element, levels: Map<string, 1 | 2 | 3>): Omit<Block, 'id'> {
  const props = first(p, 'pPr');
  const level = levels.get(attr(first(props ?? p, 'pStyle'), 'val') ?? '');
  const runs: Run[] = [];
  let image = '';

  const walk = (el: Element) => {
    for (const c of children(el)) {
      if (c.namespaceURI !== W) {
        // Pictures sit inside markup from other namespaces; anything else there has no text for us.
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
      else if (c.localName === 'drawing' || c.localName === 'pict') image ||= altText(c) || 'Image';
    }
    if (text) runs.push({ text, ...(bold ? { bold: true } : {}), ...(italic ? { italic: true } : {}) });
  };

  walk(p);
  if (!runs.some((r) => r.text.trim()) && image) return { type: 'paragraph', runs: [{ text: image === 'Image' ? '[Image]' : `[Image: ${image}]` }] };
  if (!runs.some((r) => r.text.trim())) return { type: 'paragraph', runs: [] };
  return level ? { type: 'heading', level, runs } : { type: 'paragraph', runs };
}

function altText(drawing: Element): string {
  const props = drawing.getElementsByTagNameNS(WP, 'docPr')[0];
  return (props?.getAttribute('descr') || props?.getAttribute('title') || '').trim();
}

/** A table as one line: cells split by " | ", rows by " / ". */
function tableText(tbl: Element): string {
  const rows: string[] = [];
  for (const tr of children(tbl).filter((c) => c.localName === 'tr')) {
    const cells = children(tr)
      .filter((c) => c.localName === 'tc' || c.localName === 'sdt')
      .map((tc) => {
        const ts = tc.getElementsByTagNameNS(W, 't');
        let s = '';
        for (let i = 0; i < ts.length; i++) s += ts[i].textContent ?? '';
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
