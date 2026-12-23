import type { CSSProperties, ReactNode } from 'react';
import { Reveal } from './Reveal';

const who = (n: number) => ({ '--pc': `var(--author-${n})` }) as CSSProperties;

/**
 * How it works, as a bento grid: one idea per tile, a short line of text,
 * and a small picture of the app doing it. Big tiles carry the two ideas
 * that matter most: your own draft, and every version kept.
 */
export function Bento() {
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <Tile className="xl:col-span-2" title={<>Your own <em>private draft.</em></>} text="Start from the main document and edit your copy in Word or Google Docs. Nobody else can change it." delay={0}>
        <DraftPicture />
      </Tile>
      <Tile title={<>See <em>what changed.</em></>} text="Check every edit before it goes in, or have the project’s owner review it." delay={80}>
        <DiffPicture />
      </Tile>
      <Tile title={<>Merge, <em>never overwrite.</em></>} text="Changes combine on their own. You choose only when two people changed the same paragraph." delay={0}>
        <MergePicture />
      </Tile>
      <Tile className="xl:col-span-2" title={<>Every version, <em>kept.</em></>} text="See who changed what and when, and bring back an earlier version if you need it." delay={80}>
        <HistoryPicture />
      </Tile>
    </div>
  );
}

function Tile({ title, text, children, className = '', delay }: { title: ReactNode; text: string; children: ReactNode; className?: string; delay: number }) {
  return (
    <Reveal delay={delay} className={className}>
      <article className="glass flex h-full flex-col overflow-hidden rounded-[28px]">
        <div className="px-8 pt-8">
          <h3 className="text-[26px] leading-tight font-semibold tracking-[-0.02em] [&_em]:font-semibold [&_em]:text-muted">{title}</h3>
          <p className="mt-2 text-balance text-muted">{text}</p>
        </div>
        {/* A small tile stretches to its row's height; centring the picture splits the spare room
            above and below it, so text and picture never drift apart. */}
        <div aria-hidden="true" className="flex flex-1 items-center px-8 pt-7 pb-8">
          {children}
        </div>
      </article>
    </Reveal>
  );
}

/** Ben's draft: his alone, and one click from Google Docs, where he writes it. */
function DraftPicture() {
  return (
    <div className="w-full rounded-2xl border border-line bg-surface-strong p-6 font-doc shadow-sm" style={who(1)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 font-ui text-xs text-muted">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-(--hover) px-2.5 py-1 whitespace-nowrap">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
          Only you can edit this
        </span>
        <span className="rounded-full bg-primary px-3 py-1.5 font-medium whitespace-nowrap text-on-primary">Open in Google Docs</span>
      </div>
      <p className="text-xl font-semibold">Introduction</p>
      <p className="mt-2 text-[17px] leading-relaxed">
        Many students write papers in groups. <ins className="author-ins">Most share one document and edit it at the same time.</ins>
      </p>
    </div>
  );
}

/** Two writers' changes side by side, each in their own colour. */
function DiffPicture() {
  return (
    <div className="w-full space-y-3 font-doc text-[17px] leading-relaxed">
      <div className="space-y-1.5 rounded-2xl border border-line bg-surface-strong px-5 py-4">
        <p style={who(2)}>
          We surveyed <del className="text-(--del) decoration-(--del)">50</del> <ins className="author-ins">120</ins> students.
        </p>
        <p style={who(1)}>
          Most share <del className="text-(--del) decoration-(--del)">one</del> <ins className="author-ins">a single</ins> file.
        </p>
      </div>
      <p className="flex items-center gap-2 font-ui text-sm text-muted">
        <span className="flex">
          <Initial n={2} letter="A" />
          <Initial n={1} letter="B" className="-ml-1.5" />
        </span>
        Ana and Ben, today
      </p>
    </div>
  );
}

function Initial({ n, letter, className = '' }: { n: number; letter: string; className?: string }) {
  return (
    <span
      className={`inline-flex size-6 items-center justify-center rounded-full bg-(--pc) text-[11px] font-semibold text-(--on-author) ring-2 ring-(--surface-solid) ${className}`}
      style={who(n)}
    >
      {letter}
    </span>
  );
}

/** The three ways to settle a clash, the combined choice picked. */
function MergePicture() {
  return (
    <div className="flex w-full flex-col gap-2.5 font-ui text-sm">
      {[
        { label: 'Keep mine', n: 1 },
        { label: 'Keep Ana’s', n: 2 },
        { label: 'Combine both', n: 0 },
      ].map((o) => (
        <span
          key={o.label}
          className={`flex items-center gap-3 rounded-full border px-4 py-3 ${o.n === 0 ? 'border-transparent bg-primary text-on-primary' : 'border-line bg-surface-strong'}`}
          style={o.n ? who(o.n) : undefined}
        >
          {o.n ? <span className="size-2.5 rounded-full bg-(--pc)" /> : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>}
          {o.label}
        </span>
      ))}
    </div>
  );
}

/** The version graph: the main document as a straight line, drafts branching off and merging back. */
function HistoryPicture() {
  const rows = [
    { y: 20, lane: 0, label: 'Merge Carl’s results', who: 'Carl', main: true },
    { y: 60, lane: 2, label: 'Add the first results', who: 'Carl' },
    { y: 100, lane: 0, label: 'Merge Ana’s methodology', who: 'Ana', main: true },
    { y: 140, lane: 1, label: 'Update the survey size', who: 'Ana' },
    { y: 180, lane: 0, label: 'Create the outline', who: 'Ben', main: true },
  ];
  const x = (lane: number) => 20 + lane * 26;
  const colour = (lane: number) => (lane === 0 ? 'var(--ink)' : `var(--author-${lane + 1})`);
  return (
    <svg viewBox="0 0 360 200" className="w-full max-w-[400px]">
      <path d={`M${x(0)} 20V180`} stroke="var(--ink)" strokeWidth="2.5" fill="none" />
      <path d={`M${x(0)} 180C${x(0)} 160 ${x(1)} 160 ${x(1)} 140C${x(1)} 120 ${x(0)} 120 ${x(0)} 100`} stroke={colour(1)} strokeWidth="2.5" fill="none" />
      <path d={`M${x(0)} 100C${x(0)} 80 ${x(2)} 80 ${x(2)} 60C${x(2)} 40 ${x(0)} 40 ${x(0)} 20`} stroke={colour(2)} strokeWidth="2.5" fill="none" />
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
