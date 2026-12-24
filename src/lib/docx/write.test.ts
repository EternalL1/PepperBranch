import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { matchIds } from '../versioning/match';
import { diffDocs } from '../versioning/diff';
import { merge, resolve } from '../versioning/merge';
import { type Doc, blockText } from '../versioning/types';
import { readDocx } from './read';
import { type Source, buildDocx } from './write';

const NS = [
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"',
  'xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"',
].join(' ');
const STYLES = `<w:styles ${NS}>
  <w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>
  <w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/></w:style>
</w:styles>`;
const p = (inner: string, style?: string, extra = '') => `<w:p w14:paraId="00AA">${style || extra ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}</w:pPr>` : ''}${inner}</w:p>`;
const r = (text: string, props = '') => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r>`;

function file(body: string, opts: { rels?: string; media?: Record<string, string>; styles?: string; numbering?: string } = {}) {
  const parts: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        (opts.media ? '<Default Extension="png" ContentType="image/png"/>' : '') +
        '</Types>',
    ),
    'word/document.xml': strToU8(`<?xml version="1.0" encoding="UTF-8"?><w:document ${NS}><w:body>${body}<w:sectPr><w:pgMar w:top="1440"/></w:sectPr></w:body></w:document>`),
    'word/styles.xml': strToU8(opts.styles ?? STYLES),
    'word/_rels/document.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${opts.rels ?? ''}</Relationships>`,
    ),
  };
  if (opts.numbering) parts['word/numbering.xml'] = strToU8(opts.numbering);
  for (const [name, data] of Object.entries(opts.media ?? {})) parts[`word/${name}`] = strToU8(data);
  return zipSync(parts);
}

let n = 0;
const ids = () => `id${++n}`;
/** A version as the app would save it: the file, and its text with matched ids. */
function version(bytes: Uint8Array, from?: Doc): Source {
  const read = readDocx(bytes, ids);
  return { bytes, content: from ? matchIds(from, read, ids) : read };
}
const texts = (bytes: Uint8Array) => readDocx(bytes).map(blockText);
const documentXml = (bytes: Uint8Array) => strFromU8(unzipSync(bytes)['word/document.xml']);

const V1 =
  p(r('Introduction'), 'Heading1') +
  p(r('Many students write papers in groups.')) +
  p('') +
  p(r('We surveyed 50 students in April.'), 'Quote') +
  p('<w:r><w:br w:type="page"/></w:r>') +
  p(r('Most found shared documents confusing.'));

/** v1, Ben's draft from it, and main after Ana's change: the three sides of a merge. */
function sides(benBody: string, anaBody: string) {
  const base = version(file(V1));
  const ours = version(file(benBody), base.content);
  const theirs = version(file(anaBody), base.content);
  const result = merge(base.content, ours.content, theirs.content);
  return { base, ours, theirs, result };
}

