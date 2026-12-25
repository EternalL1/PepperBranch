'use client';

import { useId } from 'react';

/*
 * The vDocs mark: a phalaenopsis orchid. A top sepal, two broad petals,
 * two lower sepals and the lip, drawn as one plain outline like Apple's apple.
 * In colour, each petal is a different writer's colour meeting in one dark
 * centre: many people, one paper. Always in colour, at every size.
 *
 * The thin lines between the pieces are cut out with masks rather than painted
 * in the background colour, so the mark sits cleanly on glass, photos and dark.
 * Drawn in a 100-unit box centred on the column (viewBox -50 -52 100 100).
 */

const D = {
  dorsal: 'M0 -3C-9 -11 -12 -33 0 -43C12 -33 9 -11 0 -3Z',
  petal: 'M2 -5C7 -21 29 -28 40 -16C48 -7 43 9 29 12C18 14 8 7 2 0Z',
  sepal: 'M3 2C18 2 32 18 28 40C14 38 4 22 3 2Z',
  lip: 'M0 2C6 2 9 7 8 12C7 16 4 18 3 22C2 24 -2 24 -3 22C-4 18 -7 16 -8 12C-9 7 -6 2 0 2Z',
};
const MIRROR = 'scale(-1 1)';

const COLOUR = {
  dorsal: 'var(--author-1)',
  petalL: 'var(--author-5)',
  petalR: 'var(--author-4)',
  sepalL: 'var(--author-2)',
  sepalR: 'var(--author-3)',
  centre: 'var(--ink)',
};

/**
 * The orchid's shapes, for use inside any <svg> (such as the AuthorRing).
 * `gap` is the width of the cut between pieces in mark units: wider at small
 * sizes, so the petals still read when the mark is tiny (optical sizing).
 * `petals` colours only that many, clockwise from the top (the tutorial's
 * progress); the last one blooms in.
 */
export function OrchidShapes({ gap = 3.6, petals }: { gap?: number; petals?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const p = COLOUR;
  const petal = (n: number, fill: string) => ({ fill: petals === undefined || n <= petals ? fill : 'var(--line-strong)', className: n === petals ? 'petal-new' : undefined });
  const cut = { fill: 'none', stroke: 'black', strokeWidth: gap, strokeLinejoin: 'round' as const };
  const area = <rect x="-60" y="-60" width="120" height="120" fill="white" />;
  const column = <circle cx="0" cy="-2" r="4" {...cut} />;
  const lip = <path d={D.lip} {...cut} />;

  return (
    <g>
      <defs>
        {/* Each layer is cut by the outlines of the layers drawn over it. */}
        <mask id={`${id}-0`} maskUnits="userSpaceOnUse" x="-60" y="-60" width="120" height="120">
          {area}
          <path d={D.petal} {...cut} />
          <path d={D.petal} transform={MIRROR} {...cut} />
          {lip}
          {column}
        </mask>
        <mask id={`${id}-1`} maskUnits="userSpaceOnUse" x="-60" y="-60" width="120" height="120">
          {area}
          {lip}
          {column}
        </mask>
        <mask id={`${id}-2`} maskUnits="userSpaceOnUse" x="-60" y="-60" width="120" height="120">
          {area}
          {column}
        </mask>
      </defs>
      <g mask={`url(#${id}-0)`}>
        <path d={D.dorsal} {...petal(1, p.dorsal)} />
        <path d={D.sepal} {...petal(3, p.sepalR)} />
        <g transform={MIRROR}>
          <path d={D.sepal} {...petal(4, p.sepalL)} />
        </g>
      </g>
      <g mask={`url(#${id}-1)`}>
        <path d={D.petal} {...petal(2, p.petalR)} />
        <g transform={MIRROR}>
          <path d={D.petal} {...petal(5, p.petalL)} />
        </g>
      </g>
      <path d={D.lip} fill={p.centre} mask={`url(#${id}-2)`} />
      <circle cx="0" cy="-2" r="4" fill={p.centre} />
    </g>
  );
}

/**
 * The mark on its own, always in colour. Below 24px the cuts between pieces
 * widen, so the five petals still read as separate colours when tiny.
 */
export function Orchid({ size = 24, className, petals }: { size?: number; className?: string; petals?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="-50 -52 100 100" className={className}>
      <OrchidShapes gap={size < 24 ? 7 : 3.6} petals={petals} />
    </svg>
  );
}
