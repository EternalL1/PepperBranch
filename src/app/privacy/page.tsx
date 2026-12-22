import type { Metadata } from 'next';
import Link from 'next/link';
import { Orchid } from '@/components/Orchid';

export const metadata: Metadata = {
  title: 'Privacy policy · PepperBranch',
  description: 'What PepperBranch collects, why, who can see it, and how to remove it.',
};

const UPDATED = 'December 22, 2026';

/*
 * Written from what the app really does: Supabase holds accounts, projects
 * and files; Google Drive is reached only with the drive.file scope; no
 * analytics, ads or tracking. Keep it in step with the code.
 */
export default function PrivacyPage() {
  const contact = process.env.CONTACT_EMAIL;
  return (
    <div data-page-theme="light" className="contents">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-6 pt-8">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight text-ink no-underline">
          <Orchid size={20} /> PepperBranch
        </Link>
      </header>

      <main
        className="mx-auto max-w-3xl px-6 pt-10 pb-20 text-[16px] leading-relaxed text-ink
          [&_a]:text-accent [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight
          [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:font-semibold [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6"
      >
        <h1 className="text-4xl font-semibold tracking-tight">Privacy policy</h1>
        <p className="text-muted">Last updated {UPDATED}</p>

        <p>
          PepperBranch helps groups write a paper together without overwriting each other. This page explains what we keep about you, why, who can see it,
          and how to remove it. In short: we keep only what the app needs to work, we never sell it, and we show no ads and use no tracking.
        </p>

        <h2>What we collect</h2>
        <h3>Your account</h3>
        <ul>
          <li>Your email address and the name you give. Your password is stored only as a secure hash; nobody can read it, including us.</li>
        </ul>
        <h3>What you write and upload</h3>
        <ul>
          <li>Projects, documents, every saved version, drafts, review notes, and the Word files you upload or that PepperBranch builds when drafts are merged.</li>
          <li>Who belongs to each project, and invite links.</li>
        </ul>
        <h3>If you connect Google Drive</h3>
        <ul>
          <li>The email address of the Google account you connect.</li>
          <li>A Google sign-in token that lets PepperBranch reach your Drive while you&apos;re away. It is stored encrypted.</li>
          <li>The IDs of the Google Docs that PepperBranch created for your drafts.</li>
        </ul>
        <h3>Small things your browser keeps</h3>
        <ul>
          <li>Cookies that keep you signed in, and a short-lived cookie (10 minutes) used only while you connect Google Drive.</li>
          <li>Your choices of dark mode and of the Split or Unified changes view, saved in your browser only.</li>
        </ul>
        <p>We don&apos;t use analytics, advertising or tracking tools, and we don&apos;t follow you across other sites.</p>

        <h2>How we use it</h2>
        <p>
          Only to run PepperBranch for you: to sign you in, show your projects to their members, compare versions, merge drafts, build Word files, and send
          your drafts to and from Google Docs when you ask. We don&apos;t sell your information, use it for ads, or use it to train AI models.
        </p>

        <h2>Google user data</h2>
        <p>
          When you connect Google Drive, PepperBranch asks Google for one permission only: <em>see, edit, create and delete only the specific Google Drive
          files you use with this app</em> (the <code>drive.file</code> scope). It cannot see any other file in your Drive.
        </p>
        <ul>
          <li>
            <strong>What we access:</strong> the Google Docs PepperBranch creates when you choose <em>Open in Google Docs</em>, and your Google account&apos;s
            email address.
          </li>
          <li>
            <strong>How we use it:</strong> to create a Google Doc from your draft, and to read it back as a Word file when you choose{' '}
            <em>Update from Google Docs</em> or when PepperBranch checks it for new edits. That&apos;s all.
          </li>
          <li>
            <strong>What we store:</strong> the encrypted sign-in token, the connected email, and the IDs of the Docs we created. A draft&apos;s content
            brought back from Google Docs is saved as a new version of your draft, like any other edit.
          </li>
          <li>
            <strong>Sharing:</strong> we don&apos;t share Google user data with anyone, except that what you bring back into a draft is visible to that
            project&apos;s members, as all your project work is.
          </li>
          <li>
            <strong>Removing it:</strong> choose <em>Disconnect</em> on any draft page. We tell Google to cancel the token and delete what we stored. You can
            also remove PepperBranch at{' '}
            <a href="https://myaccount.google.com/connections" rel="noreferrer">
              myaccount.google.com/connections
            </a>
            . The Docs we created stay in your Drive, and they are yours.
          </li>
        </ul>
        <p>
          PepperBranch&apos;s use and transfer to any other app of information received from Google APIs will adhere to the{' '}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noreferrer">
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements.
        </p>

        <h2>Who can see your work</h2>
        <p>
          Members of a project can see its documents, versions and the drafts sent for review. Anyone with a project&apos;s invite link can join it, so share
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
          We keep your account and work while your account exists, so your group&apos;s history stays complete. To delete your account and the data tied to
          it, {contact ? <a href={`mailto:${contact}`}>email us</a> : 'contact us'} from the address you signed up with. Versions you saved in a shared
          project are part of that project&apos;s history; ask us and we&apos;ll remove your name from them.
        </p>

        <h2>Children</h2>
        <p>PepperBranch is made for students in high school and up. It isn&apos;t meant for children under 13, and we don&apos;t knowingly collect their data.</p>

        <h2>Changes</h2>
        <p>If we change this policy, we&apos;ll update the date at the top, and tell you in the app if the change matters to how your data is used.</p>

        <h2>Contact</h2>
        <p>
          Questions or requests about your data:{' '}
          {contact ? <a href={`mailto:${contact}`}>{contact}</a> : 'use the contact address on this site.'}
        </p>
      </main>
    </div>
  );
}
