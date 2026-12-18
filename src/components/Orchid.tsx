'use client';

import { useId } from 'react';

/*
 * The PepperBranch mark: a phalaenopsis orchid. A top sepal, two broad petals,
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
 */
export function OrchidShapes({ gap = 3.6 }: { gap?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const p = COLOUR;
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
        <path d={D.dorsal} fill={p.dorsal} />
        <path d={D.sepal} fill={p.sepalR} />
        <path d={D.sepal} transform={MIRROR} fill={p.sepalL} />
      </g>
      <g mask={`url(#${id}-1)`}>
        <path d={D.petal} fill={p.petalR} />
        <path d={D.petal} transform={MIRROR} fill={p.petalL} />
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
export function Orchid({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="-50 -52 100 100" className={className}>
      <OrchidShapes gap={size < 24 ? 7 : 3.6} />
    </svg>
  );
}
