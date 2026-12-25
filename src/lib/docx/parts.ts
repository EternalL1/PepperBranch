/**
 * A .docx is a zip: its parts (the text, styles, each font and picture) sit
 * one after another, with an index at the end listing each part's name,
 * checksum and position. Versions of one paper share most parts byte for byte
 * (Google Docs embeds ~2 MB of fonts in every export), so the browser reads
 * just the index, downloads only the parts it hasn't seen, and puts the file
 * back together from them. See wordFile.ts.
 *
 * Only plain zips are read this way. Anything else (zip64, an index that
 * doesn't fit in the bytes given) gives null, and the whole file is fetched.
 */

export interface Part {
  /** Name and checksum: the same key means the same bytes. */
  key: string;
  /** Where the part (its local header, data and any data descriptor) sits in the file. */
  start: number;
  end: number;
  /** Where its entry sits in `directory`. */
  record: number;
}

export interface ZipIndex {
  /** In file order. */
  parts: Part[];
  /** The central directory, copied. */
  directory: Uint8Array;
  /** The end record (with any comment), copied. */
  end: Uint8Array;
}

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const put32 = (b: Uint8Array, o: number, v: number) => {
  b[o] = v & 0xff;
  b[o + 1] = (v >>> 8) & 0xff;
  b[o + 2] = (v >>> 16) & 0xff;
  b[o + 3] = (v >>> 24) & 0xff;
};
const decoder = new TextDecoder();

/** Reads the index from the file's last bytes (`tail`), or the whole file. */
export function readIndex(tail: Uint8Array): ZipIndex | null {
  // The end record: 22 bytes plus a comment of up to 64 KB, at the very end.
  let e = -1;
  for (let i = tail.length - 22; i >= Math.max(0, tail.length - 22 - 0xffff); i--) {
    if (u32(tail, i) === 0x06054b50 && i + 22 + u16(tail, i + 20) === tail.length) {
      e = i;
      break;
    }
  }
  if (e < 0) return null;
  const count = u16(tail, e + 10);
  const size = u32(tail, e + 12);
  const offset = u32(tail, e + 16);
  if (count === 0xffff || size === 0xffffffff || offset === 0xffffffff) return null; // zip64
  const at = e - size; // The directory sits right before the end record.
  if (at < 0) return null;
  const directory = tail.slice(at, e);

  const parts: Part[] = [];
  for (let r = 0; r < directory.length; ) {
    if (r + 46 > directory.length || u32(directory, r) !== 0x02014b50) return null;
    const n = u16(directory, r + 28);
    const name = decoder.decode(directory.subarray(r + 46, r + 46 + n));
    const key = [name, u32(directory, r + 16), u32(directory, r + 20), u32(directory, r + 24), u16(directory, r + 10)].join('|');
    parts.push({ key, start: u32(directory, r + 42), end: 0, record: r });
    r += 46 + n + u16(directory, r + 30) + u16(directory, r + 32);
  }
  if (parts.length !== count) return null;
  parts.sort((a, b) => a.start - b.start);
  parts.forEach((p, i) => (p.end = i + 1 < parts.length ? parts[i + 1].start : offset));
  if (parts.some((p) => p.end <= p.start)) return null;
  return { parts, directory, end: tail.slice(e) };
}

/**
 * The byte ranges to download for the parts missing, as few as possible:
 * parts close together (within `gap` bytes) come in one request.
 */
export function plan(missing: Part[], gap = 64 * 1024): { from: number; to: number; parts: Part[] }[] {
  const runs: { from: number; to: number; parts: Part[] }[] = [];
  for (const p of [...missing].sort((a, b) => a.start - b.start)) {
    const last = runs.at(-1);
    if (last && p.start - last.to <= gap) {
      last.to = p.end;
      last.parts.push(p);
    } else runs.push({ from: p.start, to: p.end, parts: [p] });
  }
  return runs;
}

