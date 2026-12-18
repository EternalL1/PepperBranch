import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { AuthorRing, Logo } from '@/components/landing/AuthorRing';
import { ProductPreview } from '@/components/landing/ProductPreview';

const primary =
  'inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-6 font-medium text-on-primary no-underline transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-[0.97]';
const secondary =
  'inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-(--hover) px-6 font-medium text-ink no-underline transition-[background-color,transform] duration-150 hover:bg-selected active:scale-[0.97]';

export default function Landing() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <Steps />
        <History />
        <Closing />
      </main>
      <footer className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 pt-4 pb-12 text-sm text-muted">
        <span className="inline-flex items-center gap-2">
          <Logo size={16} /> PepperBranch
        </span>
        <span>Write together without overwriting each other.</span>
      </footer>
    </>
  );
}

function Nav() {
  return (
    <header className="glass sticky top-3 z-10 mx-3 mt-3 flex h-[52px] items-center gap-3 rounded-full pr-2 pl-4 sm:gap-4 sm:pl-5 lg:mx-auto lg:max-w-5xl">
      <Link href="/" className="inline-flex items-center gap-2 font-semibold tracking-tight text-ink no-underline">
        <Logo /> PepperBranch
      </Link>
      <nav aria-label="Page" className="hidden flex-1 gap-6 text-sm sm:flex">
        <a href="#how" className="text-muted no-underline hover:text-ink">How it works</a>
        <a href="#history" className="text-muted no-underline hover:text-ink">History</a>
      </nav>
      <span className="flex-1 sm:hidden" />
      <Link href="/sign-in" className="text-sm font-medium whitespace-nowrap text-ink no-underline hover:underline">Sign in</Link>
      <Link href="/sign-in" className={`${primary} min-h-9 px-4 text-sm whitespace-nowrap`}>Get started</Link>
    </header>
  );
}

function Hero() {
  return (
    <section className="mx-auto flex max-w-5xl flex-col items-center px-6 pt-20 pb-24 text-center sm:pt-28">
      <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-(--hover) px-3.5 py-1 text-sm text-muted">
        <span className="flex -space-x-1">
          {[1, 2, 3].map((n) => (
            <span key={n} className="size-2.5 rounded-full ring-2 ring-(--bg)" style={{ background: `var(--author-${n})` }} />
          ))}
        </span>
        For groups writing papers together
      </p>
      <h1 className="max-w-3xl text-[clamp(40px,8vw,76px)] leading-[1.02] font-bold tracking-[-0.04em] text-balance">
        Write together. <span className="text-muted">Never overwrite.</span>
      </h1>
      <p className="mt-6 max-w-xl text-[clamp(17px,2.4vw,20px)] leading-relaxed text-pretty text-muted">
        Everyone writes in their own private draft. PepperBranch brings the changes together paragraph by paragraph, and only
        asks when two people changed the same sentence.
      </p>
      <div className="mt-9 flex flex-wrap justify-center gap-3">
        <Link href="/sign-in" className={primary}>Start a project</Link>
        <a href="#how" className={secondary}>See how it works</a>
      </div>
      <div className="mt-20 w-full">
        <ProductPreview />
      </div>
    </section>
  );
}

const STEPS: { title: string; body: string; who: number; icon: ReactNode }[] = [
  {
    title: 'Write in your own draft',
    body: 'Nobody can change your draft but you. It saves as you type, and you save a version with a short note whenever you like.',
    who: 1,
    icon: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />,
  },
  {
    title: 'See exactly what changed',
    body: 'Changes show side by side, paragraph by paragraph, with every person’s words in their own colour. No red and green: nobody is wrong.',
    who: 2,
    icon: <path d="M4 5h7v14H4zM13 5h7v14h-7zM6.5 9h2M15.5 9h2M15.5 13h2" />,
  },
  {
    title: 'Merge without losing a word',
    body: 'Different paragraphs merge on their own. If two people changed the same one, you keep yours, keep theirs, or combine both.',
    who: 3,
    icon: <path d="M6 4v6c0 4 4 4 6 6v4M18 4v6c0 4-4 4-6 6" />,
  },
];

