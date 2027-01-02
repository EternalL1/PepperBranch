import Link from 'next/link';
import { GuidePage, guideMetadata } from '../GuidePage';

export const metadata = guideMetadata('group-paper');

export default function GroupPaper() {
  return (
    <GuidePage
      slug="group-paper"
      answer="Keep one main document, and agree on how changes get into it. Either everyone edits it live in Google Docs or Word, or each person works in their own copy and the changes are merged. Avoid emailing copies around with no plan for merging them: that is how work gets lost."
      sources={[
        ['Google: Suggest edits in Google Docs', 'https://support.google.com/docs/answer/6033474'],
        ['Google: Find what’s changed in a file', 'https://support.google.com/docs/answer/190843'],
        ['Microsoft: Document collaboration and co-authoring', 'https://support.microsoft.com/en-us/sharepoint/get-started-with-sharepoint/document-collaboration-and-co-authoring'],
        ['Microsoft: View previous versions of Office files', 'https://support.microsoft.com/en-us/office/collab-files/view-previous-versions-of-office-files'],
      ]}
    >
      <h2>Why group papers get overwritten</h2>
      <ul>
        <li>Copies are emailed around, and someone edits an old one. Whoever pastes last wins.</li>
        <li>Everyone types in one shared document, and a paragraph changes without its writer knowing.</li>
        <li>Nobody can tell which file is the real one: “final”, “final 2” or “final revised”.</li>
      </ul>

      <h2>Google Docs, Word or vDocs: how they compare</h2>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Google Docs, Word and vDocs compared">
        <table>
          <thead>
            <tr>
              <td className="border-t-0!" />
              <th scope="col">Google Docs</th>
              <th scope="col">Word</th>
              <th scope="col">vDocs</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">How you work</th>
              <td>Everyone types in one document, live</td>
              <td>Live too, if the .docx is kept in OneDrive or SharePoint</td>
              <td>Each person edits a private draft, then merges it</td>
            </tr>
            <tr>
              <th scope="row">Checking a change before it goes in</th>
              <td>Yes, if the writer uses Suggesting mode</td>
              <td>Yes, if Track Changes is on</td>
              <td>Yes, every draft is compared with the main document first</td>
            </tr>
            <tr>
              <th scope="row">Two people change the same paragraph</th>
              <td>Both edits land in the live text</td>
              <td>Live: both edits land in the text. Separate copies: you combine them by hand</td>
              <td>vDocs shows both, and you keep one or combine them</td>
            </tr>
            <tr>
              <th scope="row">Going back to an old version</th>
              <td>Version history</td>
              <td>Version history, for files in OneDrive or SharePoint</td>
              <td>History, with who changed what in each version</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>Which one to pick</h2>
      <ul>
        <li>
          <strong>Google Docs</strong> if you write at the same time, talk while you do it, and don’t need a strict Word format.
        </li>
        <li>
          <strong>Word with OneDrive</strong> if everyone has Word and your school’s template must stay exact.
        </li>
        <li>
          <strong>vDocs</strong> if people work at different times, some in Word and some in Google Docs, and nothing should reach the paper until it’s checked.
        </li>
      </ul>

      <h2>Rules that help in any tool</h2>
      <ol>
        <li>Name one document as the main one, and keep one person in charge of it.</li>
        <li>Give each section one writer. Others suggest changes to it.</li>
        <li>Merge small changes often. A week of edits is much harder to combine than a day of them.</li>
        <li>Agree on headings, citation style and file format before anyone starts.</li>
        <li>Save a named version before every big change and before you submit.</li>
      </ol>

      <h2>How to do it in vDocs</h2>
      <ol>
        <li>Create a project, upload the paper and send your group the invite link.</li>
        <li>Each member starts a draft. Only they can see and change it.</li>
        <li>They edit it in Word or Google Docs and bring it back.</li>
        <li>vDocs shows what changed. The draft is merged, or the project’s owner reviews it first.</li>
      </ol>
      <p>
        vDocs is free. <Link href="/get-started">Start a project</Link>, or read <Link href="/guides/what-is-vdocs">what vDocs is</Link>.
      </p>
    </GuidePage>
  );
}
