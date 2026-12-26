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
 * How far a pixel's brightness (0–255) may be off in a JPEG saved again.
 * Saving one at normal quality moves it up to about 50; changing one small
 * number in a chart moves some by 70 to 250. When unsure, it counts as swapped.
 */
const JPEG_NOISE = 50;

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
  try {
    const [x, y] = [await sharp(a).metadata(), await sharp(b).metadata()];
    if (x.format !== y.format || x.width !== y.width || x.height !== y.height) return false;
    const jpeg = x.format === 'jpeg';
    const pixels = (bytes: Uint8Array) => (jpeg ? sharp(bytes).greyscale() : sharp(bytes).toColourspace('srgb').ensureAlpha()).raw().toBuffer();
    const [p, q] = [await pixels(a), await pixels(b)];
    if (!jpeg) return p.equals(q);
    return p.length === q.length && p.every((v, i) => Math.abs(v - q[i]) <= JPEG_NOISE);
  } catch {
    // A kind of picture it can't decode, like an old Word drawing.
    return false;
  }
}