function Steps() {
  return (
    <section id="how" className="mx-auto max-w-5xl scroll-mt-24 px-6 py-20">
      <h2 className="text-center text-[clamp(30px,5vw,44px)] leading-tight font-bold tracking-[-0.03em]">
        Git’s good ideas.
        <br />
        <span className="text-muted">None of its commands.</span>
      </h2>
      <ol className="mt-14 grid gap-4 md:grid-cols-3">
        {STEPS.map((step, i) => (
          <li key={step.title} className="glass flex flex-col gap-3 rounded-[24px] p-7" style={{ '--pc': `var(--author-${step.who})` } as CSSProperties}>
            <span className="inline-flex size-11 items-center justify-center rounded-full bg-[color-mix(in_oklab,var(--pc)_16%,transparent)] text-(--pc)">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {step.icon}
              </svg>
            </span>
            <span className="text-sm text-muted">Step {i + 1}</span>
            <h3 className="text-xl font-semibold tracking-tight">{step.title}</h3>
            <p className="text-muted">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function History() {
  return (
    <section id="history" className="mx-auto max-w-5xl scroll-mt-24 px-6 py-20">
      <div className="glass grid items-center gap-10 overflow-hidden rounded-[28px] p-8 sm:p-12 md:grid-cols-[1fr_1.1fr]">
        <div>
          <h2 className="text-[clamp(28px,4.5vw,40px)] leading-tight font-bold tracking-[-0.03em]">Nothing is ever lost.</h2>
          <p className="mt-4 text-lg text-muted">
            Every version keeps who wrote it, when, and why. Going back to an old version adds it on top, so even a restore can be undone.
          </p>
        </div>
        <HistoryGraph />
      </div>
    </section>
  );
}

/** The version graph: the main document as a straight line, drafts branching off and merging back. */
function HistoryGraph() {
  const rows = [
    { y: 24, lane: 0, label: 'Merge Carl’s results', who: 'Carl', main: true },
    { y: 72, lane: 2, label: 'Add the first results', who: 'Carl' },
    { y: 120, lane: 0, label: 'Merge Ana’s methodology', who: 'Ana', main: true },
    { y: 168, lane: 1, label: 'Update the survey size', who: 'Ana' },
    { y: 216, lane: 0, label: 'Create the outline', who: 'Ben', main: true },
  ];
  const x = (lane: number) => 20 + lane * 26;
  const colour = (lane: number) => (lane === 0 ? 'var(--ink)' : `var(--author-${lane + 1})`);
  return (
    <svg viewBox="0 0 340 240" className="w-full" role="img" aria-label="A version graph: the main document as a straight line, with Ana's and Carl's drafts branching off and merging back in.">
      <path d={`M${x(0)} 24V216`} stroke="var(--ink)" strokeWidth="2.5" fill="none" />
      <path d={`M${x(0)} 216C${x(0)} 192 ${x(1)} 192 ${x(1)} 168C${x(1)} 144 ${x(0)} 144 ${x(0)} 120`} stroke={colour(1)} strokeWidth="2.5" fill="none" />
      <path d={`M${x(0)} 120C${x(0)} 96 ${x(2)} 96 ${x(2)} 72C${x(2)} 48 ${x(0)} 48 ${x(0)} 24`} stroke={colour(2)} strokeWidth="2.5" fill="none" />
      {rows.map((r) => (
        <g key={r.label}>
          <circle cx={x(r.lane)} cy={r.y} r="6" fill={r.main ? 'var(--surface-solid)' : colour(r.lane)} stroke={colour(r.lane)} strokeWidth="2.5" />
          <text x="100" y={r.y - 2} fill="var(--ink)" fontSize="13" fontWeight="500">{r.label}</text>
          <text x="100" y={r.y + 14} fill="var(--muted)" fontSize="11.5">{r.who}{r.main ? ' · main document' : ' · draft'}</text>
        </g>
      ))}
    </svg>
  );
}

function Closing() {
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-center px-6 pt-16 pb-28 text-center">
      <AuthorRing className="mb-10 w-[min(220px,56vw)]">
        <g transform="translate(-24 -24) scale(2)" fill="none" strokeWidth="2.5">
          <path d="M7 4v16" stroke="var(--ink)" />
          <path d="M7 18c0-5 10-3 10-9" stroke="var(--accent)" />
          <circle cx="7" cy="19" r="2.5" fill="var(--bg)" stroke="var(--ink)" />
          <circle cx="7" cy="5" r="2.5" fill="var(--bg)" stroke="var(--ink)" />
          <circle cx="17" cy="8" r="2.5" fill="var(--bg)" stroke="var(--accent)" />
        </g>
      </AuthorRing>
      <h2 className="text-[clamp(32px,6vw,52px)] leading-tight font-bold tracking-[-0.035em]">Everyone in their own colour.</h2>
      <p className="mt-4 max-w-md text-lg text-muted">Start a project, send your group an invite link, and write.</p>
      <Link href="/sign-in" className={`${primary} mt-9`}>Start a project</Link>
    </section>
  );
}
