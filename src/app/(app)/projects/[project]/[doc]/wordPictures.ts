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
