import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { cutToFirstPage, firstPagePictures, firstPageXml, isText } from './firstPage';
import { assemble, nameOf, partsOf, pick, readIndex } from './parts';

const p = (text: string, inside = '') => `<w:p>${inside}<w:r><w:t>${text}</w:t></w:r></w:p>`;
const layout = (n: number) => `<w:sectPr><w:pgSz w:w="${n}"/></w:sectPr>`;
const wrap = (body: string) => `<w:document><w:body>${body}</w:body></w:document>`;

describe('a Word file’s first page', () => {
  it('ends with the paragraph that has the first page break', () => {
    const cover = p('Cover') + p('Names', '<w:r><w:br w:type="page"/></w:r>');
    expect(firstPageXml(wrap(cover + p('Chapter 1') + layout(1)))).toBe(wrap(cover + layout(1)));
  });

  it('ends before a paragraph that starts a page', () => {
    const next = p('Chapter 1', '<w:pPr><w:pageBreakBefore/></w:pPr>');
    expect(firstPageXml(wrap(p('Cover') + next + layout(1)))).toBe(wrap(p('Cover') + layout(1)));
  });

  it('uses its own section’s layout, not the last one’s', () => {
    const cover = p('Cover', '<w:r><w:br w:type="page"/></w:r>');
    const end = `<w:p><w:pPr>${layout(1)}</w:pPr></w:p>`;
    expect(firstPageXml(wrap(cover + p('Contents') + end + p('Chapter 1') + layout(2)))).toBe(wrap(cover + layout(1)));
  });

  it('keeps a short file whole, and cuts a long one with no page breaks', () => {
    const short = wrap(`${p('Only')}<w:tbl><w:tr><w:tc>${p('a &gt; b')}</w:tc></w:tr></w:tbl>${layout(1)}`);
    expect(firstPageXml(short)).toBe(short);
    expect(firstPageXml(wrap(p('x').repeat(500) + layout(1)))!.match(/<w:p>/g)).toHaveLength(80);
  });

  it('needs only the cover’s pictures (two logos and a dot) from the practice thesis', () => {
    const file = new Uint8Array(readFileSync('public/practice/thesis-proposal-v2.docx'));
    const index = readIndex(file)!;
    const bytes = partsOf(file)!;
    const only = (keep: (name: string) => boolean) => {
      const some = pick(index, keep);
      return assemble(some, some.parts.map((part) => bytes.get(part.key)!));
    };
    const pictures = firstPagePictures(only(isText));
    expect(index.parts.map(nameOf).filter((n) => pictures.has(n))).toEqual(['word/media/image2.jpg', 'word/media/image12.png', 'word/media/image1.png']);

    const page = cutToFirstPage(only((n) => isText(n) || pictures.has(n)));
    const xml = strFromU8(unzipSync(page)['word/document.xml']);
    expect(xml).toContain('THE THESIS PANEL');
    expect(xml).not.toContain('Statement of the Problem');
    expect(page.length).toBeLessThan(file.length / 5);
  });
});
