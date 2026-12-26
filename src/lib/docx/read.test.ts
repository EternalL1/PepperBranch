import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { blockText } from '../versioning/types';
import { DocxError, readDocx, readDocxLike } from './read';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const WP = 'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';

const STYLES = `<w:styles ${W}>
  <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading5"><w:name w:val="heading 5"/></w:style>
  <w:style w:type="paragraph" w:styleId="ChapterTitle"><w:name w:val="Chapter Title"/><w:basedOn w:val="Heading1"/></w:style>
  <w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
</w:styles>`;

function docx(body: string, styles = STYLES) {
  return zipSync({
    '[Content_Types].xml': strToU8('<Types/>'),
    'word/document.xml': strToU8(`<w:document ${W} ${WP}><w:body>${body}<w:sectPr/></w:body></w:document>`),
    'word/styles.xml': strToU8(styles),
  });
}
const p = (inner: string, style?: string) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${inner}</w:p>`;
const r = (text: string, props = '') => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r>`;
let n = 0;
const read = (bytes: Uint8Array) => readDocx(bytes, () => `b${++n}`);

describe('readDocx', () => {
  it('reads headings from their styles and paragraphs in order', () => {
    const doc = read(docx(p(r('My paper'), 'Title') + p(r('Introduction'), 'Heading1') + p(r('Method'), 'Heading2') + p(r('Detail'), 'Heading5') + p(r('Part one'), 'ChapterTitle') + p(r('Body text.'), 'Normal')));
    expect(doc.map((b) => [b.type, b.level, blockText(b)])).toEqual([
      ['heading', 1, 'My paper'],
      ['heading', 1, 'Introduction'],
      ['heading', 2, 'Method'],
      ['heading', 3, 'Detail'],
      ['heading', 1, 'Part one'],
      ['paragraph', undefined, 'Body text.'],
    ]);
    expect(new Set(doc.map((b) => b.id)).size).toBe(6);
  });

  it('keeps bold and italic, and joins runs that share formatting', () => {
    const [b] = read(docx(p(r('We surveyed ') + r('50', '<w:b/>') + r(' students', '<w:b w:val="0"/>') + r(' in April', '<w:i/><w:i w:val="true"/>') + r('.'))));
    expect(b.runs).toEqual([{ text: 'We surveyed ' }, { text: '50', bold: true }, { text: ' students' }, { text: ' in April', italic: true }, { text: '.' }]);
  });

  it('brings in the text of links, fields and content controls, and tabs and line breaks', () => {
    const [b] = read(docx(p(`<w:hyperlink>${r('See this')}</w:hyperlink><w:fldSimple>${r(' page 3')}</w:fldSimple><w:sdt><w:sdtContent>${r(' now')}</w:sdtContent></w:sdt><w:r><w:tab/><w:t>tab</w:t><w:br/><w:t>line</w:t></w:r>`)));
    expect(blockText(b)).toBe('See this page 3 now\ttab line');
  });

  it('leaves out empty paragraphs, page breaks and hidden text', () => {
    const doc = read(docx(p('') + p('<w:r><w:br w:type="page"/></w:r>') + p(r('Shown') + r(' hidden', '<w:vanish/>'))));
    expect(doc.map(blockText)).toEqual(['Shown']);
  });

  it('turns tables and pictures into one block each', () => {
    const cell = (t: string) => `<w:tc>${p(r(t))}</w:tc>`;
    const picture = `<w:r><w:drawing><wp:inline><wp:docPr id="1" name="Picture 1" descr="Survey chart"/></wp:inline></w:drawing></w:r>`;
    const doc = read(docx(`<w:tbl><w:tr>${cell('Year')}${cell('Students')}</w:tr><w:tr>${cell('2026')}${cell('50')}</w:tr></w:tbl>` + p(picture) + p('<w:r><w:drawing/></w:r>')));
    expect(doc.map(blockText)).toEqual(['[Table] Year | Students / 2026 | 50', '[Image: Survey chart]', '[Image]']);
  });

  it('reads paragraphs inside content controls around them', () => {
    expect(read(docx(`<w:sdt><w:sdtContent>${p(r('Inside'))}</w:sdtContent></w:sdt>`)).map(blockText)).toEqual(['Inside']);
  });

  it('reads files without a styles part', () => {
    const bytes = zipSync({ 'word/document.xml': strToU8(`<w:document ${W}><w:body>${p(r('Only text'))}</w:body></w:document>`) });
    expect(read(bytes).map(blockText)).toEqual(['Only text']);
  });

  it('refuses files with tracked changes', () => {
    expect(() => read(docx(p(`<w:ins w:id="1">${r('new')}</w:ins>`)))).toThrow(new DocxError('tracked'));
    expect(() => read(docx(p(`<w:del w:id="1"><w:r><w:delText>old</w:delText></w:r></w:del>`)))).toThrow(new DocxError('tracked'));
  });

  it('refuses anything that isn’t a Word file', () => {
    expect(() => read(strToU8('just text'))).toThrow(new DocxError('not-docx'));
    expect(() => read(zipSync({ 'notes.txt': strToU8('hi') }))).toThrow(new DocxError('not-docx'));
    expect(() => read(zipSync({ 'word/document.xml': strToU8('<w:document') }))).toThrow(new DocxError('not-docx'));
  });

  it('refuses documents that are too long', () => {
    expect(() => read(docx(p(r('x')).repeat(5001)))).toThrow(new DocxError('too-long'));
  });
});