describe('buildDocx', () => {
  it('combines changes to different paragraphs, each with its own formatting, keeping the main file’s layout', () => {
    const ben = V1.replace(r('We surveyed 50 students in April.'), r('We surveyed ') + r('120', '<w:b/>') + r(' students in April.'));
    const ana = V1.replace('Most found shared documents confusing.', 'Most found shared documents hard to use.');
    const { base, ours, theirs, result } = sides(ben, ana);
    expect(result.conflicts).toEqual([]);
    const merged = resolve(result, new Map()).doc!;
    const out = buildDocx(theirs, [ours, base], merged)!;

    expect(texts(out)).toEqual(['Introduction', 'Many students write papers in groups.', 'We surveyed 120 students in April.', 'Most found shared documents hard to use.']);
    expect(readDocx(out)[2].runs).toEqual([{ text: 'We surveyed ' }, { text: '120', bold: true }, { text: ' students in April.' }]);
    const xml = documentXml(out);
    // Ben's paragraph keeps its Quote style; the empty paragraph, page break and page settings stay.
    expect(xml).toContain('<w:pStyle w:val="Quote"/>');
    expect(xml.match(/<w:p w14:paraId="00AA"\/>/g)?.length ?? xml.match(/<w:p [^>]*\/>/g)?.length).toBe(1);
    expect(xml).toContain('w:type="page"');
    expect(xml).toMatch(/<w:sectPr>.*<\/w:sectPr><\/w:body>/);
    // A paragraph from the other file loses its Word ids, so none are repeated.
    expect(xml.match(/w14:paraId/g)?.length).toBeLessThan(6);
  });

  it('refuses new text for a table, instead of keeping the old table quietly', () => {
    const table = (cell: string) => p(r('Intro')) + `<w:tbl><w:tr><w:tc>${p(r('Group'))}</w:tc><w:tc>${p(r(cell))}</w:tc></w:tr></w:tbl>`;
    const base = version(file(table('one')));
    const ours = version(file(table('two')), base.content);
    const main = version(file(table('three')), base.content);
    const result = merge(base.content, ours.content, main.content);
    const id = result.conflicts[0].id;
    const settled = (choice: Parameters<typeof resolve>[1] extends Map<string, infer C> ? C : never) => buildDocx(main, [ours, base], resolve(result, new Map([[id, choice]])).doc!);
    expect(settled({ combined: 'Group | both' })).toBeNull();
    expect(texts(settled({ take: 'ours' })!)).toEqual(['Intro', '[Table] Group | two']);
  });

  it('writes combined text into the paragraph it replaces, keeping its look', () => {
    const ben = V1.replace('50 students in April', '120 students in April');
    const ana = V1.replace(r('We surveyed 50 students in April.'), r('We surveyed 50 students in May.', '<w:rFonts w:ascii="Georgia"/><w:sz w:val="28"/>'));
    const { ours, theirs, result } = sides(ben, ana);
    const [conflict] = result.conflicts;
    const merged = resolve(result, new Map([[conflict.id, { combined: 'We surveyed 120 students in May.' }]])).doc!;
    const out = buildDocx(theirs, [ours], merged)!;
    expect(texts(out)[2]).toBe('We surveyed 120 students in May.');
    const xml = documentXml(out);
    expect(xml).toMatch(/<w:pStyle w:val="Quote"\/>.*<w:rFonts w:ascii="Georgia"\/><w:sz w:val="28"\/><\/w:rPr><w:t xml:space="preserve">We surveyed 120 students in May\./);
  });

  it('leaves out deleted paragraphs and adds new ones in place', () => {
    const ben = V1.replace(p(r('Many students write papers in groups.')), p(r('Many students write papers in groups.')) + p(r('Some used email to send drafts.')));
    const ana = V1.replace(p(r('Most found shared documents confusing.')), '');
    const { ours, theirs, result } = sides(ben, ana);
    const out = buildDocx(theirs, [ours], resolve(result, new Map()).doc!)!;
    expect(texts(out)).toEqual(['Introduction', 'Many students write papers in groups.', 'Some used email to send drafts.', 'We surveyed 50 students in April.']);
    expect(documentXml(out)).toContain('w:type="page"');
  });

  it('brings a new picture and link along from the draft’s file', () => {
    const picture = `<w:r><w:drawing><wp:inline><wp:docPr id="1" name="Chart" descr="Survey chart"/><a:graphic><a:graphicData><a:blip r:embed="rId7"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
    const link = `<w:hyperlink r:id="rId8">${r('the survey site')}</w:hyperlink>`;
    const ben = V1.replace(p(r('Most found shared documents confusing.')), p(r('Most found shared documents confusing.')) + p(picture) + p(r('See ') + link));
    const benFile = file(ben, {
      rels: '<Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/><Relationship Id="rId8" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.edu/survey" TargetMode="External"/>',
      media: { 'media/image1.png': 'PNGDATA' },
    });
    const base = version(file(V1));
    const ours = version(benFile, base.content);
    const theirs = version(file(V1.replace('Many students', 'Lots of students')), base.content);
    const out = buildDocx(theirs, [ours], resolve(merge(base.content, ours.content, theirs.content), new Map()).doc!)!;

    expect(texts(out)).toEqual(['Introduction', 'Lots of students write papers in groups.', 'We surveyed 50 students in April.', 'Most found shared documents confusing.', '[Image: Survey chart]', 'See the survey site']);
    const parts = unzipSync(out);
    const rels = strFromU8(parts['word/_rels/document.xml.rels']);
    const xml = strFromU8(parts['word/document.xml']);
    const imageRel = /Id="(rIdPb\d+)" Type="[^"]+\/image" Target="(media\/pb\d+\.png)"/.exec(rels)!;
    expect(imageRel).toBeTruthy();
    expect(strFromU8(parts[`word/${imageRel[2]}`])).toBe('PNGDATA');
    expect(xml).toContain(`r:embed="${imageRel[1]}"`);
    const linkRel = /Id="(rIdPb\d+)" Type="[^"]+\/hyperlink" Target="https:\/\/example.edu\/survey" TargetMode="External"/.exec(rels)!;
    expect(xml).toContain(`r:id="${linkRel[1]}"`);
    expect(strFromU8(parts['[Content_Types].xml'])).toContain('Extension="png"');
  });

  it('drops list numbering and styles the main file doesn’t have, and comments and bookmarks', () => {
    const ben = V1.replace(
      p(r('Many students write papers in groups.')),
      p(`<w:bookmarkStart w:id="0" w:name="intro"/><w:commentRangeStart w:id="1"/>${r('Many students write papers in groups, often online.')}<w:commentRangeEnd w:id="1"/><w:r><w:commentReference w:id="1"/></w:r><w:bookmarkEnd w:id="0"/>`, 'FancyBody', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="9"/></w:numPr>'),
    );
    const { ours, theirs, result } = sides(ben, V1);
    const out = buildDocx(theirs, [ours], resolve(result, new Map()).doc!)!;
    const xml = documentXml(out);
    expect(texts(out)[1]).toBe('Many students write papers in groups, often online.');
    for (const gone of ['FancyBody', 'numPr', 'bookmarkStart', 'commentRangeStart', 'commentReference']) expect(xml).not.toContain(gone);
  });

  it('turns a paragraph into a heading when the merged text says so', () => {
    const base = version(file(V1));
    const merged = base.content.map((b, i) => (i === 1 ? { ...b, type: 'heading' as const, level: 1 as const } : b));
    const out = buildDocx(base, [], merged)!;
    expect(readDocx(out)[1]).toMatchObject({ type: 'heading', level: 1 });
  });

  it('gives up when a file doesn’t match its version’s text', () => {
    const base = version(file(V1));
    expect(buildDocx({ bytes: base.bytes, content: base.content.slice(1) }, [], base.content)).toBeNull();
    expect(buildDocx({ bytes: strToU8('nope'), content: [] }, [], base.content)).toBeNull();
  });
});

describe('a swapped picture', () => {
  const picture = (rId: string) => `<w:r><w:drawing><wp:inline><wp:docPr id="1" name="Chart" descr="Survey chart"/><a:graphic><a:graphicData><a:blip r:embed="${rId}"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  const rel = (rId: string, name: string) => `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${name}"/>`;
  const withChart = (data: string, rId = 'rId7', name = 'image1.png') => file(V1 + p(picture(rId)), { rels: rel(rId, name), media: { [`media/${name}`]: data } });

  it('gets the same fingerprint for the same picture, whatever its name, and a new one for a new picture', () => {
    const [a, b, c] = [withChart('OLD'), withChart('OLD', 'rId9', 'chart.png'), withChart('NEW')].map((f) => readDocx(f).at(-1)!);
    expect(blockText(a)).toBe('[Image: Survey chart]');
    expect(a.image).toMatch(/^[0-9a-f]{8}$/);
    expect(b.image).toBe(a.image);
    expect(c.image).not.toBe(a.image);
  });

  it('counts as a change, and the merged file has the new picture', () => {
    const base = version(withChart('OLD'));
    const ours = version(withChart('NEW'), base.content);
    expect(ours.content.at(-1)!.id).toBe(base.content.at(-1)!.id);
    const rows = diffDocs(base.content, ours.content).rows;
    expect(rows.at(-1)!.kind).toBe('formatting');

    const result = merge(base.content, ours.content, base.content);
    const out = buildDocx(base, [ours], resolve(result, new Map()).doc!)!;
    const parts = unzipSync(out);
    const target = /r:embed="([^"]+)"/.exec(strFromU8(parts['word/document.xml']))![1];
    const path = new RegExp(`Id="${target}"[^>]*Target="([^"]+)"`).exec(strFromU8(parts['word/_rels/document.xml.rels']))![1];
    expect(strFromU8(parts[`word/${path}`])).toBe('NEW');
  });
});
