import Link from 'next/link';
import { AuthorRing, Logo } from '@/components/landing/AuthorRing';
import { Bento } from '@/components/landing/Bento';
import { ProductPreview } from '@/components/landing/ProductPreview';
import { Reveal } from '@/components/landing/Reveal';

/*
 * The landing page, one message per section:
 *   1. Everyone in their own colour.   (who it's for: groups)
 *   2. Write together. Never overwrite. (what it does, with the product)
 *   3. Git's good ideas, as a bento grid (how it works)
 *   4. A last call to start
 * Headlines carry the message; an italic phrase marks the part to remember.
 */

const primary =
  'inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-6 font-medium text-on-primary no-underline transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-[0.97]';
const textLink = 'inline-flex min-h-11 items-center gap-1 font-medium text-accent no-underline hover:underline';
const emphasis = '[&_em]:text-muted';

export default function Landing() {
  return (
    // The landing page stays light even when the system is dark (see design/theme.css).
    <div data-page-theme="light" className="contents">
      <Nav />
      <main>
        <Welcome />
        <Hero />
        <HowItWorks />
        <Start />
      </main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-8 text-sm text-muted">
        <span className="inline-flex items-center gap-2">
          <Logo size={16} /> PepperBranch
        </span>
        <span>Write together without overwriting each other.</span>
      </footer>
    </div>
  );
}

function Nav() {
  return (
    <header className="glass sticky top-3 z-10 mx-3 mt-3 flex h-12 items-center justify-between gap-3 rounded-full px-2 text-[13px] lg:mx-auto lg:max-w-4xl">
      <Link href="/" className="inline-flex items-center gap-2 pl-2 text-sm font-semibold tracking-tight text-ink no-underline sm:pl-2.5">
        <Logo size={20} /> PepperBranch
      </Link>
      <div className="flex items-center gap-1">
        {/* Same glass as the bar, a shade deeper on hover: a quiet pill that stays put. */}
        <Link
          href="/sign-in"
          className="inline-flex h-8 items-center rounded-full px-3.5 whitespace-nowrap text-ink no-underline transition-colors duration-200 hover:bg-(--hover)"
        >
          Sign in
        </Link>
        {/* 32px tall in a 48px bar: an even 8px of glass around it, its radius concentric with the bar's. */}
        <Link
          href="/get-started"
          className="inline-flex h-8 items-center rounded-full bg-primary px-3.5 font-medium whitespace-nowrap text-on-primary no-underline transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-[0.97]"
        >
          Start writing
        </Link>
      </div>
    </header>
  );
}

/** Opening moment: the author-colour ring, and the one idea everything else follows from. */
function Welcome() {
  return (
    <section className="mx-auto flex min-h-[calc(100svh-4rem)] max-w-4xl flex-col items-center justify-center px-6 py-24 text-center">
      <Reveal>
        <AuthorRing className="mx-auto mb-12 w-[min(240px,58vw)]">
          <g transform="translate(-24 -24) scale(2)" fill="none" strokeWidth="2.5">
            <path d="M7 4v16" stroke="var(--ink)" />
            <path d="M7 18c0-5 10-3 10-9" stroke="var(--accent)" />
            <circle cx="7" cy="19" r="2.5" fill="var(--bg)" stroke="var(--ink)" />
            <circle cx="7" cy="5" r="2.5" fill="var(--bg)" stroke="var(--ink)" />
            <circle cx="17" cy="8" r="2.5" fill="var(--bg)" stroke="var(--accent)" />
          </g>
        </AuthorRing>
      </Reveal>
      <Reveal delay={120}>
        <h1 className={`text-[clamp(44px,9vw,92px)] leading-[0.98] font-bold tracking-[-0.045em] text-balance ${emphasis}`}>
          Everyone in their <em>own colour.</em>
        </h1>
        <p className="mx-auto mt-7 max-w-md text-[clamp(17px,2.4vw,21px)] leading-relaxed text-balance text-muted sm:max-w-none sm:whitespace-nowrap">
          Start a project, send your group an invite link, and write.
        </p>
      </Reveal>
    </section>
  );
}

/** What it does, shown rather than told: a tight headline, two actions, then the product. */
function Hero() {
  return (
    <section className="mx-auto flex max-w-6xl flex-col items-center px-6 py-28 text-center sm:py-36">
      <Reveal>
        <h2 className={`text-[clamp(38px,6.5vw,68px)] leading-[1.02] font-bold tracking-[-0.04em] text-balance ${emphasis}`}>
          Write together. <em>Never overwrite.</em>
        </h2>
        <p className="mx-auto mt-6 max-w-lg text-[clamp(17px,2.2vw,20px)] leading-relaxed text-pretty text-muted">
          Everyone writes in a private draft. Changes come together paragraph by paragraph.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-7 gap-y-3">
          <Link href="/get-started" className={primary}>Start writing</Link>
          <a href="#how" className={textLink}>
            See how it works
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
          </a>
        </div>
      </Reveal>
      <Reveal delay={150} className="mt-20 w-full">
        <ProductPreview />
      </Reveal>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-6 py-28 sm:py-36">
      <Reveal className="mb-14 max-w-2xl">
        <p className="mb-3 text-sm font-semibold tracking-wide text-accent uppercase">How it works</p>
        <h2 className={`text-[clamp(32px,5vw,52px)] leading-[1.05] font-bold tracking-[-0.035em] text-balance ${emphasis}`}>
          Git’s good ideas. <em>None of its commands.</em>
        </h2>
      </Reveal>
      <Bento />
    </section>
  );
}

function Start() {
  return (
    <section id="start" className="mx-auto flex max-w-3xl scroll-mt-24 flex-col items-center px-6 py-28 text-center sm:py-36">
      <Reveal>
        <h2 className={`text-[clamp(32px,5.5vw,56px)] leading-[1.05] font-bold tracking-[-0.035em] text-balance ${emphasis}`}>
          Your group’s next paper, <em>without the chaos.</em>
        </h2>
        <div className="mt-9">
          <Link href="/get-started" className={primary}>Start writing</Link>
        </div>
      </Reveal>
    </section>
  );
}
