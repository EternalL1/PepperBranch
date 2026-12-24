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
 *   look of the paragraph it replaces, with the new words in it.
 * - Empty paragraphs and page breaks in the main file stay where they were.
 *
 * Returns null when there's no safe way to build one: the files don't match
 * their versions' text, or a table was given new words, which it can't take.
 */

import { type Document, type Element, XMLSerializer } from '@xmldom/xmldom';
import { strToU8, zipSync } from 'fflate';
import { type Block, type Doc, type Run, blockText, sameBlock } from '../versioning/types';
import { W, attr, children, first, headingLevels, parse, readUnits, unzipDocx } from './read';

const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CT = 'http://schemas.openxmlformats.org/package/2006/content-types';
const W14 = 'http://schemas.microsoft.com/office/word/2010/wordml';
const XML = 'http://www.w3.org/XML/1998/namespace';
const IMAGE = `${R}/image`;
const DOC_RELS = 'word/_rels/document.xml.rels';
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
  byId: Map<string, { el: Element; block: Block }>;
  levels: Map<string, 1 | 2 | 3>;
}

/** Opens a version's file and pairs its pieces with the version's blocks; null if they don't line up. */
function open(source: Source): Opened | null {
  let parts: Record<string, Uint8Array>;
  let read: ReturnType<typeof readUnits>;
  try {
    parts = unzipDocx(source.bytes, true);
    read = readUnits(parts);
  } catch {
    return null;
  }
  const byId = new Map<string, { el: Element; block: Block }>();
  const pieces: Opened['pieces'] = [];
  let i = 0;
  for (const u of read.units) {
    if (!u.block) {
      pieces.push({ el: u.el, id: null });
      continue;
    }
    const block = source.content[i++];
    if (!block || blockText(block) !== u.block.runs.map((r) => r.text).join('')) return null;
    byId.set(block.id, { el: u.el, block });
    pieces.push({ el: u.el, id: block.id });
  }
  if (i !== source.content.length) return null;
  return { parts, dom: read.dom, body: read.body, pieces, byId, levels: headingLevels(parts['word/styles.xml']) };
}

export function buildDocx(main: Source, others: Source[], merged: Doc): Uint8Array | null {
  const base = open(main);
  if (!base) return null;
  const sources = others.map(open).filter((s): s is Opened => !!s);
  const out = new Writer(base);

  // Empty paragraphs, page breaks and the like stay after the paragraph they followed.
  // If that paragraph is gone, they follow the one before it.
  const keep = new Set(merged.map((b) => b.id));
  const after = new Map<string | null, Element[]>();
  let anchor: string | null = null;
  let settings: Element | null = null;
  for (const piece of base.pieces) {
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
  private rels: Document;
  private types: Document;
  private styleIds = new Set<string>();
  private numIds = new Set<string>();
  private relocated = new Map<Opened, Map<string, string | null>>();
  private n = 0;

  constructor(private base: Opened) {
    this.rels = parse(base.parts[DOC_RELS] ?? strToU8(`<Relationships xmlns="${PKG}"/>`));
    this.types = parse(base.parts['[Content_Types].xml'] ?? strToU8(`<Types xmlns="${CT}"/>`));
    const styles = base.parts['word/styles.xml'];
    if (styles) for (const s of each(parse(styles), W, 'style')) this.styleIds.add(attr(s, 'styleId') ?? '');
    const numbering = base.parts['word/numbering.xml'];
    if (numbering) for (const num of each(parse(numbering), W, 'num')) this.numIds.add(attr(num, 'numId') ?? '');
  }

  /** Null if the text is new and belongs in a table or content control, which can't take it. */
  pieceFor(block: Block, sources: Opened[]): Element | null {
    const inMain = this.base.byId.get(block.id);
    if (inMain && sameBlock(inMain.block, block)) return inMain.el;
    for (const s of sources) {
      const found = s.byId.get(block.id);
      if (found && sameBlock(found.block, block)) return this.bring(s, found.el);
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
    return this.rewrite(like ?? this.base.dom.createElementNS(W, 'w:p'), block);
  }

  /** A piece from another file, made to fit this one. */
  private bring(from: Opened, el: Element): Element {
    const copy = this.base.dom.importNode(el, true) as Element;
    const all = [copy, ...each(copy)];
    for (const e of all) {
      if (!e.parentNode && e !== copy) continue;
      if (e.namespaceURI === W) {
        // Comments, bookmarks and notes belong to the other file.
        if (['commentRangeStart', 'commentRangeEnd', 'bookmarkStart', 'bookmarkEnd', 'proofErr', 'permStart', 'permEnd'].includes(e.localName ?? '')) {
          e.parentNode?.removeChild(e);
          continue;
        }
        if (['commentReference', 'footnoteReference', 'endnoteReference'].includes(e.localName ?? '')) {
          drop(runOf(e));
          continue;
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
        const id = this.relocate(from, ref.value);
        if (id) e.setAttributeNS(R, ref.name, id);
        else drop(runOf(e) ?? e);
      }
    }
    return copy;
  }

  /** Copies one of the other file's relationships (a link, or a picture and its image) into this file. */
  private relocate(from: Opened, id: string): string | null {
    let known = this.relocated.get(from);
    if (!known) this.relocated.set(from, (known = new Map()));
    if (known.has(id)) return known.get(id)!;
    let result: string | null = null;
    const rel = from.parts[DOC_RELS] && each(parse(from.parts[DOC_RELS]), PKG, 'Relationship').find((r) => r.getAttribute('Id') === id);
    if (rel) {
      const type = rel.getAttribute('Type') ?? '';
      const target = rel.getAttribute('Target') ?? '';
      if (rel.getAttribute('TargetMode') === 'External') {
        result = this.addRel(type, target, true);
      } else if (type === IMAGE) {
        const bytes = from.parts[resolve('word', target)];
        const ext = (/\.([a-z0-9]+)$/i.exec(target)?.[1] ?? '').toLowerCase();
        if (bytes && IMAGE_TYPES[ext]) {
          let name: string;
          do name = `media/pb${++this.n}.${ext}`;
          while (this.base.parts[`word/${name}`]);
          this.base.parts[`word/${name}`] = bytes;
          this.ensureType(ext);
          result = this.addRel(type, name, false);
        }
      }
    }
    known.set(id, result);
    return result;
  }

  private addRel(type: string, target: string, external: boolean): string {
    const root = this.rels.documentElement!;
    const taken = new Set(each(this.rels, PKG, 'Relationship').map((r) => r.getAttribute('Id')));
    let id: string;
    do id = `rIdPb${++this.n}`;
    while (taken.has(id));
    const rel = this.rels.createElementNS(PKG, 'Relationship');
    rel.setAttribute('Id', id);
    rel.setAttribute('Type', type);
    rel.setAttribute('Target', target);
    if (external) rel.setAttribute('TargetMode', 'External');
    root.appendChild(rel);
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

  /** The paragraph with new words, keeping its paragraph settings and the look of its first run. */
  private rewrite(p: Element, block: Block): Element {
    const dom = this.base.dom;
    const pPr = first(p, 'pPr');
    const firstRun = p.getElementsByTagNameNS(W, 'r')[0];
    const look = firstRun && first(firstRun, 'rPr');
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
    for (const run of block.runs) p.appendChild(this.run(run, look));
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
    parts['word/document.xml'] = xmlBytes(this.base.dom);
    parts[DOC_RELS] = xmlBytes(this.rels);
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
