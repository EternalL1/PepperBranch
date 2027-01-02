import Link from 'next/link';
import { GuidePage, guideMetadata } from '../GuidePage';

export const metadata = guideMetadata('version-control-for-word');

export default function VersionControlForWord() {
  return (
    <GuidePage
      slug="version-control-for-word"
      answer="Keep the file in OneDrive or SharePoint and Word saves earlier versions you can restore. If several people work in separate copies and you need to see and merge each person’s changes, use a tool built for that, such as vDocs. Git can store Word files but can’t show what changed inside them by default."
      sources={[
        ['Microsoft: View previous versions of Office files', 'https://support.microsoft.com/en-us/office/collab-files/view-previous-versions-of-office-files'],
        ['Google: Find what’s changed in a file', 'https://support.google.com/docs/answer/190843'],
        ['Git: gitattributes, on comparing binary files', 'https://git-scm.com/docs/gitattributes'],
      ]}
    >
      <h2>What version control means for a document</h2>
      <p>Version control keeps every saved version of a file, with who changed it and when, so you can compare versions, go back, and bring separate work together. Programmers use it for code. A paper needs the same three things.</p>

      <h2>Why Git is a poor fit for Word files</h2>
      <p>
        Git compares files line by line, which works for plain text. A .docx is a zipped package, so Git treats it as one block: it can tell you the file changed, but not which
        sentence. It can’t merge two people’s edits to it either. You can add converters to show the differences, but everyone in the group would need to set them up and learn Git.
      </p>

      <h2>Option 1: Version history in Word</h2>
      <p>
        If the file is in OneDrive or SharePoint, choose <strong>File</strong>, then <strong>Info</strong>, then <strong>Version History</strong> to open or restore an earlier version. With a
        personal Microsoft account you can get back the last 25 versions. It’s enough for one writer, or a group editing one live file.
      </p>

      <h2>Option 2: Version history in Google Docs</h2>
      <p>
        Choose <strong>File</strong>, <strong>Version history</strong>, then <strong>See version history</strong>. You can name up to 40 versions of a document, such as “Sent to adviser”. It follows one shared
        document, so it doesn’t help with copies edited apart from it.
      </p>

      <h2>Option 3: vDocs</h2>
      <p>vDocs takes Git’s ideas and leaves out its commands:</p>
      <ul>
        <li>
          <strong>A private draft</strong> for each person (Git calls it a branch).
        </li>
        <li>
          <strong>A review</strong> that shows what changed, paragraph by paragraph (a pull request).
        </li>
        <li>
          <strong>A merge</strong> that asks you only when two people changed the same paragraph (a merge conflict).
        </li>
        <li>
          <strong>A history</strong> of every version, which you can bring back (the commit log).
        </li>
      </ul>
      <p>
        You keep writing in Word or Google Docs. It’s free: <Link href="/get-started">start a project</Link>.
      </p>
    </GuidePage>
  );
}
