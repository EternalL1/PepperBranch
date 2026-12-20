import { describe, expect, it } from 'vitest';
import { importText } from './importText';
import { counter } from './test-helpers';

describe('importText', () => {
  it('splits plain text into paragraphs at blank lines, joining wrapped lines', () => {
    const doc = importText('We surveyed\n50 students.\n\n\nIn April.\n', 'txt', counter());
    expect(doc).toEqual([
      { id: 'new-1', type: 'paragraph', runs: [{ text: 'We surveyed 50 students.' }] },
      { id: 'new-2', type: 'paragraph', runs: [{ text: 'In April.' }] },
    ]);
  });

  it('keeps Markdown symbols as text in a plain-text file', () => {
    expect(importText('# Not a heading **really**', 'txt', counter())[0]).toEqual({ id: 'new-1', type: 'paragraph', runs: [{ text: '# Not a heading **really**' }] });
  });

  it('reads Markdown headings, capping the level at 3', () => {
    const doc = importText('# Title\nBody text\n## Method ##\n#### Deep', 'md', counter());
    expect(doc.map((b) => [b.type, b.level, b.runs.map((r) => r.text).join('')])).toEqual([
      ['heading', 1, 'Title'],
      ['paragraph', undefined, 'Body text'],
      ['heading', 2, 'Method'],
      ['heading', 3, 'Deep'],
    ]);
  });

  it('brings bold and italic across, and leaves unmatched markers alone', () => {
    expect(importText('A **bold** and *italic* and _also_ word, 2 * 3', 'md', counter())[0].runs).toEqual([
      { text: 'A ' },
      { text: 'bold', bold: true },
      { text: ' and ' },
      { text: 'italic', italic: true },
      { text: ' and ' },
      { text: 'also', italic: true },
      { text: ' word, 2 * 3' },
    ]);
  });

  it('gives an empty file an empty document', () => {
    expect(importText('\uFEFF\r\n\r\n', 'md', counter())).toEqual([]);
  });
});
