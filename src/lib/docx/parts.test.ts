import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { assemble, changedParts, plan, readIndex, rebuild } from './parts';

const font = new Uint8Array(200_000).map((_, i) => (i * 7919) % 251); // Doesn't compress: like a real font.
const v1 = zipSync({
  'word/document.xml': strToU8('<w:document>Version one</w:document>'),
  'word/fonts/font1.odttf': [font, { level: 0 }],
  'word/media/image1.png': [strToU8('PNG one'), { level: 0 }],
});
const v2 = zipSync({
  'word/document.xml': strToU8('<w:document>Version two, longer than one</w:document>'),
  'word/fonts/font1.odttf': [font, { level: 0 }],
  'word/media/image1.png': [strToU8('PNG two'), { level: 0 }],
});
const slice = (file: Uint8Array, p: { start: number; end: number }) => file.slice(p.start, p.end);
const text = (zip: Uint8Array) => Object.fromEntries(Object.entries(unzipSync(zip)).map(([k, v]) => [k, v.length > 1000 ? v.length : strFromU8(v)]));

describe('reading a Word file in parts', () => {
  it('reads the index from just the end of the file', () => {
    const index = readIndex(v1.slice(-4096))!;
    expect(index.parts.map((p) => p.key.split('|')[0])).toEqual(['word/document.xml', 'word/fonts/font1.odttf', 'word/media/image1.png']);
    expect(index.parts.at(-1)!.end).toBe(v1.length - index.directory.length - index.end.length);
  });

  it('puts the same file back together from its parts', () => {
    const index = readIndex(v1)!;
    expect(assemble(index, index.parts.map((p) => slice(v1, p)))).toEqual(v1);
  });

  it('shares unchanged parts between versions, and only those', () => {
    const [a, b] = [readIndex(v1)!, readIndex(v2)!];
    const fromA = new Map(a.parts.map((p) => [p.key, slice(v1, p)]));
    const shared = b.parts.filter((p) => fromA.has(p.key));
    expect(shared.map((p) => p.key.split('|')[0])).toEqual(['word/fonts/font1.odttf']);
    // Version two, with the font from version one and the rest downloaded.
    const rebuilt = assemble(b, b.parts.map((p) => fromA.get(p.key) ?? slice(v2, p)));
    expect(text(rebuilt)).toEqual(text(v2));
  });

  it('downloads neighbouring missing parts in one request, but not a big part already kept', () => {
    const { parts } = readIndex(v2)!;
    expect(plan([parts[2], parts[0]])).toHaveLength(2); // The 200 KB font sits between them.
    expect(plan([parts[2], parts[0]], 300_000)).toEqual([{ from: parts[0].start, to: parts[2].end, parts: [parts[0], parts[2]] }]);
  });

  it('gives up on anything that isn’t a plain zip', () => {
    expect(readIndex(strToU8('not a zip at all, just some words'))).toBeNull();
    expect(readIndex(v1.slice(-30))).toBeNull(); // The index doesn't fit.
  });
});

describe('sending only the changed parts', () => {
  it('sends the new text and picture, not the font, and the file comes back byte for byte', () => {
    const known = new Set(readIndex(v1)!.parts.map((p) => p.key));
    const sent = changedParts(v2, known)!;
    expect(sent.parts.map(([k]) => k.split('|')[0])).toEqual(['word/document.xml', 'word/media/image1.png']);
    expect(sent.parts.reduce((n, [, b]) => n + b.length, 0)).toBeLessThan(1000);
    expect(rebuild(sent.index, new Map(sent.parts), v1)).toEqual(v2);
  });

  it('can’t rebuild without a part neither side has', () => {
    const sent = changedParts(v2, new Set(readIndex(v1)!.parts.map((p) => p.key)))!;
    expect(rebuild(sent.index, new Map(sent.parts.slice(1)), v1)).toBeNull();
  });
});
