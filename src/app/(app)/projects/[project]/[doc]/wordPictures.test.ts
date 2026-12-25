import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { cropShift, pagePictures, textPictures } from './wordPictures';

const anchor = (h: string, x: string, v: string, y: string) =>
  `<wp:anchor><wp:positionH relativeFrom="${h}">${x}</wp:positionH><wp:positionV relativeFrom="${v}">${y}</wp:positionV></wp:anchor>`;
const at = (emu: number) => `<wp:posOffset>${emu}</wp:posOffset>`;
const file = (header: string) =>
  zipSync({
    'word/header1.xml': strToU8(`<w:hdr xmlns:w="w" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">${header}</w:hdr>`),
    'word/document.xml': strToU8('<not read'),
  });

describe('pagePictures', () => {
  it('finds a header logo measured from the margins, in points', () => {
    expect(pagePictures(file(anchor('margin', at(5430520), 'margin', at(-748659))))).toEqual([
      { x: 5430520 / 12700, y: -748659 / 12700, fromX: 'margin', fromY: 'margin' },
    ]);
  });

  it('leaves pictures measured from their line, and ones aligned rather than offset', () => {
    expect(pagePictures(file(anchor('column', at(85725), 'paragraph', at(-215259))))).toEqual([]);
    expect(pagePictures(file(anchor('margin', '<wp:align>right</wp:align>', 'margin', at(0))))).toEqual([]);
  });
});

describe('textPictures', () => {
  it('reads each picture’s size, and its offset if it floats at one', () => {
    const size = '<wp:extent cx="127000" cy="25400"/>';
    const float = (h: string) => `<wp:anchor><wp:positionH relativeFrom="column">${h}</wp:positionH>${size}</wp:anchor>`;
    const xml = `<w:document xmlns:w="w" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">${float(at(-985836))}<wp:inline>${size}</wp:inline>${float('<wp:align>center</wp:align>')}</w:document>`;
    expect(textPictures(zipSync({ 'word/document.xml': strToU8(xml) }))).toEqual([
      { width: 10, height: 2, x: -985836 / 12700, fromX: 'column' },
      { width: 10, height: 2, x: null, fromX: '' },
      { width: 10, height: 2, x: null, fromX: 'column' },
    ]);
  });
});

describe('cropShift', () => {
  it('brings the start of the kept part to the start of the picture', () => {
    // Where `from` lands after scaling around the middle, plus the shift, is 0.
    for (const [from, to] of [[-7.99, 84.32], [10, 90], [0, 50], [25, 100]]) {
      expect(50 + (from - 50) * (100 / (to - from)) + cropShift(from, to)).toBeCloseTo(0);
    }
    expect(cropShift(10, 90)).toBeCloseTo(0); // The same on both sides: already right.
  });
});
