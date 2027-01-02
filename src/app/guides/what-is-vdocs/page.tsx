import Link from 'next/link';
import { GuidePage, guideMetadata } from '../GuidePage';

export const metadata = guideMetadata('what-is-vdocs');

export default function WhatIsVdocs() {
  return (
    <GuidePage
      slug="what-is-vdocs"
      answer="vDocs is a free web app for writing group papers together, like GitHub but for documents. Each person edits their own private draft in Word, Excel, Google Docs or Google Sheets, and vDocs brings the changes together into one shared document."
    >
      <h2>Who is vDocs for?</h2>
      <p>Students writing a thesis, research paper or report as a group, and any small group that shares documents. You don’t need to know Git.</p>

      <h2>How does vDocs work?</h2>
      <ol>
        <li>Someone creates a project, uploads the paper and sends the group an invite link.</li>
        <li>Each member starts a private draft: a copy of the main document that only they can change.</li>
        <li>They edit it in Word or Google Docs, and bring it back.</li>
        <li>vDocs shows what changed, and the draft is merged into the main document.</li>
      </ol>

      <h2>Is vDocs free?</h2>
      <p>Yes. You sign up with an email address, and there are no ads. Each project can hold 50 MB of files.</p>

      <h2>What happens when two people change the same paragraph?</h2>
      <p>vDocs shows both versions side by side. You keep yours, keep theirs, or combine both. Changes to different paragraphs are merged on their own.</p>

      <h2>Can I keep using Word or Google Docs?</h2>
      <p>Yes. Download your draft, edit it in Word and upload it again, or connect Google Drive and open the draft in Google Docs. You can also type plain text drafts in vDocs itself.</p>

      <h2>Which files does vDocs accept?</h2>
      <p>Word (.docx) and Excel (.xlsx) up to 10 MB, Markdown (.md) and plain text (.txt).</p>

      <h2>How is vDocs different from Google Docs?</h2>
      <p>
        In Google Docs, everyone changes the same document live. In vDocs, nothing reaches the main document until it’s merged. They also work together: you can write your vDocs draft in Google
        Docs. See <Link href="/guides/group-paper">how they compare</Link>.
      </p>

      <h2>Who can see my documents?</h2>
      <p>
        Only the members of your project, and your draft stays yours alone until you submit or merge it. vDocs doesn’t sell your information or use it to train AI models. The{' '}
        <Link href="/privacy">privacy policy</Link> has the details.
      </p>

      <h2>What can’t vDocs do?</h2>
      <ul>
        <li>People can’t type in the same document at the same time. For that, use Google Docs.</li>
        <li>Two people’s edits to the same spreadsheet can’t be combined yet. The second person starts again from the newest version.</li>
      </ul>
      <p>vDocs isn’t made by or affiliated with Google, Microsoft or GitHub.</p>
      <p>
        <Link href="/get-started">Start a project</Link>
      </p>
    </GuidePage>
  );
}
