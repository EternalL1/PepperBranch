import Link from 'next/link';
import { GuidePage, guideMetadata } from '../GuidePage';

export const metadata = guideMetadata('merge-word-documents');

export default function MergeWordDocuments() {
  return (
    <GuidePage
      slug="merge-word-documents"
      answer="For two copies, open Word and use Review, Compare, Combine. It makes one document with the differences marked, and you accept or reject each one. For more copies, combine them one at a time, or use vDocs, which merges each person’s copy into the main document paragraph by paragraph."
      sources={[
        ['Microsoft: Combine document revisions', 'https://support.microsoft.com/en-us/office/combine-document-revisions-f8f07f09-4461-4376-b041-89ad67412cfe'],
      ]}
    >
      <h2>Before you start</h2>
      <ul>
        <li>Find the original: the file everyone started from. Merging works by comparing each copy with it.</li>
        <li>Keep an untouched backup of every copy.</li>
        <li>Check that they really are copies of one document. To join different chapters into one file, you only need to put them one after another.</li>
      </ul>

      <h2>Option 1: Combine two copies in Word</h2>
      <ol>
        <li>In the Word desktop app, open one of the copies.</li>
        <li>
          On the <strong>Review</strong> tab, choose <strong>Compare</strong>, then <strong>Combine</strong>.
        </li>
        <li>
          Under <strong>Original document</strong>, pick the original. Under <strong>Revised document</strong>, pick a copy.
        </li>
        <li>
          Choose <strong>More</strong>, and show changes in a <strong>New document</strong>, so your files stay as they are.
        </li>
        <li>Go through the marked changes and accept or reject each one, then save.</li>
        <li>For a third copy, do it again with the document you just saved and the next copy.</li>
      </ol>
      <p>This works well for two or three copies. With more, the same paragraph can be marked up several times, and it gets hard to tell whose words are whose.</p>

      <h2>Option 2: Merge everyone’s copies in vDocs</h2>
      <ol>
        <li>Create a project and upload the original as the main document.</li>
        <li>Send the group the invite link. Each person starts a draft and uploads their own copy to it.</li>
        <li>vDocs compares each draft with the main document and shows what changed.</li>
        <li>Merge the drafts one by one. Changes to different paragraphs combine on their own.</li>
        <li>If two people changed the same paragraph, vDocs shows both. Keep one, or combine them.</li>
        <li>Download the finished paper as a Word file.</li>
      </ol>
      <p>
        vDocs is free, and takes Word files up to 10 MB. <Link href="/get-started">Start a project</Link>.
      </p>

      <h2>How to avoid this next time</h2>
      <p>
        The trouble starts when copies are sent around. Keep one main document and bring changes in often:{' '}
        <Link href="/guides/group-paper">how to write a group paper without overwriting each other</Link>.
      </p>
    </GuidePage>
  );
}
