import type { Metadata } from 'next';
import Link from 'next/link';
import { Contact, LegalPage } from '@/components/LegalPage';
import { TERMS_UPDATED } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Terms of service · vDocs',
  description: 'The rules for using vDocs: your account, your writing, and what we promise.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service" updated={TERMS_UPDATED}>
      <p>
        These terms are the agreement between you and vDocs when you use the app. By creating an account or using vDocs, you agree to them.
        Please read them with our <Link href="/privacy">privacy policy</Link>, which explains what we keep about you.
      </p>

      <h2>Who can use vDocs</h2>
      <p>
        You must be at least 13 years old. If you&apos;re under the age of adulthood where you live, a parent or guardian must agree to these terms too. If
        you use vDocs for a school or another group, its own rules apply to you as well.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give a real email address, and keep your password to yourself. You&apos;re responsible for what happens under your account.</li>
        <li>Tell us right away if you think someone else got into it.</li>
      </ul>

      <h2>Your writing stays yours</h2>
      <p>
        You own what you write and upload. To run the app, you give vDocs permission to store it, copy it, compare and merge its versions, turn it
        into Word and Excel files, Google Docs and Google Sheets, and show it to the members of the project it belongs to. This permission covers only running vDocs for
        you and your group, and it ends when the content is deleted.
      </p>
      <p>
        When you save a version or merge a draft in a shared project, it becomes part of that project&apos;s history, and the other members can keep
        seeing and building on it.
      </p>

      <h2>Projects and members</h2>
      <ul>
        <li>Whoever creates a project is its owner and decides how changes get merged. Members can see the project&apos;s documents and history.</li>
        <li>Anyone with a project&apos;s invite link can join it. Share invite links only with your group.</li>
        <li>Disagreements inside a group, such as about who wrote what or what gets merged, are for the group to settle.</li>
      </ul>

      <h2>Use it fairly</h2>
      <p>Don&apos;t use vDocs to:</p>
      <ul>
        <li>break the law, or upload anything you don&apos;t have the right to share;</li>
        <li>harass, threaten or deceive other people;</li>
        <li>upload malware, or try to break into accounts, projects or our systems;</li>
        <li>overload the service, or use bots to collect private pages or other people&apos;s work. Search engines and AI tools may read our public pages.</li>
      </ul>
      <p>
        vDocs shows who wrote each change, but following your school&apos;s rules on group work, citation and academic honesty is up to you.
      </p>

      <h2>Google Drive and other services</h2>
      <p>
        If you connect Google Drive, your use of Google Docs and Sheets is also under Google&apos;s own terms. You can disconnect at any time. vDocs isn&apos;t
        made by or affiliated with Google or Microsoft.
      </p>

      <h2>Keep your own copies</h2>
      <p>
        We work to keep your work safe, but vDocs is a young service. Download important documents from time to time, especially before
        a deadline.
      </p>

      <h2>The service as it is</h2>
      <p>
        vDocs is provided &quot;as is&quot; and &quot;as available&quot;. We may change, pause or stop features, and we can&apos;t promise it will
        always be available or free of mistakes, including in how it compares or merges text. Check the final version of your work before you hand it in.
      </p>
      <p>
        As far as the law allows, vDocs and the people behind it aren&apos;t responsible for indirect losses, such as a missed deadline, a lower
        grade or lost data. Nothing in these terms takes away rights the law gives you that can&apos;t be waived.
      </p>

      <h2>Ending your use</h2>
      <p>
        You can stop using vDocs at any time, and delete your account in Your profile, or <Contact label="email us" /> if you can&apos;t sign in. We may suspend or close an account
        that breaks these terms or puts others at risk, and we&apos;ll tell you why when we can.
      </p>

      <h2>Changes to these terms</h2>
      <p>
        If we change these terms, we&apos;ll update the date at the top, and tell you in the app before a change that matters takes effect. If you keep
        using vDocs after that, the new terms apply.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about these terms: <Contact />.
      </p>
    </LegalPage>
  );
}