/** The index of a smaller file, with only the parts whose name `keep` allows. */
export function pick(index: ZipIndex, keep: (name: string) => boolean): ZipIndex {
  const d = index.directory;
  const length = (r: number) => 46 + u16(d, r + 28) + u16(d, r + 30) + u16(d, r + 32);
  const chosen = index.parts.filter((p) => keep(nameOf(p)));
  const directory = new Uint8Array(chosen.reduce((n, p) => n + length(p.record), 0));
  let at = 0;
  const parts = chosen.map((p) => {
    const record = at;
    directory.set(d.subarray(p.record, p.record + length(p.record)), at);
    at += length(p.record);
    return { ...p, record };
  });
  const end = index.end.slice();
  for (const o of [8, 10]) {
    end[o] = parts.length & 0xff;
    end[o + 1] = parts.length >>> 8;
  }
  put32(end, 12, directory.length);
  return { parts, directory, end };
}

/** A part's name in the zip. Its key ends in four numbers. */
export const nameOf = (p: Part) => p.key.split('|').slice(0, -4).join('|');

/** Puts the file back together from its parts (`bytes`, in `index.parts` order). */
export function assemble(index: ZipIndex, bytes: Uint8Array[]): Uint8Array {
  const body = bytes.reduce((n, b) => n + b.length, 0);
  const out = new Uint8Array(body + index.directory.length + index.end.length);
  const directory = index.directory.slice();
  let at = 0;
  index.parts.forEach((p, i) => {
    out.set(bytes[i], at);
    put32(directory, p.record + 42, at);
    at += bytes[i].length;
  });
  out.set(directory, at);
  const end = index.end.slice();
  put32(end, 16, at);
  out.set(end, at + directory.length);
  return out;
}

/**
 * Whether `bytes` hold all of a part (`key`): its local header, then all its
 * compressed data. Measured from its own header, not from where it sits in a
 * file, because the same part can carry a longer header in another version's
 * file. False for a part cut short, so it's downloaded again.
 */
export function wholePart(bytes: Uint8Array, key: string): boolean {
  if (bytes.length < 30 || u32(bytes, 0) !== 0x04034b50) return false;
  const size = Number(key.split('|').at(-3));
  if (!Number.isFinite(size) || size === 0xffffffff) return true; // Zip64: its size isn't in the key, so trust it.
  return bytes.length >= 30 + u16(bytes, 26) + u16(bytes, 28) + size;
}

/** A part's bytes in a whole file, by key. */
export function partsOf(file: Uint8Array, index = readIndex(file)): Map<string, Uint8Array> | null {
  if (!index) return null;
  return new Map(index.parts.map((p) => [p.key, file.subarray(p.start, p.end)]));
}

/**
 * The bytes to send for a new file when the other side already has `known`
 * (an earlier version's file): its index, and only the parts not in `known`.
 * Null when the file isn't a plain zip.
 */
export function changedParts(file: Uint8Array, known: Set<string>): { index: Uint8Array; parts: [string, Uint8Array][] } | null {
  const index = readIndex(file);
  if (!index) return null;
  const tail = new Uint8Array(index.directory.length + index.end.length);
  tail.set(index.directory);
  tail.set(index.end, index.directory.length);
  return { index: tail, parts: index.parts.filter((p) => !known.has(p.key)).map((p) => [p.key, file.slice(p.start, p.end)]) };
}

/**
 * Puts a file back together from its index, the parts sent, and an earlier
 * version's file for the rest. Null if a part is missing; the caller still
 * checks the result against the file's fingerprint.
 */
export function rebuild(tail: Uint8Array, sent: Map<string, Uint8Array>, earlier: Uint8Array): Uint8Array | null {
  const index = readIndex(tail);
  const have = partsOf(earlier);
  if (!index || !have) return null;
  const bytes: Uint8Array[] = [];
  for (const p of index.parts) {
    const b = sent.get(p.key) ?? have.get(p.key);
    if (!b) return null;
    bytes.push(b);
  }
  return assemble(index, bytes);
}
