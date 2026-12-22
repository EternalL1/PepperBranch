'use client';

import { changedParts } from '@/lib/docx/parts';
import { knownParts } from '../../wordFile';

/** A server action takes at most 1 MB: past this, the whole file goes to storage instead. */
const MAX_SENT = 900 * 1024;

/**
 * For uploading `file` as the next version after `from` (`src` is that
 * version's download address): just the parts that differ from it, its
 * index, and the whole file's SHA-256, so the server can put it back
 * together exactly, and how much that is. Null when that's not possible or not smaller.
 */
export async function changedFile(file: File, src: string, from: string, version: string): Promise<{ form: FormData; size: number } | null> {
  try {
    const [bytes, known] = await Promise.all([file.arrayBuffer().then((b) => new Uint8Array(b)), knownParts(src)]);
    if (!known) return null;
    const changed = changedParts(bytes, known);
    const size = changed ? changed.index.length + changed.parts.reduce((n, [, b]) => n + b.length, 0) : Infinity;
    if (!changed || size > MAX_SENT) return null;
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const form = new FormData();
    form.set('name', file.name);
    form.set('from', from);
    form.set('hash', hash);
    form.set('version', version);
    form.set('index', new Blob([changed.index as BlobPart]));
    for (const [key, part] of changed.parts) {
      form.append('key', key);
      form.append('part', new Blob([part as BlobPart]));
    }
    return { form, size };
  } catch {
    return null;
  }
}
