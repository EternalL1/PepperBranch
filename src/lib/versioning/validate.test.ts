import { describe, expect, it } from 'vitest';
import { MAX_BLOCKS, parseDoc } from './validate';

describe('parseDoc', () => {
  it('accepts a document and returns a clean copy', () => {
    const doc = [
      { id: 'a', type: 'heading', level: 2, runs: [{ text: 'Method' }] },
      { id: 'b', type: 'paragraph', runs: [{ text: 'We ' }, { text: 'surveyed', bold: true, italic: false }, { text: '' }], extra: 'dropped' },
    ];
    expect(parseDoc(doc)).toEqual([
      { id: 'a', type: 'heading', level: 2, runs: [{ text: 'Method' }] },
      { id: 'b', type: 'paragraph', runs: [{ text: 'We ' }, { text: 'surveyed', bold: true }] },
    ]);
  });

  it('accepts an empty document', () => {
    expect(parseDoc([])).toEqual([]);
  });

  it.each([
    ['not a list', { blocks: [] }],
    ['a block that is not an object', ['text']],
    ['a missing id', [{ type: 'paragraph', runs: [] }]],
    ['a repeated id', [{ id: 'a', type: 'paragraph', runs: [] }, { id: 'a', type: 'paragraph', runs: [] }]],
    ['an unknown type', [{ id: 'a', type: 'image', runs: [] }]],
    ['a heading without a level', [{ id: 'a', type: 'heading', runs: [] }]],
    ['a heading level of 4', [{ id: 'a', type: 'heading', level: 4, runs: [] }]],
    ['text that is not a string', [{ id: 'a', type: 'paragraph', runs: [{ text: 5 }] }]],
    ['bold that is not true or false', [{ id: 'a', type: 'paragraph', runs: [{ text: 'x', bold: 'yes' }] }]],
  ])('refuses %s', (_, input) => {
    expect(parseDoc(input)).toBeNull();
  });

  it('refuses a document with too many blocks', () => {
    expect(parseDoc(Array.from({ length: MAX_BLOCKS + 1 }, (_, i) => ({ id: `b${i}`, type: 'paragraph', runs: [] })))).toBeNull();
  });
});
