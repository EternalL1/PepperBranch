import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { pageNumbers, roman } from './pageNumbers';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const t = (s: string) => `<w:r><w:t xml:space="preserve">${s}</w:t></w:r>`;
const mark = (type: string) => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`;
const field = (code: string, shown: string) => `${mark('begin')}<w:r><w:instrText> ${code} </w:instrText></w:r>${mark('separate')}${t(shown)}${mark('end')}`;
const file = (footer: string, ...sections: string[]) =>
  zipSync({
    'word/document.xml': strToU8(`<w:document ${NS}><w:body>${sections.map((s) => `<w:sectPr>${s}</w:sectPr>`).join('')}</w:body></w:document>`),
    'word/footer1.xml': strToU8(`<w:ftr ${NS}><w:p>${footer}</w:p></w:ftr>`),
  });

describe('pageNumbers', () => {
  it('finds the page’s number, not the number of pages', () => {
    const found = pageNumbers(file(t('Page ') + field('PAGE', '12') + t(' of ') + field('NUMPAGES', '30'), ''))!;
    expect(found.lines).toEqual([{ text: 'Page 12 of 30', from: 5, to: 7 }]);
    expect([0, 1].map(found.label)).toEqual(['1', '2']);
  });
  it('reads a simple field', () => {
    expect(pageNumbers(file(`<w:fldSimple w:instr=" PAGE ">${t('3')}</w:fldSimple>`, ''))!.lines).toEqual([{ text: '3', from: 0, to: 1 }]);
  });
  it('counts from where the file does, in its numerals', () => {
    expect(pageNumbers(file(field('PAGE', 'i'), '<w:pgNumType w:fmt="lowerRoman" w:start="3"/>'))!.label(1)).toBe('iv');
  });
  it('leaves files without numbers, or that count afresh partway', () => {
    expect(pageNumbers(file(t('Draft'), ''))).toBeNull();
    expect(pageNumbers(file(field('PAGE', '1'), '', '<w:pgNumType w:start="1"/>'))).toBeNull();
  });
  it('writes Roman numerals', () => {
    expect([1, 4, 9, 14, 40, 99].map(roman)).toEqual(['i', 'iv', 'ix', 'xiv', 'xl', 'xcix']);
  });
});
