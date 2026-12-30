import { expect, test } from 'vitest';
import type { Doc } from '@/lib/versioning/types';
import { blockText } from '@/lib/versioning/types';
import { caret, hasMark, linesOf, replace, setStyle, toggleMark } from './edits';

const doc: Doc = [
  { id: 'a', type: 'heading', level: 1, runs: [{ text: 'Results' }] },
  { id: 'b', type: 'paragraph', runs: [{ text: 'The tank ' }, { text: 'filled', bold: true }, { text: ' twice.' }] },
  { id: 'c', type: 'paragraph', runs: [{ text: 'It rained.' }] },
];
const texts = (d: Doc) => d.map(blockText);

test('Enter splits a paragraph, which keeps its id', () => {
  const next = replace(doc, caret(1, 9), [[], []]);
  expect(texts(next.doc)).toEqual(['Results', 'The tank ', 'filled twice.', 'It rained.']);
  expect(next.doc[1].id).toBe('b');
  expect(next.doc[2].runs[0]).toEqual({ text: 'filled', bold: true });
  expect(next.caret).toEqual(caret(2, 0));
});

test('deleting across blocks joins what’s left, and leaves the others and the old document alone', () => {
  const before = structuredClone(doc);
  const next = replace(doc, { from: { i: 0, at: 3 }, to: { i: 1, at: 9 } }, [[]]);
  expect(texts(next.doc)).toEqual(['Resfilled twice.', 'It rained.']);
  expect(next.doc[0]).toMatchObject({ id: 'a', type: 'heading' });
  expect(next.doc[1]).toBe(doc[2]);
  expect(next.caret).toEqual(caret(0, 3));
  expect(doc).toEqual(before);
});

test('pasted lines become paragraphs, and the last block selected keeps its id', () => {
  const at = { i: 1, at: 12 };
  const next = replace(doc, { from: at, to: { i: 2, at: 3 } }, linesOf('X\r\n\r\nmiddle\nend ', doc, at));
  expect(texts(next.doc)).toEqual(['Results', 'The tank filX', 'middle', 'end rained.']);
  expect(next.doc[1].runs[1]).toEqual({ text: 'filX', bold: true });
  expect(next.doc[3].id).toBe('c');
  expect(next.caret).toEqual(caret(3, 4));
});

test('bold goes on for everything selected, then off', () => {
  const span = { from: { i: 1, at: 4 }, to: { i: 2, at: 2 } };
  expect(hasMark(doc, span, 'bold')).toBe(false);
  const on = toggleMark(doc, span, 'bold');
  expect(hasMark(on, span, 'bold')).toBe(true);
  expect(on[1].runs).toEqual([{ text: 'The ' }, { text: 'tank filled twice.', bold: true }]);
  expect(hasMark(toggleMark(on, span, 'bold'), { from: { i: 1, at: 9 }, to: { i: 1, at: 15 } }, 'bold')).toBe(false);
});

test('a style goes on every selected block', () => {
  const next = setStyle(doc, { from: { i: 0, at: 0 }, to: { i: 1, at: 0 } }, 'paragraph');
  expect(next[0]).toEqual({ id: 'a', type: 'paragraph', runs: doc[0].runs });
  expect(next[1]).toBe(doc[1]);
  expect(setStyle(doc, caret(2, 0), 'h2')[2]).toMatchObject({ type: 'heading', level: 2 });
});
