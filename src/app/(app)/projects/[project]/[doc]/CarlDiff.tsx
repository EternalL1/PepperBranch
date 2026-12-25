import { practiceFile, practiceText } from '@/lib/demo';
import { diffDocs } from '@/lib/versioning/diff';
import { DocDiff } from './DocDiff';

const before = practiceText('v2');
const after = practiceText('carl');
const diff = diffDocs(before, after);

/** Carl's draft of the expected results, side by side with where it started. Shared by Submit for review and the owner's review. */
export function CarlDiff({ yours, locked = false }: { yours: boolean; locked?: boolean }) {
  return (
    <DocDiff
      diff={diff}
      before={{ title: 'Before', meta: yours ? 'The version your draft started from' : 'The version Carl started from' }}
      after={{ title: yours ? 'Your draft' : 'Carl’s draft', meta: 'Add the expected results, today, 3:40 PM' }}
      locked={locked}
      files={{ before: { src: practiceFile('v2'), doc: before }, after: { src: practiceFile('carl'), doc: after } }}
    />
  );
}
