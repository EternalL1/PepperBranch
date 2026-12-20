/**
 * Turns an uploaded Markdown or plain-text file into a document.
 *
 * Paragraphs are separated by blank lines; the lines inside one are joined
 * with a space. In Markdown, `#`, `##` and `###` start headings, and
 * `**bold**`, `*italic*` and `_italic_` come across. Anything else (lists,
 * links, images) is kept as plain text.
 */

import { newId } from './ids';
import { type Block, type Doc, type Run, normalizeRuns } from './types';

export function importText(text: string, kind: 'md' | 'txt', makeId: () => string = newId): Doc {
  const doc: Doc = [];
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  let para: string[] = [];

  const flush = () => {
    const joined = para.map((l) => l.trim()).join(' ').trim();
    para = [];
    if (joined) doc.push({ id: makeId(), type: 'paragraph', runs: kind === 'md' ? inline(joined) : [{ text: joined }] });
  };

  for (const line of lines) {
    const heading = kind === 'md' ? /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line) : null;
    if (heading) {
      flush();
      const level = Math.min(heading[1].length, 3) as 1 | 2 | 3;
      if (heading[2]) doc.push({ id: makeId(), type: 'heading', level, runs: inline(heading[2]) } satisfies Block);
    } else if (!line.trim()) {
      flush();
    } else {
      para.push(line);
    }
  }
  flush();
  return doc;
}

/** Bold and italic markers in one line of Markdown. Unmatched markers stay as text. */
function inline(text: string): Run[] {
  const runs: Run[] = [];
  const re = /(\*\*|__)(?=\S)(.+?)(?<=\S)\1|(\*|_)(?=\S)(.+?)(?<=\S)\3/g;
  let at = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > at) runs.push({ text: text.slice(at, m.index) });
    runs.push(m[2] !== undefined ? { text: m[2], bold: true } : { text: m[4], italic: true });
    at = m.index + m[0].length;
  }
  if (at < text.length) runs.push({ text: text.slice(at) });
  return normalizeRuns(runs);
}
