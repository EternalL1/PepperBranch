import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { matchIds } from '../versioning/match';
import { diffDocs } from '../versioning/diff';
import { merge, resolve } from '../versioning/merge';
import { type Doc, blockText } from '../versioning/types';
import { readDocx, readDocxLike } from './read';
import { keepPictures } from './pictures';
import { type Source, buildDocx, markNotes } from './write';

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

function file(body: string, opts: { rels?: string; media?: Record<string, string | Uint8Array>; styles?: string; numbering?: string } = {}) {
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
  for (const [name, data] of Object.entries(opts.media ?? {})) parts[`word/${name}`] = typeof data === 'string' ? strToU8(data) : new Uint8Array(data);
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

  it('drops list numbering and styles the main file doesn’t have, bookmarks, and comments its file doesn’t have', () => {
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
  const withChart = (data: string | Uint8Array, rId = 'rId7', name = 'image1.png') => file(V1 + p(picture(rId)), { rels: rel(rId, name), media: { [`media/${name}`]: data } });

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

  describe('saved again by Google Docs', () => {
    const svg = (score: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="120"><rect width="300" height="120" fill="white"/><rect x="20" y="30" width="40" height="80" fill="#36c"/><text x="80" y="60" font-size="12">Mean score ${score} of 5</text></svg>`);
    /** The fingerprint each upload in turn ends up with. */
    async function prints(...files: Uint8Array[]) {
      let was = version(withChart(files[0]));
      const out = [was.content.at(-1)!.image];
      for (const f of files.slice(1)) {
        const now = version(withChart(f, 'rId9', 'image2.png'), was.content);
        was = { ...now, content: await keepPictures(was, now) };
        out.push(was.content.at(-1)!.image);
      }
      return out;
    }

    it('isn’t a change for a PNG with the same pixels, however often it’s saved', async () => {
      const [a, b, c] = await Promise.all([9, 1, 0].map((compressionLevel) => sharp(svg('4.31')).png({ compressionLevel }).toBuffer()));
      expect(a.equals(b)).toBe(false);
      const [one, two, three] = await prints(a, b, c);
      expect([two, three]).toEqual([one, one]);
    });
    it('isn’t a change for a JPEG compressed again', async () => {
      const a = await sharp(svg('4.31')).jpeg({ quality: 90 }).toBuffer();
      const b = await sharp(a).jpeg({ quality: 78 }).toBuffer();
      const [one, two] = await prints(a, b);
      expect(two).toBe(one);
    });
    it('still is one when only colours, brightness or which way up changed', async () => {
      const bars = (left: string, right: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="120"><rect width="300" height="120" fill="white"/><rect x="20" y="30" width="40" height="80" fill="${left}"/><rect x="90" y="30" width="40" height="80" fill="${right}"/></svg>`);
      const was = await sharp(bars('#36c', '#c33')).jpeg({ quality: 90 }).toBuffer();
      const swapped = await Promise.all([
        sharp(bars('#c33', '#36c')).jpeg({ quality: 80 }).toBuffer(),
        sharp(was).modulate({ brightness: 0.85 }).jpeg({ quality: 80 }).toBuffer(),
        sharp(was).withMetadata({ orientation: 3 }).jpeg({ quality: 90 }).toBuffer(),
      ]);
      for (const s of swapped) {
        const [one, two] = await prints(was, s);
        expect(two).not.toBe(one);
      }
    });
    it('still is one when a number in the picture changed', async () => {
      for (const kind of ['png', 'jpeg'] as const) {
        const [one, two] = await prints(await sharp(svg('4.31'))[kind]().toBuffer(), await sharp(svg('4.37'))[kind]().toBuffer());
        expect(two).not.toBe(one);
      }
    });
  });
});

