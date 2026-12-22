import { strToU8, unzipSync, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readIndex } from '@/lib/docx/parts';
import { keepWordFile, loadWordFile, WORD_CACHE } from './wordFile';

/** The browser's Cache API, in memory. */
class MemoryCache {
  store = new Map<string, { body: Uint8Array; headers: [string, string][] }>();
  async match(req: Request) {
    const e = this.store.get(req.url);
    return e && new Response(e.body as BlobPart, { headers: e.headers });
  }
  async put(req: Request, res: Response) {
    this.store.set(req.url, { body: new Uint8Array(await res.arrayBuffer()), headers: [...res.headers] });
  }
  async delete(req: Request) {
    return this.store.delete(req.url);
  }
  async keys() {
    return [...this.store.keys()].map((u) => new Request(u));
  }
  names(kind: 'index' | 'part') {
    return [...this.store.keys()].map((u) => decodeURIComponent(new URL(u).pathname.slice('/word-parts/'.length))).filter((k) => k.startsWith(`${kind} `));
  }
}

const font = new Uint8Array(100_000).map((_, i) => (i * 7919) % 251);
const paper = (n: number) =>
  zipSync(
    { 'word/document.xml': strToU8(`<w:document>Version ${n}</w:document>`), 'word/fonts/font1.odttf': [font, { level: 0 }] },
    { mtime: new Date('2026-01-01') },
  );
const src = (n: number) => `/projects/p/d/download?version=v${n}`;

let cache: MemoryCache;
beforeEach(() => {
  cache = new MemoryCache();
  // Relative addresses, as in a browser.
  vi.stubGlobal('Request', class extends Request { constructor(u: string, init?: RequestInit) { super(new URL(u, 'http://localhost'), init); } });
  vi.stubGlobal('caches', { open: async (name: string) => (name === WORD_CACHE ? cache : null) });
});
afterEach(() => vi.unstubAllGlobals());

/** Storage, for one file: its download link, then range requests. Records the ranges asked for. */
function storage(file: Uint8Array) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
    if (u.endsWith('&link')) return Response.json({ url: 'https://storage/file' });
    const range = (init?.headers as Record<string, string>).Range;
    asked.push(range);
    if (range.startsWith('bytes=-')) return new Response(file.slice(-Number(range.slice('bytes=-'.length))) as BlobPart, { status: 206 });
    const [from, to] = range.slice('bytes='.length).split('-').map(Number);
    return new Response(file.slice(from, to + 1) as BlobPart, { status: 206 });
  });
  return asked;
}

describe('keeping Word files in the browser', () => {
  it('uses a part kept from another file, even with a longer header there', async () => {
    // Word can save the same font with an extra field in one file and not the other: same part, other length.
    const mtime = new Date('2026-01-01');
    const a = zipSync({ 'word/document.xml': strToU8('<w:document>A</w:document>'), 'word/fonts/font1.odttf': [font, { level: 0, extra: { 0x5455: new Uint8Array(5) } }] }, { mtime });
    const b = zipSync({ 'word/document.xml': strToU8('<w:document>B</w:document>'), 'word/fonts/font1.odttf': [font, { level: 0 }] }, { mtime });
    expect(readIndex(a)!.parts[1].key).toBe(readIndex(b)!.parts[1].key);
    await keepWordFile(new File([a as BlobPart], 'a.docx'), src(1));
    const asked = storage(b);
    const got = await loadWordFile(src(2));
    const text = readIndex(b)!.parts[0];
    expect(asked).toEqual([`bytes=-${64 * 1024}`, `bytes=${text.start}-${text.end - 1}`]); // The index and the text, not the font.
    expect(unzipSync(got)).toEqual(unzipSync(b));
    expect(cache.names('part')).toHaveLength(3); // The font, kept once, and both texts.
  });

  it('keeps only the newest versions, and the parts they use', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    for (let n = 0; n < 22; n++) {
      vi.setSystemTime(Date.parse('2026-12-01') + n * 1000);
      await keepWordFile(new File([paper(n) as BlobPart], 'paper.docx'), src(n));
    }
    vi.useRealTimers();
    const indexes = cache.names('index');
    expect(indexes).toHaveLength(20);
    expect(indexes).not.toContain(`index ${src(0)}`);
    expect(indexes).not.toContain(`index ${src(1)}`);
    expect(indexes).toContain(`index ${src(21)}`);
    // The oldest two versions' text is let go; the font every version shares is kept, once.
    const parts = cache.names('part');
    expect(parts).toHaveLength(21);
    const oldText = readIndex(paper(0))!.parts[0].key;
    expect(parts).not.toContain(`part ${oldText}`);
  });

  it('downloads a part again when the kept one is cut short', async () => {
    const file = paper(1);
    await keepWordFile(new File([file as BlobPart], 'paper.docx'), src(1));
    const text = readIndex(file)!.parts[0];
    const url = new URL(`/word-parts/${encodeURIComponent(`part ${text.key}`)}`, 'http://localhost').href;
    cache.store.get(url)!.body = cache.store.get(url)!.body.slice(0, 10); // A write that didn't finish.

    const asked = storage(file);
    expect(await loadWordFile(src(1))).toEqual(file);
    expect(asked).toEqual([`bytes=${text.start}-${text.end - 1}`]); // Only that part, not the index or the font.
    expect(cache.store.get(url)!.body.length).toBe(text.end - text.start); // And kept whole this time.
  });
});