describe('content controls around several paragraphs', () => {
  it('become one block, and a table of contents says so', () => {
    const many = `<w:sdt><w:sdtContent>${p(r('Ana Cruz'))}${p(r('Ben Tester'))}</w:sdtContent></w:sdt>`;
    const toc = `<w:sdt><w:sdtPr><w:docPartObj><w:docPartGallery w:val="Table of Contents"/></w:docPartObj></w:sdtPr><w:sdtContent>${p(r('Introduction 1'))}${p(r('Method 2'))}</w:sdtContent></w:sdt>`;
    expect(read(docx(many + toc)).map(blockText)).toEqual(['Ana Cruz / Ben Tester', '[Table of contents]']);
  });
});

describe('equations', () => {
  const NS = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
  const t = (s: string) => `<m:r><m:t>${s}</m:t></m:r>`;
  const math = (inner: string) => `<m:oMath ${NS}>${inner}</m:oMath>`;
  const squared = (e: string) => `<m:sSup><m:sSupPr/><m:e>${t(e)}</m:e><m:sup>${t('2')}</m:sup></m:sSup>`;
  const texts = (bytes: Uint8Array) => read(bytes).map(blockText);

  it('come in as a line of text, on their own or in a sentence or table', () => {
    const line = `<m:oMathPara ${NS}>${math(t('E=m') + squared('c'))}</m:oMathPara>`;
    const table = `<w:tbl><w:tr><w:tc>${p(r('Area '))}</w:tc><w:tc>${p(math(squared('r')))}</w:tc></w:tr></w:tbl>`;
    expect(texts(docx(p(line) + p(r('where ') + math(t('m')) + r(' is the mass.')) + table + p('')))).toEqual(['[Equation] E=mc^2', 'where m is the mass.', '[Table] Area | r^2']);
  });

  it('tell different equations apart', () => {
    const all = [
      squared('x'),
      `<m:sSub><m:e>${t('x')}</m:e><m:sub>${t('2')}</m:sub></m:sSub>`,
      `<m:f><m:num>${t('a+b')}</m:num><m:den>${t('c')}</m:den></m:f>`,
      `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${t('x')}</m:e></m:rad>`,
      `<m:nary><m:naryPr><m:chr m:val="∑"/></m:naryPr><m:sub>${t('i=1')}</m:sub><m:sup>${t('n')}</m:sup><m:e>${t('i')}</m:e></m:nary>`,
      `<m:d><m:dPr><m:begChr m:val="["/><m:endChr m:val="]"/></m:dPr><m:e>${t('x')}</m:e></m:d>`,
    ];
    expect(texts(docx(all.map((e) => p(math(e))).join('')))).toEqual(['x^2', 'x_2', '(a+b)/(c)', '√(x)', '∑_(i=1)^n i', '[x]'].map((e) => `[Equation] ${e}`));
  });

  it('already in a paper saved before they were read don’t look added, but new ones do', async () => {
    const file = docx(p(r('Intro.')) + p(math(squared('x'))));
    const upload = docx(p(r('Intro.')) + p(math(squared('x'))) + p(math(squared('y'))) + p(r('More.')));
    const like = async (content: string[], earlier: Uint8Array) => (await readDocxLike(upload, content.map((text, i) => ({ id: `${i}`, type: 'paragraph', runs: [{ text }] })), async () => earlier)).map(blockText);
    expect(await like(['Intro.'], file)).toEqual(['Intro.', '[Equation] y^2', 'More.']);
    expect(await like(['Intro.', '[Equation] x^2'], file)).toEqual(['Intro.', '[Equation] x^2', '[Equation] y^2', 'More.']);
    // The first equations in a paper that had none.
    expect(await like(['Intro.'], docx(p(r('Intro.'))))).toEqual(['Intro.', '[Equation] x^2', '[Equation] y^2', 'More.']);
  });
});
