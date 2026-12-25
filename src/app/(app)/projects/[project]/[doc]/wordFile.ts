'use client';

import { assemble, type Part, partsOf, pick, plan, readIndex, wholePart } from '@/lib/docx/parts';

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
 * How many versions' files are kept. Enough for a comparison (main, your
 * draft, where it started) and recent visits; older ones are let go, and
 * with them any part no kept version uses, so storage doesn't keep growing.
 */
const KEEP_VERSIONS = 20;

/** How many documents' first pages are kept, for their cards. */
const KEEP_PAGES = 60;

/** When an index or a first page was kept, so the oldest go first. */
const KEPT_AT = 'x-kept-at';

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
  const range = ranges(src);

  const indexKey = `index ${src}`;
  let tail = await kept(cache, indexKey);
  if (!tail) {
    const got = await range(`bytes=-${TAIL}`);
    if (got.whole) return got.bytes; // A small file comes whole.
    tail = got.bytes;
  }
  const index = readIndex(tail);
  if (!index) throw new Error('The file’s index couldn’t be read.');

  const parts = await getParts(cache, range, index.parts);
  // Only a set version's file never changes; the newest main version's does.
  if (/[?&]version=/.test(src) && !(await cache.match(local(indexKey)))) void keepIndex(cache, indexKey, tail).then(() => prune(cache));
  return assemble(index, parts);
}

/**
 * Just a version's first page, as a small Word file, for its document's card:
 * the text and that page's pictures are downloaded, not its fonts or the rest
 * of its pictures. The page is kept in this browser; what it was cut from isn't.
 */
export async function loadFirstPage(src: string): Promise<Uint8Array> {
  const { cutToFirstPage, firstPagePictures, isText } = await import('@/lib/docx/firstPage');
  if (typeof caches === 'undefined') return cutToFirstPage(await whole(src));
  const cache = await caches.open(WORD_CACHE);
  const pageKey = `page ${src}`;
  const had = await kept(cache, pageKey);
  if (had) return had;

  const range = ranges(src);
  let file: Uint8Array;
  let tail = await kept(cache, `index ${src}`);
  const got = tail ? undefined : await range(`bytes=-${TAIL}`);
  tail ??= got!.bytes;
  if (got?.whole) file = tail;
  else {
    const index = readIndex(tail);
    if (!index) throw new Error('The file’s index couldn’t be read.');
    const text = pick(index, isText);
    const textBytes = await getParts(cache, range, text.parts, false);
    const pictures = firstPagePictures(assemble(text, textBytes));
    const page = pick(index, (name) => isText(name) || pictures.has(name));
    const have = new Map(text.parts.map((p, i) => [p.key, textBytes[i]]));
    const rest = page.parts.filter((p) => !have.has(p.key));
    (await getParts(cache, range, rest, false)).forEach((b, i) => have.set(rest[i].key, b));
    file = assemble(page, page.parts.map((p) => have.get(p.key)!));
  }
  const page = cutToFirstPage(file);
  void keepIndex(cache, pageKey, page).then(() => prunePages(cache));
  return page;
}

type Range = ReturnType<typeof ranges>;

async function kept(cache: Cache, key: string): Promise<Uint8Array | undefined> {
  const res = await cache.match(local(key));
  return res ? new Uint8Array(await res.arrayBuffer()) : undefined;
}

