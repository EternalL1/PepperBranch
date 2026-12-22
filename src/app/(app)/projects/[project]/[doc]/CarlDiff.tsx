import { diffDocs } from '@/lib/versioning/diff';
import type { Block } from '@/lib/versioning/types';
import { DocDiff } from './DocDiff';

const block = (id: string, type: Block['type'], text: string): Block => ({ id, type, runs: [{ text }], ...(type === 'heading' ? { level: 1 as const } : {}) });
const doc = (results: string) => [block('m-h', 'heading', 'Methodology'), block('m', 'paragraph', 'We surveyed 120 students.'), block('r-h', 'heading', 'Results'), block('r', 'paragraph', results)];
const diff = diffDocs(doc('Results go here.'), doc('Most groups had lost work before.'));

/** Carl's draft of the results, side by side with where it started. Shared by Submit for review and the owner's review. */
export function CarlDiff({ yours, locked = false }: { yours: boolean; locked?: boolean }) {
  return (
    <DocDiff
      diff={diff}
      before={{ title: 'Before', meta: yours ? 'The version your draft started from' : 'The version Carl started from' }}
      after={{ title: yours ? 'Your draft' : 'Carl’s draft', meta: 'Add the first results, today, 3:40 PM' }}
      locked={locked}
    />
  );
}
