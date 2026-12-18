import type { CSSProperties, ReactNode } from 'react';
import { Reveal } from './Reveal';

const who = (n: number) => ({ '--pc': `var(--author-${n})` }) as CSSProperties;

/**
 * How it works, as a bento grid: one idea per tile, a short line of text,
 * and a small picture of the app doing it. Big tiles carry the two ideas
 * that matter most: your own draft, and nothing is ever lost.
 */
export function Bento() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Tile className="md:col-span-2" title={<>Your own <em>private draft.</em></>} text="Write freely. Nobody else can change it." delay={0}>
        <DraftPicture />
      </Tile>
      <Tile title={<>See <em>what changed.</em></>} text="Everyone’s words in their own colour." delay={80}>
        <DiffPicture />
      </Tile>
      <Tile title={<>Merge, <em>never overwrite.</em></>} text="You choose only when two people changed the same sentence." delay={0}>
        <MergePicture />
      </Tile>
      <Tile className="md:col-span-2" title={<>Nothing is <em>ever lost.</em></>} text="Every version is kept. Even a restore can be undone." delay={80}>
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
          <p className="mt-2 text-muted">{text}</p>
        </div>
        <div aria-hidden="true" className="mt-auto flex flex-1 items-end px-8 pt-8 pb-8">
          {children}
        </div>
      </article>
    </Reveal>
  );
}

/** A draft sheet with Ben's cursor and the autosave dot. */
function DraftPicture() {
  return (
    <div className="w-full rounded-2xl border border-line bg-surface-strong p-6 font-doc shadow-sm" style={who(1)}>
      <div className="mb-4 flex items-center justify-between font-ui text-xs text-muted">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-(--hover) px-2.5 py-1">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
          Only you can edit this
        </span>
        <span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-accent" />Saved</span>
      </div>
      <p className="text-xl font-semibold">Introduction</p>
      <p className="mt-2 text-[17px] leading-relaxed">
        Many students write papers in groups. Most share one document and edit it at the same time
        <span className="ml-0.5 inline-block h-5 w-0.5 translate-y-1 bg-(--pc) motion-safe:animate-pulse" />
      </p>
    </div>
  );
}

/** One sentence, before and after, in Ana's colour. */
function DiffPicture() {
  return (
    <div className="w-full space-y-3 font-doc text-[17px] leading-relaxed" style={who(2)}>
      <p className="rounded-2xl border border-line bg-surface-strong px-5 py-4">
        We surveyed <del className="text-(--del) decoration-(--del)">50</del> <ins className="author-ins">120</ins> students.
      </p>
      <p className="flex items-center gap-2 font-ui text-sm text-muted">
        <span className="inline-flex size-6 items-center justify-center rounded-full bg-(--pc) text-[11px] font-semibold text-(--on-author)">A</span>
        Ana, today at 2:10 PM
      </p>
    </div>
  );
}

/** The three ways to settle a clash, the combined choice picked. */
function MergePicture() {
  return (
    <div className="flex w-full flex-col gap-2 font-ui text-sm">
      {[
        { label: 'Keep mine', n: 1 },
        { label: 'Keep Ana’s', n: 2 },
        { label: 'Combine both', n: 0 },
      ].map((o) => (
        <span
          key={o.label}
          className={`flex items-center gap-3 rounded-full border px-4 py-2.5 ${o.n === 0 ? 'border-transparent bg-primary text-on-primary' : 'border-line bg-surface-strong'}`}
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
    { y: 24, lane: 0, label: 'Merge Carl’s results', who: 'Carl', main: true },
    { y: 72, lane: 2, label: 'Add the first results', who: 'Carl' },
    { y: 120, lane: 0, label: 'Merge Ana’s methodology', who: 'Ana', main: true },
    { y: 168, lane: 1, label: 'Update the survey size', who: 'Ana' },
    { y: 216, lane: 0, label: 'Create the outline', who: 'Ben', main: true },
  ];
  const x = (lane: number) => 20 + lane * 26;
  const colour = (lane: number) => (lane === 0 ? 'var(--ink)' : `var(--author-${lane + 1})`);
  return (
    <svg viewBox="0 0 360 240" className="w-full max-w-lg">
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
