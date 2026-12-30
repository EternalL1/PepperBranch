import type { Metadata } from 'next';
import Link from 'next/link';
import { Contact, LegalPage } from '@/components/LegalPage';
import { PRIVACY_UPDATED } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Privacy policy · vDocs',
  description: 'What vDocs collects, why, who can see it, and how to remove it.',
  alternates: { canonical: '/privacy' },
};

/*
 * Written from what the app really does: Supabase holds accounts, projects
 * and files; Google Drive is reached only with the drive.file scope; no
 * analytics, ads or tracking. Keep it in step with the code.
 */
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated={PRIVACY_UPDATED}>
        <p>
          vDocs helps groups write a paper together without overwriting each other. This page explains what we keep about you, why, who can see it,
          and how to remove it. In short: we keep only what the app needs to work, we never sell it, and we show no ads and use no tracking.
        </p>

        <h2>What we collect</h2>
        <h3>Your account</h3>
        <ul>
          <li>Your email address and the name you give. Your password is stored only as a secure hash; nobody can read it, including us.</li>
          <li>When you agreed to our terms and this policy, and which versions they were.</li>
        </ul>
        <h3>What you write and upload</h3>
        <ul>
          <li>Projects, documents, every saved version, drafts, review notes, and the Word and Excel files you upload or that vDocs builds when drafts are merged.</li>
          <li>Who belongs to each project, and invite links.</li>
        </ul>
        <h3>If you connect Google Drive</h3>
        <ul>
          <li>The email address of the Google account you connect.</li>
          <li>A Google sign-in token that lets vDocs reach your Drive while you&apos;re away. It is stored encrypted.</li>
          <li>The IDs of the Google Docs and Sheets that vDocs created for your drafts.</li>
        </ul>
        <h3>Small things your browser keeps</h3>
        <ul>
          <li>Cookies that keep you signed in until 24 hours pass without you using vDocs, and a short-lived cookie (10 minutes) used only while you connect Google Drive.</li>
          <li>Your choice of dark mode, and where you are in the tutorial.</li>
          <li>A copy of the Word files you open, so they open faster next time. It&apos;s removed when you sign out.</li>
          <li>Words you typed in a draft that haven&apos;t been saved yet, say because you&apos;re offline. They&apos;re removed once they&apos;re saved, or when you sign out.</li>
        </ul>
        <p>We don&apos;t use analytics, advertising or tracking tools, and we don&apos;t follow you across other sites.</p>

        <h2>How we use it</h2>
        <p>
          Only to run vDocs for you: to sign you in, show your projects to their members, compare versions, merge drafts, build Word and Excel files, and send
          your drafts to and from Google Docs or Sheets when you ask. We don&apos;t sell your information, use it for ads, or use it to train AI models.
        </p>

        <h2>Google user data</h2>
        <p>
          When you connect Google Drive, vDocs asks Google for one permission only: <em>see, edit, create and delete only the specific Google Drive
          files you use with this app</em> (the <code>drive.file</code> scope). It cannot see any other file in your Drive.
        </p>
        <ul>
          <li>
            <strong>What we access:</strong> the Google Docs and Sheets vDocs creates when you choose <em>Open in Google Docs</em> or <em>Open in Google Sheets</em>, and your Google account&apos;s
            email address.
          </li>
          <li>
            <strong>How we use it:</strong> to create a Google Doc or Sheet from your draft, and to read it back as a Word or Excel file when you choose{' '}
            <em>Update from Google Docs</em> or <em>Update from Google Sheets</em>, or when vDocs checks it for new edits. That&apos;s all.
          </li>
          <li>
            <strong>What we store:</strong> the encrypted sign-in token, the connected email, and the IDs of the Docs and Sheets we created. A draft&apos;s content
            brought back from Google is saved as a new version of your draft, like any other edit.
          </li>
          <li>
            <strong>Sharing:</strong> we don&apos;t share Google user data with anyone, except that what you bring back into a draft is saved in that project
            like anything else you write there. Its members can see it once you send the draft for review or merge it.
          </li>
          <li>
            <strong>Removing it:</strong> choose <em>Disconnect</em> on any draft page. We tell Google to cancel the token and delete what we stored. You can
            also remove vDocs at{' '}
            <a href="https://myaccount.google.com/connections" rel="noreferrer">
              myaccount.google.com/connections
            </a>
            . The Docs and Sheets we created stay in your Drive, and they are yours.
          </li>
        </ul>
        <p>
          vDocs&apos; use and transfer to any other app of information received from Google APIs will adhere to the{' '}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noreferrer">
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements.
        </p>

        <h2>Who can see your work</h2>
        <p>
          Members of a project can see its documents, versions and the drafts sent for review or merged. Until then, only you can see your draft. Anyone with a project&apos;s invite link can join it, so share
          invite links only with your group. We don&apos;t make anything public.
        </p>

        <h2>Services we rely on</h2>
        <ul>
          <li>
            <strong>Supabase</strong> stores accounts, project data and uploaded files, and sends sign-up emails.
          </li>
          <li>
            <strong>Google</strong>, only if you connect Google Drive.
          </li>
          <li>
            <strong>Cloudflare</strong> keeps our backups, and <strong>GitHub</strong> runs the job that makes them each day. Backups are encrypted before
            they are stored, with a key that neither company has.
          </li>
          <li>The company that hosts this website, which keeps short technical logs (such as IP addresses) to run it and keep it secure.</li>
        </ul>
        <p>They process data for us under their own security and privacy terms, and only to provide their service.</p>

        <h2>How we keep it safe</h2>
        <p>
          Everything travels over encrypted connections. The database checks every request, so you can only reach projects you belong to. Google sign-in
          tokens are encrypted before they are stored. No system is perfectly secure, but we keep what we hold to the minimum.
        </p>

        <h2>Keeping and deleting</h2>
        <p>
          We keep your account and work while your account exists, so your group&apos;s history stays complete. To delete your account, open Your profile and choose
          <em> Delete account</em>. That deletes your profile, your sign-in, your Google connection and the drafts you haven&apos;t merged. What you merged into a shared
          project stays in that project&apos;s history, without your name. If you can&apos;t sign in, <Contact label="email us" /> from the address you signed up with.
        </p>
        <p>
          What you delete can stay in our encrypted backups for up to about two months, until those copies are deleted. We use backups only to bring
          vDocs back if something goes wrong.
        </p>

        <h2>Children</h2>
        <p>vDocs is made for students in high school and up. It isn&apos;t meant for children under 13, and we don&apos;t knowingly collect their data.</p>

        <h2>Changes</h2>
        <p>If we change this policy, we&apos;ll update the date at the top, and tell you in the app if the change matters to how your data is used.</p>

        <h2>Contact</h2>
        <p>
          Questions or requests about your data: <Contact />. You can also read our <Link href="/terms">terms of service</Link>.
        </p>
    </LegalPage>
  );
}
