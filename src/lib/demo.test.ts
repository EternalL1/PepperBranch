import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRACTICE_VERSIONS, practiceText } from './demo';
import { readDocx } from './docx/read';

describe('the practice thesis', () => {
  // Marks on the pages are placed by paragraph number, so the text and the file must line up.
  it.each(PRACTICE_VERSIONS)('has the same text as its Word file: %s', (version) => {
    let n = 0;
    const file = readDocx(new Uint8Array(readFileSync(`public/practice/thesis-proposal-${version}.docx`)), () => `p${n++}`);
    expect(practiceText(version)).toEqual(file);
  });
});
