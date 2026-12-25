import { unzipSync } from 'fflate';
import { parse } from '@/lib/docx/read';

const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
/** Word's lengths for drawings, in points. */
const EMU_PER_PT = 12700;
const HEADER = /^word\/header\d*\.xml$/;

/** A header's floating picture that Word measures from the page or its margins: its offset in points, and from where. */
export type PagePicture = { x: number; y: number; fromX: string; fromY: string };

/** The file's header pictures whose height on the page doesn't depend on the line they're attached to. */
export function pagePictures(bytes: Uint8Array): PagePicture[] {
  const parts = unzipSync(bytes, { filter: (f) => HEADER.test(f.name) });
  return Object.values(parts).flatMap((xml) =>
    Array.from(parse(xml).getElementsByTagNameNS(WP, 'anchor')).flatMap((a) => {
      const read = (name: string) => {
        const el = a.getElementsByTagNameNS(WP, name)[0];
        const offset = el?.getElementsByTagNameNS(WP, 'posOffset')[0]?.textContent;
        return { from: el?.getAttribute('relativeFrom') ?? '', offset: offset ? Number(offset) / EMU_PER_PT : NaN };
      };
      const h = read('positionH');
      const v = read('positionV');
      if (!['page', 'margin', 'topMargin'].includes(v.from) || Number.isNaN(h.offset + v.offset)) return [];
      return [{ x: h.offset, y: v.offset, fromX: h.from, fromY: v.from }];
    }),
  );
}

/**
 * docx-preview measures every floating picture from the line it's attached to,
 * so a header logo Word measures from the top margin lands too high, cut off by
 * the page's edge. Measure those from the page instead.
 */
export function placePagePictures(root: HTMLElement, bytes: Uint8Array) {
  const boxes = [...root.querySelectorAll<HTMLElement>('section.docx > header div')].filter((b) => b.style.position === 'relative' && b.style.width === '0px');
  if (!boxes.length) return;
  const pictures = pagePictures(bytes);
  const near = (css: string, pt: number) => Math.abs(parseFloat(css) - pt) < 0.05;
  for (const box of boxes) {
    const picture = pictures.find((p) => near(box.style.left, p.x) && near(box.style.top, p.y));
    const page = box.closest<HTMLElement>('section.docx');
    if (!picture || !page) continue;
    const { paddingLeft, paddingRight, paddingTop } = page.style;
    const left = { page: '0px', leftMargin: '0px', rightMargin: `100% - ${paddingRight || '0px'}` }[picture.fromX] ?? (paddingLeft || '0px');
    const top = picture.fromY === 'margin' ? paddingTop || '0px' : '0px';
    // Out of its line, so the page is what it's placed from.
    box.closest('header')!.append(box);
    box.style.position = 'absolute';
    box.style.left = `calc(${left} + ${picture.x}pt)`;
    box.style.top = `calc(${top} + ${picture.y}pt)`;
  }
}

/** A picture in the text: its size in points and, if it floats at an offset across the page, that offset and where from. */
export type TextPicture = { width: number; height: number; x: number | null; fromX: string };

/** The text's pictures, in order. */
export function textPictures(bytes: Uint8Array): TextPicture[] {
  const xml = unzipSync(bytes, { filter: (f) => f.name === 'word/document.xml' })['word/document.xml'];
  if (!xml) return [];
  return Array.from(parse(xml).getElementsByTagNameNS(WP, 'extent')).map((size) => {
    const picture = size.parentNode as typeof size;
    const h = picture.getElementsByTagNameNS(WP, 'positionH')[0];
    const offset = h?.getElementsByTagNameNS(WP, 'posOffset')[0]?.textContent;
    return {
      width: Number(size.getAttribute('cx')) / EMU_PER_PT,
      height: Number(size.getAttribute('cy')) / EMU_PER_PT,
      x: offset ? Number(offset) / EMU_PER_PT : null,
      fromX: h?.getAttribute('relativeFrom') ?? '',
    };
  });
}

/**
 * docx-preview starts every picture text wraps around at the margin, so a wide
 * figure Word starts left of it runs off the page's right side. Start those
 * where Word does. Pictures further right stay put: moving one would leave a
 * gap where Word has text.
 */
export function placeWidePictures(root: HTMLElement, bytes: Uint8Array) {
  const boxes = [...root.querySelectorAll('section.docx > article img')].flatMap((img) => {
    const box = img.parentElement;
    return box?.tagName === 'DIV' && box.style.height && box.style.width !== '0px' ? [box] : [];
  });
  if (!boxes.length) return;
  const pictures = textPictures(bytes);
  const near = (css: string, pt: number) => Math.abs(parseFloat(css) - pt) < 0.05;
  let at = 0;
  for (const box of boxes) {
    // Both are in the file's order, but the file may have some that aren't drawn.
    const found = pictures.findIndex((p, i) => i >= at && near(box.style.height, p.height) && (box.style.width === '100%' || near(box.style.width, p.width)));
    if (found < 0) continue;
    at = found + 1;
    const { x, fromX } = pictures[found];
    const line = box.closest('p');
    const page = box.closest<HTMLElement>('section.docx');
    if (x === null || !line || !page || (fromX !== 'column' && (!['margin', 'page'].includes(fromX) || box.closest('td')))) continue;
    // From the margin, in points.
    const start = fromX === 'page' ? x - (parseFloat(page.style.paddingLeft) || 0) : x;
    if (start >= 0) continue;
    // The line may start further in than the margin; a first-line indent doesn't move a picture text wraps beside.
    const { marginLeft, textIndent } = getComputedStyle(line);
    const indent = (parseFloat(marginLeft) || 0) + (box.style.float ? 0 : parseFloat(textIndent) || 0);
    box.style.marginLeft = `calc(${start}pt - ${indent}px)`;
    // As wide as before to its line, or a centred line would take half the move back.
    if (!box.style.float) box.style.marginRight = `calc(${indent}px - ${start}pt)`;
  }
}

/** docx-preview scales a cropped picture up around its middle; move what's left of it to where the picture starts. */
export function placeCrops(root: HTMLElement) {
  for (const img of root.querySelectorAll<HTMLElement>('img')) {
    const crop = /rect\((-?[\d.]+)% (-?[\d.]+)% (-?[\d.]+)% (-?[\d.]+)%\)/.exec(img.style.clipPath);
    if (!crop || !img.style.transform.includes('scale(')) continue;
    const [top, right, bottom, left] = crop.slice(1).map(Number);
    img.style.transform = img.style.transform.replace('scale(', `translate(${cropShift(left, right)}%, ${cropShift(top, bottom)}%) scale(`);
  }
}

/** How far to move a picture cropped to `from`–`to` (in % of it) and scaled to full size around its middle, so `from` is at 0. */
export function cropShift(from: number, to: number): number {
  return -(50 + (from - 50) * (100 / (to - from)));
}
