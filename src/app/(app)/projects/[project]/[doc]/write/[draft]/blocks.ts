/** Moving between a block's runs and the editable element that shows it. */

import { type Run, normalizeRuns } from '@/lib/versioning/types';

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The HTML for a block's runs: text, with <strong> and <em> around bold and italic. */
export function runsToHtml(runs: Run[]): string {
  return runs
    .map((r) => {
      let html = escape(r.text);
      if (r.italic) html = `<em>${html}</em>`;
      if (r.bold) html = `<strong>${html}</strong>`;
      return html;
    })
    .join('');
}

const BOLD = new Set(['B', 'STRONG']);
const ITALIC = new Set(['I', 'EM']);

/** The runs inside an element or fragment the browser has edited. Everything but text, bold and italic is dropped. */
export function nodeToRuns(node: Node): Run[] {
  const runs: Run[] = [];
  const walk = (n: Node, bold: boolean, italic: boolean) => {
    if (n.nodeType === Node.TEXT_NODE) {
      runs.push({ text: (n.textContent ?? '').replace(/\u00a0/g, ' ').replace(/\n/g, ' '), ...(bold ? { bold } : {}), ...(italic ? { italic } : {}) });
      return;
    }
    if (n.nodeType === Node.ELEMENT_NODE) {
      const el = n as HTMLElement;
      if (el.tagName === 'BR') return;
      const weight = el.style?.fontWeight;
      const b = bold || BOLD.has(el.tagName) || weight === 'bold' || Number(weight) >= 600;
      const i = italic || ITALIC.has(el.tagName) || el.style?.fontStyle === 'italic';
      el.childNodes.forEach((c) => walk(c, b, i));
      return;
    }
    if (n.nodeType === Node.DOCUMENT_FRAGMENT_NODE) n.childNodes.forEach((c) => walk(c, bold, italic));
  };
  walk(node, false, false);
  return normalizeRuns(runs);
}
