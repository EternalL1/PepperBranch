/**
 * Moving between a block's runs and the editable element that shows it, and
 * keeping the caret in place by counting characters.
 */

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

/** How many characters into `el` the caret is (its start, if text is selected). */
export function caretOffset(el: HTMLElement): number | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!el.contains(range.startContainer)) return null;
  const before = document.createRange();
  before.selectNodeContents(el);
  before.setEnd(range.startContainer, range.startOffset);
  return before.toString().length;
}

/** Puts the caret `offset` characters into `el` (clamped to its length). */
export function placeCaret(el: HTMLElement, offset: number) {
  el.focus();
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let left = offset;
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const len = t.textContent?.length ?? 0;
    if (left <= len) {
      range.setStart(t, left);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }
    left -= len;
  }
  range.selectNodeContents(el);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
}

/** True when the caret sits on the element's first (or last) line, so Up (or Down) should leave it. */
export function onEdgeLine(el: HTMLElement, edge: 'first' | 'last'): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return false;
  const rects = sel.getRangeAt(0).getClientRects();
  const box = el.getBoundingClientRect();
  if (rects.length === 0) return true; // An empty block has a single line.
  const line = parseFloat(getComputedStyle(el).lineHeight) || 24;
  const r = rects[0];
  return edge === 'first' ? r.top - box.top < line * 0.8 : box.bottom - r.bottom < line * 0.8;
}
