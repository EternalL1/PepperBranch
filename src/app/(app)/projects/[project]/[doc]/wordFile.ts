'use client';

import { assemble, partsOf, plan, readIndex } from '@/lib/docx/parts';

/**
 * Where a version's Word file's parts are kept in this browser between visits.
 * Cleared on sign-out (ForgetWordFiles), because lab computers are shared.
 */
export const WORD_CACHE = 'vdocs-word-parts-v1';

/** Parts being downloaded right now, by key: two versions open at once share their fonts' download. */
const pending = new Map<string, Promise<Uint8Array>>();

/** The last bytes of a file, where its zip index is. 64 KB holds the index of any ordinary paper. */
const TAIL = 64 * 1024;

/**
 * A version's Word file, downloading only the parts (fonts, pictures, text)
 * this browser doesn't already have from another version. `src` is the
 * download route for one version; a version's file never changes. If the
 * file can't be read in parts, the whole file is downloaded instead.
 */
export async function loadWordFile(src: string): Promise<Uint8Array> {
  if (typeof caches === 'undefined') return whole(src);
  try {
    return await inParts(src);
  } catch (e) {
    console.warn('Downloading the whole Word file instead of its parts:', e);
    return whole(src);
  }
}

async function whole(src: string): Promise<Uint8Array> {
  const res = await fetch(src);
  if (!res.ok) throw new Error(`${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

async function inParts(src: string): Promise<Uint8Array> {
  const cache = await caches.open(WORD_CACHE);
  const keep = (key: string, bytes: Uint8Array) => cache.put(local(key), new Response(bytes as BlobPart)).catch(() => {}); // Full storage: just don't keep it.
  const kept = async (key: string) => {
    const res = await cache.match(local(key));
    return res ? new Uint8Array(await res.arrayBuffer()) : undefined;
  };

  const range = ranges(src);

  const indexKey = `index ${src}`;
  let tail = await kept(indexKey);
  if (!tail) {
    const got = await range(`bytes=-${TAIL}`);
    if (got.whole) return got.bytes; // A small file comes whole.
    tail = got.bytes;
  }
  const index = readIndex(tail);
  if (!index) throw new Error('The file’s index couldn’t be read.');

  const have = await Promise.all(index.parts.map((p) => kept(`part ${p.key}`)));
  // From here to the downloads starting, no waiting: so another file sees these parts as pending.
  const bytes: (Uint8Array | Promise<Uint8Array>)[] = have.map((b, i) => b ?? pending.get(index.parts[i].key) ?? new Uint8Array(0));
  const missing = index.parts.filter((p, i) => !have[i] && !pending.has(p.key));
  const runs = plan(missing);
  for (const run of runs) {
    const got = range(`bytes=${run.from}-${run.to - 1}`).then((got) => {
      if (got.whole || got.bytes.length !== run.to - run.from) throw new Error('Storage sent a different range.');
      return got.bytes;
    });
    for (const p of run.parts) {
      const part = got.then((all) => all.slice(p.start - run.from, p.end - run.from));
      pending.set(p.key, part);
      bytes[index.parts.indexOf(p)] = part;
      part.then(
        (b) => void keep(`part ${p.key}`, b).finally(() => pending.delete(p.key)),
        () => pending.delete(p.key),
      );
    }
  }
  const parts = await Promise.all(bytes);
  // Only a set version's file never changes; the newest main version's does.
  if (/[?&]version=/.test(src)) void keep(indexKey, tail);
  return assemble(index, parts);
}

/**
 * The parts of a version's Word file, by key: from this browser's cache, else
 * from the file's index. For an upload, which then sends only the other parts.
 * Null if they can't be had.
 */
export async function knownParts(src: string): Promise<Set<string> | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const res = await (await caches.open(WORD_CACHE)).match(local(`index ${src}`));
    let tail = res ? new Uint8Array(await res.arrayBuffer()) : undefined;
    if (!tail) {
      const got = await ranges(src)(`bytes=-${TAIL}`);
      tail = got.bytes;
    }
    const index = readIndex(tail);
    return index && new Set(index.parts.map((p) => p.key));
  } catch {
    return null;
  }
}

/**
 * Keeps the parts of a Word file you're uploading, so the page that opens
 * next (your changes, the new document) doesn't download them back. Given
 * the version it will be (`src`), its index too, so nothing comes from
 * storage. Never fails: it only saves time.
 */
export async function keepWordFile(file: File, src?: string): Promise<void> {
  try {
    if (typeof caches === 'undefined' || !/\.docx$/i.test(file.name)) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const parts = partsOf(bytes);
    if (!parts) return;
    const cache = await caches.open(WORD_CACHE);
    // Its index too, under the version it's about to be (`src`): exactly the tail storage would send.
    if (src && /[?&]version=/.test(src)) await cache.put(local(`index ${src}`), new Response(bytes.slice(-TAIL) as BlobPart));
    await Promise.all(
      [...parts].map(async ([key, bytes]) => {
        if (!(await cache.match(local(`part ${key}`)))) await cache.put(local(`part ${key}`), new Response(bytes as BlobPart));
      }),
    );
  } catch {
    // Full storage, or not a plain zip: the next page downloads the parts as usual.
  }
}

/** Range requests for one file, all through one storage link (it lasts a few minutes). */
function ranges(src: string) {
  let link: Promise<string> | undefined;
  return async (spec: string) => {
    link ??= fetch(`${src}${src.includes('?') ? '&' : '?'}link`).then(async (res) => {
      if (!res.ok) throw new Error(`${res.status}`);
      return ((await res.json()) as { url: string }).url;
    });
    const res = await fetch(await link, { headers: { Range: spec } });
    if (!res.ok) throw new Error(`${res.status}`);
    return { whole: res.status === 200, bytes: new Uint8Array(await res.arrayBuffer()) };
  };
}

/** Cache keys are requests: an address on this site that's never fetched. */
const local = (key: string) => new Request(`/word-parts/${encodeURIComponent(key)}`);