/** The bytes of `parts`, in order: from this browser, or downloaded (and then kept, unless `keep` is false). */
async function getParts(cache: Cache, range: Range, parts: Part[], keep = true): Promise<Uint8Array[]> {
  // A kept part must be whole; one cut short (a write that didn't finish) is downloaded again.
  const have = await Promise.all(
    parts.map(async (p) => {
      const b = await kept(cache, `part ${p.key}`);
      if (b && wholePart(b, p.key)) return b;
      if (b) void cache.delete(local(`part ${p.key}`));
      return undefined;
    }),
  );
  // From here to the downloads starting, no waiting: so another file sees these parts as pending.
  const bytes: (Uint8Array | Promise<Uint8Array>)[] = have.map((b, i) => b ?? pending.get(parts[i].key) ?? new Uint8Array(0));
  const missing = parts.filter((p, i) => !have[i] && !pending.has(p.key));
  const runs = plan(missing);
  for (const run of runs) {
    const got = range(`bytes=${run.from}-${run.to - 1}`).then((got) => {
      if (got.whole || got.bytes.length !== run.to - run.from) throw new Error('Storage sent a different range.');
      return got.bytes;
    });
    for (const p of run.parts) {
      const part = got.then((all) => all.slice(p.start - run.from, p.end - run.from));
      pending.set(p.key, part);
      bytes[parts.indexOf(p)] = part;
      part.then(
        (b) => {
          if (!keep) return pending.delete(p.key);
          // Full storage: just don't keep it.
          void cache.put(local(`part ${p.key}`), new Response(b as BlobPart)).catch(() => {}).finally(() => pending.delete(p.key));
        },
        () => pending.delete(p.key),
      );
    }
  }
  return Promise.all(bytes);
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
    await Promise.all(
      [...parts].map(async ([key, bytes]) => {
        if (!(await cache.match(local(`part ${key}`)))) await cache.put(local(`part ${key}`), new Response(bytes as BlobPart));
      }),
    );
    // Then its index, under the version it's about to be (`src`): exactly the tail storage would
    // send. Last, so a kept index means its parts were kept too (or it's a missing part, fetched again).
    if (src && /[?&]version=/.test(src)) {
      await keepIndex(cache, `index ${src}`, bytes.slice(-TAIL));
      await prune(cache);
    }
  } catch {
    // Full storage, or not a plain zip: the next page downloads the parts as usual.
  }
}

function keepIndex(cache: Cache, key: string, tail: Uint8Array) {
  return cache.put(local(key), new Response(tail as BlobPart, { headers: { [KEPT_AT]: String(Date.now()) } })).catch(() => {});
}

/**
 * Keeps only the newest KEEP_VERSIONS versions' indexes, and the parts they
 * use. Parts being downloaded right now stay too. Never fails.
 */
async function prune(cache: Cache): Promise<void> {
  try {
    const keys = await cache.keys();
    const isIndex = (r: Request) => new URL(r.url).pathname.startsWith(`/word-parts/${encodeURIComponent('index ')}`);
    const indexes = await Promise.all(
      keys.filter(isIndex).map(async (req) => {
        const res = await cache.match(req);
        return { req, at: Number(res?.headers.get(KEPT_AT) ?? 0), tail: res ? new Uint8Array(await res.arrayBuffer()) : null };
      }),
    );
    if (indexes.length <= KEEP_VERSIONS) return;
    indexes.sort((a, b) => b.at - a.at);
    const kept = indexes.slice(0, KEEP_VERSIONS);
    await Promise.all(indexes.slice(KEEP_VERSIONS).map((i) => cache.delete(i.req)));
    const used = new Set(pending.keys());
    for (const i of kept) for (const p of (i.tail && readIndex(i.tail)?.parts) || []) used.add(p.key);
    const partPrefix = `/word-parts/${encodeURIComponent('part ')}`;
    await Promise.all(
      keys
        .filter((r) => new URL(r.url).pathname.startsWith(partPrefix))
        .filter((r) => !used.has(decodeURIComponent(new URL(r.url).pathname.slice(partPrefix.length))))
        .map((r) => cache.delete(r)),
    );
  } catch {
    // Pruning only saves space; next time.
  }
}

/** Keeps only the newest KEEP_PAGES first pages. Never fails. */
async function prunePages(cache: Cache): Promise<void> {
  try {
    const prefix = `/word-parts/${encodeURIComponent('page ')}`;
    const pages = (await cache.keys()).filter((r) => new URL(r.url).pathname.startsWith(prefix));
    if (pages.length <= KEEP_PAGES) return;
    const aged = await Promise.all(pages.map(async (req) => ({ req, at: Number((await cache.match(req))?.headers.get(KEPT_AT) ?? 0) })));
    aged.sort((a, b) => b.at - a.at);
    await Promise.all(aged.slice(KEEP_PAGES).map((p) => cache.delete(p.req)));
  } catch {
    // Pruning only saves space; next time.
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
