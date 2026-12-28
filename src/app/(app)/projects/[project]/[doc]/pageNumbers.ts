import { unzipSync } from 'fflate';
import { W, parse } from '@/lib/docx/read';

type El = ReturnType<typeof parse>['documentElement'] & object;
/** A header's or footer's paragraph with the page's number in it: its text as saved, and where the number is. */
export type NumberLine = { text: string; from: number; to: number };

const FORMATS: Record<string, (n: number) => string> = {
  decimal: String,
  lowerRoman: (n) => roman(n),
  upperRoman: (n) => roman(n).toUpperCase(),
};

export function roman(n: number): string {
  const signs: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  let out = '';
  for (const [value, sign] of signs) for (; n >= value; n -= value) out += sign;
  return out;
}

/** Where the file puts page numbers, and how it counts; null if it has none, or counts afresh partway, which the drawn pages don't tell. */
export function pageNumbers(bytes: Uint8Array): { lines: NumberLine[]; label: (page: number) => string } | null {
  const parts = unzipSync(bytes, { filter: (f) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(f.name) });
  const lines = Object.entries(parts).flatMap(([name, xml]) => (name === 'word/document.xml' ? [] : Array.from(parse(xml).getElementsByTagNameNS(W, 'p')).flatMap((p) => numberLine(p) ?? [])));
  if (!lines.length || !parts['word/document.xml']) return null;
  const sections = Array.from(parse(parts['word/document.xml']).getElementsByTagNameNS(W, 'sectPr'));
  const counts = sections.map((s) => s.getElementsByTagNameNS(W, 'pgNumType')[0]);
  const how = (c?: El) => [c?.getAttributeNS(W, 'start') || '', c?.getAttributeNS(W, 'fmt') || 'decimal'];
  const [start, fmt] = how(counts[0]);
  if (counts.slice(1).some((c) => how(c)[0] || how(c)[1] !== fmt) || !FORMATS[fmt]) return null;
  const first = start ? Number(start) : 1;
  return { lines, label: (page) => FORMATS[fmt](first + page) };
}

function numberLine(p: El): NumberLine | null {
  let text = '';
  let from = -1;
  let to = -1;
  let code: string | null = null;
  for (const el of Array.from(p.getElementsByTagName('*'))) {
    if (el.namespaceURI !== W) continue;
    if (el.localName === 'fldChar') {
      const type = el.getAttributeNS(W, 'fldCharType');
      if (type === 'begin') code = '';
      else if (type === 'separate' && isPage(code)) from = text.length;
      else if (type === 'end') {
        if (from >= 0 && to < 0) to = text.length;
        code = null;
      }
    } else if (el.localName === 'instrText' && code !== null) code += el.textContent ?? '';
    else if (el.localName === 'fldSimple' && isPage(el.getAttributeNS(W, 'instr'))) {
      from = text.length;
      to = from + (el.textContent ?? '').length;
    } else if (el.localName === 't') text += el.textContent ?? '';
  }
  return from >= 0 && to > from ? { text, from, to } : null;
}

const isPage = (code: string | null) => /^\s*PAGE\b/i.test(code ?? '');

/** The file has the number each header and footer had when it was saved, so every page would show the same one: count them. */
export function numberPages(root: HTMLElement, bytes: Uint8Array) {
  const found = pageNumbers(bytes);
  if (!found) return;
  for (const [i, page] of [...root.querySelectorAll('section')].entries()) {
    for (const p of page.querySelectorAll(':scope > header p, :scope > footer p')) {
      const line = found.lines.find((l) => l.text.trim() === p.textContent?.trim());
      if (!line) continue;
      // Drawn text may start with a tab or space of its own.
      let at = p.textContent!.indexOf(line.text.trim()) - (line.text.length - line.text.trimStart().length);
      let left = found.label(i);
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const n = walker.currentNode as Text;
        const a = Math.max(0, line.from - at);
        const b = Math.min(n.length, line.to - at);
        at += n.length;
        if (a >= b) continue;
        n.replaceData(a, b - a, left);
        left = '';
      }
    }
  }
}