describe('footnotes and endnotes', () => {
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const ref = (id: number) => `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="${id}"/></w:r>`;
  /** A file whose footnotes have these texts, with ids from 1, like Word's. */
  function noted(body: string, notes: string[], noteRels = '') {
    const parts = unzipSync(file(body, { rels: `<Relationship Id="rId5" Type="${REL}/footnotes" Target="footnotes.xml"/>` }));
    const line = '<w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote>';
    parts['word/footnotes.xml'] = strToU8(`<w:footnotes ${NS}>${line}${notes.map((t, i) => `<w:footnote w:id="${i + 1}">${p(t.startsWith('<') ? t : r(t))}</w:footnote>`).join('')}</w:footnotes>`);
    if (noteRels) parts['word/_rels/footnotes.xml.rels'] = strToU8(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${noteRels}</Relationships>`);
    return zipSync(parts);
  }
  /** The document's text with each footnote's text in brackets where its number is. */
  function withNotes(bytes: Uint8Array) {
    const parts = unzipSync(bytes);
    const text = (xml: string) => [...xml.matchAll(/<w:t[ >][^<]*?>?([^<>]*)<\/w:t>/g)].map((m) => m[1]).join('');
    const notes = new Map([...strFromU8(parts['word/footnotes.xml'] ?? new Uint8Array()).matchAll(/<w:footnote [^>]*w:id="(-?\d+)"[^>]*>(.*?)<\/w:footnote>/g)].map((m) => [m[1], text(m[2])]));
    const xml = strFromU8(parts['word/document.xml']).replace(/<w:footnoteReference [^>]*w:id="(\d+)"[^>]*\/>/g, (_, id) => `<w:t>[${notes.get(id) ?? 'MISSING'}]</w:t>`);
    return [...xml.matchAll(/<w:p[ >].*?<\/w:p>/g)].map((m) => text(m[0])).filter(Boolean);
  }
  function mergeFiles(start: Uint8Array, draft: Uint8Array, main: Uint8Array, combined?: string) {
    const base = version(start);
    const ours = version(draft, base.content);
    const theirs = version(main, base.content);
    const result = merge(base.content, ours.content, theirs.content);
    const doc = resolve(result, new Map(combined ? [[result.conflicts[0].id, { combined }]] : [])).doc!;
    return buildDocx(theirs, [ours, base], doc, base)!;
  }
  const START = p(r('Rain falls in spring.') + ref(1)) + p(r('The tank fills.')) + p(r('It ends.'));

  it('keeps the footnotes of a paragraph the draft edited, and brings new ones', () => {
    const draft = noted(p(r('Rain falls in late spring.') + ref(1)) + p(r('The tank fills up.') + ref(2)) + p(r('It ends.')), ['Smith 2020', 'Jones 2021']);
    const main = noted(START.replace('It ends.', 'The end.') + p(r('Thanks.') + ref(2)), ['Smith 2020', 'Lee 2019']);
    const out = mergeFiles(noted(START, ['Smith 2020']), draft, main);
    expect(withNotes(out)).toEqual(['Rain falls in late spring.[Smith 2020]', 'The tank fills up.[Jones 2021]', 'The end.', 'Thanks.[Lee 2019]']);
    // This file has no style for the number, so it's made superscript directly.
    expect(documentXml(out)).toContain('<w:vertAlign w:val="superscript"/>');
  });

  it('starts a footnote list when the main file has none', () => {
    const plain = p(r('Rain falls.')) + p(r('It ends.'));
    const out = mergeFiles(file(plain), noted(p(r('Rain falls often.') + ref(1)) + p(r('It ends.')), ['Smith 2020']), file(plain.replace('It ends.', 'The end.')));
    expect(withNotes(out)).toEqual(['Rain falls often.[Smith 2020]', 'The end.']);
    const parts = unzipSync(out);
    expect(strFromU8(parts['word/footnotes.xml'])).toContain('w:type="separator"');
    expect(strFromU8(parts['word/_rels/document.xml.rels'])).toContain('Target="footnotes.xml"');
    expect(strFromU8(parts['[Content_Types].xml'])).toContain('PartName="/word/footnotes.xml"');
  });

  it('merges footnotes changed on one side of a paragraph whose words the other side kept or changed', () => {
    const start = noted(p(r('Rain falls. It pours.') + ref(1)) + p(r('Other.')), ['Ibid.']);
    // The draft only adds a footnote, in the middle; the main document changes another paragraph.
    const added = noted(p(r('Rain falls.') + ref(1) + r(' It pours.') + ref(2)) + p(r('Other.')), ['Smith 2020', 'Ibid.']);
    expect(withNotes(mergeFiles(start, added, noted(p(r('Rain falls. It pours.') + ref(1)) + p(r('Another.')), ['Ibid.'])))).toEqual(['Rain falls.[Smith 2020] It pours.[Ibid.]', 'Another.']);
    // The draft edits the words; the main document adds a second "Ibid.".
    const words = noted(p(r('Rain falls. It really pours.') + ref(1)) + p(r('Other.')), ['Ibid.']);
    const twice = noted(p(r('Rain falls.') + ref(1) + r(' It pours.') + ref(2)) + p(r('Other.')), ['Ibid.', 'Ibid.']);
    expect(withNotes(mergeFiles(start, words, twice))[0].match(/Ibid/g)).toHaveLength(2);
    // The draft removes it.
    expect(withNotes(mergeFiles(start, noted(p(r('Rain falls. It pours.')) + p(r('Other.')), []), noted(p(r('Rain falls. It pours.') + ref(1)) + p(r('Another.')), ['Ibid.'])))).toEqual(['Rain falls. It pours.', 'Another.']);
  });

  it('keeps both sides’ footnotes in a combined paragraph', () => {
    const start = noted(p(r('Rain falls in spring. The tank fills.') + ref(1)), ['Smith 2020']);
    const draft = noted(p(r('Rain falls in May.') + ref(1) + r(' The tank fills.') + ref(2)), ['Jones 2021', 'Smith 2020']);
    const main = noted(p(r('Rain falls in spring. The big tank fills.') + ref(1)), ['Smith 2020']);
    expect(withNotes(mergeFiles(start, draft, main, 'Rain falls in May. The big tank fills.'))).toEqual(['Rain falls in May.[Jones 2021] The big tank fills.[Smith 2020]']);
  });

  it('keeps a footnote the draft added to a paragraph the main document reworded', () => {
    const start = noted(p(r('Rain falls.')) + p(r('Other.')), []);
    const draft = noted(p(r('Rain falls.') + ref(1)) + p(r('Other.')), ['Smith 2020']);
    const main = noted(p(r('Heavy rain falls.')) + p(r('Other.')), []);
    expect(withNotes(mergeFiles(start, draft, main))).toEqual(['Heavy rain falls.[Smith 2020]', 'Other.']);
  });

  it('marks the paragraphs whose footnotes an upload changed, and only those', () => {
    const start = version(noted(START, ['Smith 2020']));
    const upload = (body: string, notes: string[]) => {
      const next = version(noted(body, notes), start.content);
      const content = markNotes(start, next);
      return { content, rows: diffDocs(start.content, content).rows.map((x) => x.kind) };
    };
    expect(upload(START, ['Smith  2020 ']).rows).toEqual(['same', 'same', 'same']);
    expect(upload(START.replace(r('The tank fills.'), r('The tank fills.') + ref(2)), ['Smith 2020', 'Jones 2021']).rows).toEqual(['same', 'notes', 'same']);
    expect(upload(START, ['Smith 2024']).rows).toEqual(['notes', 'same', 'same']);
    expect(upload(START.replace(ref(1), ''), []).rows).toEqual(['notes', 'same', 'same']);
    // The next upload with the same footnotes keeps the mark, and isn't a change of its own.
    const first = noted(START, ['Smith 2024']);
    const { content } = upload(START, ['Smith 2024']);
    const again = version(first, content);
    expect(markNotes({ bytes: first, content }, again)).toEqual(content);
    expect(markNotes({ bytes: null, content }, again)).toEqual(content);
  });

  it('brings a link inside a footnote', () => {
    const link = `<w:hyperlink r:id="rId1">${r('example.edu')}</w:hyperlink>`;
    const draft = noted(START.replace('Rain falls', 'Snow falls'), [link], `<Relationship Id="rId1" Type="${REL}/hyperlink" Target="https://example.edu/snow" TargetMode="External"/>`);
    const parts = unzipSync(mergeFiles(noted(START, ['Smith 2020']), draft, noted(START.replace('It ends.', 'The end.'), ['Smith 2020'])));
    const rels = strFromU8(parts['word/_rels/footnotes.xml.rels']);
    const id = /Id="([^"]+)"[^>]*example\.edu\/snow/.exec(rels)![1];
    expect(strFromU8(parts['word/footnotes.xml'])).toContain(`r:id="${id}"`);
  });
});

describe('equations in a merged file', () => {
  const NSM = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
  const eq = (text: string, up = '2') => `<m:oMath ${NSM}><m:sSup><m:e><m:r><m:t>${text}</m:t></m:r></m:e><m:sup><m:r><m:t>${up}</m:t></m:r></m:sup></m:sSup></m:oMath>`;
  const count = (bytes: Uint8Array) => documentXml(bytes).match(/<m:oMath[ >]/g)?.length ?? 0;
  const START = p(r('Energy is ') + eq('c') + r(' times mass.')) + p(eq('a')) + p(r('It ends.'));
  function run(draft: string, main: string, choice?: { combined: string }) {
    const base = version(file(START));
    const ours = version(file(draft), base.content);
    const theirs = version(file(main), base.content);
    const result = merge(base.content, ours.content, theirs.content);
    const doc = resolve(result, new Map(choice ? result.conflicts.map((c) => [c.id, choice]) : [])).doc!;
    return buildDocx(theirs, [ours, base], doc, base);
  }

  it('brings an added equation and a changed one', () => {
    const out = run(START.replace(eq('a'), eq('a', '3')) + p(eq('new')), START.replace('It ends.', 'The end.'))!;
    expect(texts(out)).toEqual(['Energy is c^2 times mass.', '[Equation] a^3', 'The end.', '[Equation] new^2']);
    expect(count(out)).toBe(3);
  });

  it('brings a changed equation in a sentence whose words are the same', () => {
    const out = run(START.replace(eq('c'), eq('c', '4')), START.replace('It ends.', 'The end.'))!;
    expect(texts(out)[0]).toBe('Energy is c^4 times mass.');
    expect(count(out)).toBe(2);
  });

  it('keeps an equation in combined words an equation, and won’t type over one on its own line', () => {
    const out = run(START.replace(' times mass', ' times the mass'), START.replace('Energy is', 'The energy is'), { combined: 'The energy is c^2 times the mass.' })!;
    expect(texts(out)[0]).toBe('The energy is c^2 times the mass.');
    expect(count(out)).toBe(2);
    expect(documentXml(out)).not.toContain('>c^2');
    expect(run(START.replace(eq('a'), eq('a', '3')), START.replace(eq('a'), eq('a', '4')), { combined: 'a^5' })).toBeNull();
  });

  describe('of a paper saved before equations were read', () => {
    const plain = (body: string): Source => ({ bytes: file(body), content: version(file(body.replace(/<m:oMath .*?<\/m:oMath>/g, ''))).content });
    const base = plain(START);
    const main = plain(START.replace('It ends.', 'The end.'));
    main.content = matchIds(base.content, main.content);
    async function old(draft: string, theirs = main, choice?: { combined: string }) {
      const bytes = file(draft);
      const ours = { bytes, content: matchIds(base.content, await readDocxLike(bytes, base.content, async () => base.bytes)) };
      const result = merge(base.content, ours.content, theirs.content);
      return buildDocx(theirs, [ours, base], resolve(result, new Map(choice ? result.conflicts.map((c) => [c.id, choice]) : [])).doc!, base)!;
    }
    const rest = ['Energy is c^2 times mass.', '[Equation] a^2', 'The end.'];

    it('keeps them, once each', async () => {
      const out = await old(START.replace('Energy', 'The energy'));
      expect(texts(out)).toEqual(['The energy is c^2 times mass.', '[Equation] a^2', 'The end.']);
      expect(count(out)).toBe(2);
    });

    it('brings added, changed and removed ones', async () => {
      expect(texts(await old(START + p(eq('new'))))).toEqual([...rest, '[Equation] new^2']);
      expect(texts(await old(START.replace(eq('a'), eq('a', '3'))))).toEqual([rest[0], '[Equation] a^3', 'The end.']);
      expect(texts(await old(START.replace(eq('c'), eq('c', '4'))))[0]).toBe('Energy is c^4 times mass.');
      expect(texts(await old(START.replace(p(eq('a')), '')))).toEqual([rest[0], 'The end.']);
    });

    it('reads the merged version again for the next merge', async () => {
      const draft = START + p(eq('new'));
      const ours = { bytes: file(draft), content: matchIds(base.content, await readDocxLike(file(draft), base.content, async () => base.bytes)) };
      const doc = resolve(merge(base.content, ours.content, main.content), new Map()).doc!;
      const merged = { bytes: buildDocx(main, [ours, base], doc, base)!, content: doc };
      expect(texts(buildDocx(merged, [], doc)!)).toEqual([...rest, '[Equation] new^2']);
    });

    it('keeps one the combined words never showed', async () => {
      const theirs = plain(START.replace('Energy is', 'The energy is'));
      theirs.content = matchIds(base.content, theirs.content);
      const out = await old(START.replace(' times mass', ' times the mass'), theirs, { combined: 'The energy is times the mass.' });
      expect(count(out)).toBe(2);
      expect(texts(out)[0]).toContain('c^2');
    });
  });
});

describe('Word comments in a merged file', () => {
  type C = { id: number; text: string };
  const start = (id: number) => `<w:commentRangeStart w:id="${id}"/>`;
  const end = (id: number) => `<w:commentRangeEnd w:id="${id}"/><w:r><w:commentReference w:id="${id}"/></w:r>`;
  function commented(body: string, comments: C[]) {
    const parts = unzipSync(file(body, { rels: '<Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>' }));
    parts['word/comments.xml'] = strToU8(`<w:comments ${NS}>${comments.map((c) => `<w:comment w:id="${c.id}" w:author="Reyes" w:date="2026-01-01T00:00:00Z">${p(r(c.text))}</w:comment>`).join('')}</w:comments>`);
    return zipSync(parts);
  }
  /** The document's text with each comment around its words: {words|comment}. */
  function read(bytes: Uint8Array) {
    const parts = unzipSync(bytes);
    const words = (xml: string) => [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('');
    const all = new Map([...strFromU8(parts['word/comments.xml'] ?? new Uint8Array()).matchAll(/<w:comment [^>]*w:id="(\d+)"[^>]*>(.*?)<\/w:comment>/g)].map((m) => [m[1], words(m[2])]));
    const t = (s: string) => `<w:t>${s}</w:t>`;
    const xml = strFromU8(parts['word/document.xml'])
      .replace(/<w:commentRangeStart[^>]*>/g, t('{'))
      .replace(/<w:commentRangeEnd[^>]*>/g, t('|'))
      .replace(/<w:commentReference [^>]*w:id="(\d+)"[^>]*>/g, (_, id) => t(`${all.get(id) ?? 'MISSING'}}`));
    return [...xml.matchAll(/<w:p[ >].*?<\/w:p>/g)].map((m) => words(m[0])).filter(Boolean);
  }
  function mergeFiles(from: Uint8Array, draft: Uint8Array, main: Uint8Array, combined?: string) {
    const base = version(from);
    const ours = version(draft, base.content);
    const theirs = version(main, base.content);
    const result = merge(base.content, ours.content, theirs.content);
    const doc = resolve(result, new Map(combined ? [[result.conflicts[0].id, { combined }]] : [])).doc!;
    return read(buildDocx(theirs, [ours, base], doc, base)!);
  }
  const A = 'Rain falls in spring.';
  const plain = (a: string, b = 'It ends.') => p(r(a)) + p(r(b));

  it('brings a comment on a paragraph the draft edited, into a file with none and into one that uses its number', () => {
    const draft = commented(p(r('Rain ') + start(0) + r('falls') + end(0) + r(' in late spring.')) + p(r('It ends.')), [{ id: 0, text: 'Source?' }]);
    expect(mergeFiles(file(plain(A)), draft, file(plain(A, 'The end.')))).toEqual(['Rain {falls|Source?} in late spring.', 'The end.']);
    const main = commented(p(r(A)) + p(start(0) + r('The end.') + end(0)), [{ id: 0, text: 'Too short' }]);
    expect(mergeFiles(file(plain(A)), draft, main)).toEqual(['Rain {falls|Source?} in late spring.', '{The end.|Too short}']);
  });

  it('keeps comments either side added to a paragraph the other one kept or edited', () => {
    const noted = commented(p(r('Rain ') + start(0) + r('falls') + end(0) + r(' in spring.')) + p(r('It ends.')), [{ id: 0, text: 'Source?' }]);
    // The draft only comments; the main document rewords. Then the other way round.
    expect(mergeFiles(file(plain(A)), noted, file(plain('Heavy rain falls in spring.')))[0]).toBe('Heavy rain {falls|Source?} in spring.');
    expect(mergeFiles(file(plain(A)), file(plain('Rain falls in late spring.')), noted)[0]).toBe('Rain {falls|Source?} in late spring.');
  });

  it('has a comment both sides still have once, and leaves out one the main document deleted', () => {
    const had = (a: string) => commented(p(start(3) + r(a) + end(3)) + p(r('It ends.')), [{ id: 3, text: 'Check' }]);
    expect(mergeFiles(had(A), had('Rain falls in late spring.'), had(A).slice())[0]).toBe('{Rain falls in late spring.|Check}');
    expect(mergeFiles(had(A), had('Rain falls in late spring.'), file(plain(A, 'The end.')))).toEqual(['Rain falls in late spring.', 'The end.']);
  });

  it('keeps both sides’ comments in a combined paragraph', () => {
    const draft = commented(p(start(0) + r('Rain') + end(0) + r(' falls in May.')) + p(r('It ends.')), [{ id: 0, text: 'Mine' }]);
    const main = commented(p(r('Rain falls in the ') + start(0) + r('spring') + end(0) + r('.')) + p(r('It ends.')), [{ id: 0, text: 'Theirs' }]);
    expect(mergeFiles(file(plain(A)), draft, main, 'Rain falls in the spring, in May.')[0]).toBe('{Rain|Mine} falls in the {spring|Theirs}, in May.');
  });

  it('keeps a comment across paragraphs whole when one of them is edited', () => {
    const across = (a: string, b: string) => commented(p(start(1) + r(a)) + p(r(b) + end(1)), [{ id: 1, text: 'Both' }]);
    expect(mergeFiles(across(A, 'It ends.'), across(A, 'It ends well.'), across('Heavy rain falls in spring.', 'It ends.'))).toEqual(['{Heavy rain falls in spring.', 'It ends well.|Both}']);
  });
});
