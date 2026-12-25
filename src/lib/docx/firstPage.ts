import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

/**
 * Cuts a Word file down to its first page, for a document's card: a thesis is
 * megabytes, its cover a few paragraphs and two logos.
 */

/** A page holds fewer paragraphs than this, so a file with no page breaks is still cut. */
const MOST_BLOCKS = 80;

const DOCUMENT = 'word/document.xml';
const HEAVY = /^(word\/(media|fonts|embeddings)|customXml|docProps)\//;
const HEADER_LINKS = /^word\/_rels\/(header|footer)\d*\.xml\.rels$/;

/** The parts to download first: all but the pictures, fonts and attachments. */
export const isText = (name: string) => !HEAVY.test(name);

/** Where the text's first page ends: after the paragraph with its first page break, or before one that starts a page. */
function endOfFirstPage(xml: string): { from: number; to: number } | null {
  const body = /<w:body[^>]*>/.exec(xml);
  if (!body) return null;
  const from = body.index + body[0].length;
  // Every tag, with its quoted values, so a ">" inside one doesn't end it.
  const tag = /<(\/?)([\w:.-]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  tag.lastIndex = from;
  let depth = 0;
  let blocks = 0;
  let start = from;
  for (let m = tag.exec(xml); m; m = tag.exec(xml)) {
    const [, closing, name, , empty] = m;
    if (depth === 0) {
      if (closing || name === 'w:sectPr') return { from, to: m.index };
      start = m.index;
    }
    if (closing) depth--;
    else if (!empty) depth++;
    if (depth > 0) continue;
    const block = xml.slice(start, tag.lastIndex);
    if (blocks > 0 && /<w:pageBreakBefore(?! w:val="(0|false)")/.test(block)) return { from, to: start };
    if (++blocks === MOST_BLOCKS || /<w:lastRenderedPageBreak|<w:br [^>]*w:type="page"/.test(block)) return { from, to: tag.lastIndex };
  }
  return null;
}

/** The first page's text, laid out as its own section is (page size, margins, headers). Null if it can't be read. */
export function firstPageXml(xml: string): string | null {
  const page = endOfFirstPage(xml);
  if (!page) return null;
  // A section's layout comes after its text, so the page's is the next one.
  const at = xml.indexOf('<w:sectPr', page.to);
  const end = '</w:sectPr>';
  const layout = at < 0 ? '' : xml.slice(at, xml.indexOf(end, at) + end.length);
  return `${xml.slice(0, page.to)}${layout}</w:body></w:document>`;
}

/** The pictures on the first page, from the file's text parts (`isText`): those in its text, and in the headers and footers. */
export function firstPagePictures(text: Uint8Array): Set<string> {
  const parts = unzipSync(text);
  const xml = firstPageXml(strFromU8(parts[DOCUMENT])) ?? '';
  const names = new Set<string>();
  const add = (rels: Uint8Array | undefined, used: (id: string) => boolean) => {
    for (const [link] of rels ? strFromU8(rels).matchAll(/<Relationship [^>]*>/g) : []) {
      const read = (name: string) => new RegExp(` ${name}="([^"]*)"`).exec(link)?.[1] ?? '';
      const target = read('Target');
      if (/\/image$/.test(read('Type')) && used(read('Id'))) names.add(target.startsWith('/') ? target.slice(1) : `word/${target}`);
    }
  };
  add(parts['word/_rels/document.xml.rels'], (id) => xml.includes(`"${id}"`));
  for (const name in parts) if (HEADER_LINKS.test(name)) add(parts[name], () => true);
  return names;
}

/** The file with only its first page's text. Its other parts stay as they are. */
export function cutToFirstPage(file: Uint8Array): Uint8Array {
  const parts = unzipSync(file);
  const xml = firstPageXml(strFromU8(parts[DOCUMENT]));
  if (!xml) throw new Error('The first page couldn’t be found.');
  return zipSync({ ...parts, [DOCUMENT]: strToU8(xml) }, { level: 1 });
}
