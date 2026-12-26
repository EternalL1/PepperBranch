/**
 * Google Docs saves every picture in a paper again: a PNG comes back with the
 * same pixels in a different file, a JPEG a little more compressed. By their
 * files each would look swapped. Only on the server: it decodes the pictures.
 */

import sharp from 'sharp';
import type { Doc } from '../versioning/types';
import { fingerprint } from './read';
import { type Source, open } from './write';

/**
 * How far a JPEG saved again may be off, in brightness or colour (0–255).
 * Compressing it moves single pixels up to about 50 in brightness, but the
 * average of a small square hardly at all: under 7 in any colour. One changed
 * number in a chart moves some pixels by 70 or more; a recoloured bar or a
 * brighter photo moves whole squares by 17 or more. When unsure, it counts as
 * swapped: a picture marked for nothing is better than one lost.
 */
const JPEG_NOISE = { pixel: 50, square: 7 };
const SQUARE = 16;
/** How much red, green and blue each add to brightness. */
const BRIGHTNESS = [0.299, 0.587, 0.114];
/** Bigger ones (a photo is 12 to 48 million) take too much memory to look at, and count as swapped. */
const MAX_PIXELS = 50_000_000;

/** A new version's text, where a picture that only its file changed keeps the fingerprint it had in the version `before`. */
export async function keepPictures(before: { bytes: Uint8Array | null; content: Doc }, after: Source): Promise<Doc> {
  const images = new Map(before.content.map((b) => [b.id, b.image]));
  if (!before.bytes || after.content.every((b) => !images.get(b.id) || images.get(b.id) === b.image)) return after.content;
  const was = open({ bytes: before.bytes, content: before.content });
  const now = open(after);
  if (!was || !now) return after.content;
  const [old, fresh] = [mediaOf(was.parts), mediaOf(now.parts)];
  const seen = new Map<string, boolean>();
  const same = async (a: string, b: string) => {
    if (a === b) return true;
    const key = `${a} ${b}`;
    if (!seen.has(key)) seen.set(key, await looksSame(old.get(a), fresh.get(b)));
    return seen.get(key)!;
  };

  const out: Doc = [];
  // One picture at a time: decoded, a big one takes tens of megabytes.
  for (const b of after.content) {
    const kept = images.get(b.id)?.split(',');
    // As the earlier file has them, which isn't what its version says once a picture has been kept.
    const from = was.byId.get(b.id)?.image?.split(',');
    const to = b.image?.split(',');
    if (!kept || !from || !to || kept.length !== to.length || from.length !== to.length) {
      out.push(b);
      continue;
    }
    const image: string[] = [];
    for (let i = 0; i < to.length; i++) image.push((await same(from[i], to[i])) ? kept[i] : to[i]);
    out.push({ ...b, image: image.join(',') });
  }
  return out;
}

/** A file's pictures, by fingerprint. */
function mediaOf(parts: Record<string, Uint8Array>) {
  return new Map(Object.entries(parts).flatMap(([name, bytes]) => (/\/media\//.test(name) ? [[fingerprint(bytes), bytes] as const] : [])));
}

/** Whether two picture files show the same picture. */
async function looksSame(a: Uint8Array | undefined, b: Uint8Array | undefined): Promise<boolean> {
  if (!a || !b) return false;
  const picture = (bytes: Uint8Array) => sharp(bytes, { limitInputPixels: MAX_PIXELS });
  try {
    const [x, y] = [await picture(a).metadata(), await picture(b).metadata()];
    if (x.format !== y.format || x.width !== y.width || x.height !== y.height || (x.orientation ?? 1) !== (y.orientation ?? 1)) return false;
    const jpeg = x.format === 'jpeg';
    const pixels = (bytes: Uint8Array) => {
      const p = picture(bytes).toColourspace('srgb');
      return (jpeg ? p.removeAlpha() : p.ensureAlpha()).raw().toBuffer({ resolveWithObject: true });
    };
    const [p, q] = [await pixels(a), await pixels(b)];
    if (p.info.channels !== q.info.channels || p.data.length !== q.data.length) return false;
    return jpeg ? sameJpeg(p.data, q.data, p.info.width, p.info.channels) : p.data.equals(q.data);
  } catch {
    // A kind of picture it can't decode, like an old Word drawing.
    return false;
  }
}

function sameJpeg(a: Uint8Array, b: Uint8Array, width: number, channels: number): boolean {
  const across = Math.ceil(width / SQUARE);
  const height = a.length / channels / width;
  // One row of squares at a time: how much each has moved, in each colour.
  for (let top = 0; top < height; top += SQUARE) {
    const bottom = Math.min(top + SQUARE, height);
    const moved = new Float64Array(across * channels);
    for (let y = top; y < bottom; y++) {
      for (let x = 0; x < width; x++) {
        const at = (y * width + x) * channels;
        const square = Math.floor(x / SQUARE) * channels;
        let brightness = 0;
        for (let c = 0; c < channels; c++) {
          const d = b[at + c] - a[at + c];
          moved[square + c] += d;
          brightness += d * (channels === 3 ? BRIGHTNESS[c] : 1);
        }
        if (Math.abs(brightness) > JPEG_NOISE.pixel) return false;
      }
    }
    for (let i = 0; i < moved.length; i++) {
      const size = (bottom - top) * Math.min(SQUARE, width - Math.floor(i / channels) * SQUARE);
      if (Math.abs(moved[i]) / size > JPEG_NOISE.square) return false;
    }
  }
  return true;
}
