import Link from 'next/link';
import { Orchid } from '@/components/Orchid';

/** Readable text, shared with the guides (app/guides). */
export const PROSE = `mx-auto max-w-3xl px-6 pt-10 pb-20 text-[16px] leading-relaxed text-ink
  [&_a]:text-accent [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight
  [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:font-semibold [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6`;

/** The privacy policy and terms: a light page with the logo, a title, its date, and readable prose. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div data-page-theme="light" className="contents">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-6 pt-8">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight text-ink no-underline">
          <Orchid size={20} /> vDocs
        </Link>
        <nav className="flex gap-4 text-sm">
          <Link href="/privacy" className="text-muted no-underline hover:text-ink">
            Privacy
          </Link>
          <Link href="/terms" className="text-muted no-underline hover:text-ink">
            Terms
          </Link>
        </nav>
      </header>
      <main className={PROSE}>
        <h1 className="text-4xl font-semibold tracking-tight">{title}</h1>
        <p className="text-muted">Last updated {updated}</p>
        {children}
      </main>
    </div>
  );
}

/** The contact address from CONTACT_EMAIL, as a link, or plain words when it isn't set. */
export function Contact({ label }: { label?: string }) {
  const email = process.env.CONTACT_EMAIL;
  if (!email) return <>contact us</>;
  return <a href={`mailto:${email}`}>{label ?? email}</a>;
}
