/*
 * The tutorial: a walk through the sample project where you move on by doing
 * the real thing. Five levels, one for each petal of the orchid.
 */
export const HOME = '/projects/thesis-group-3';
const PAPER = `${HOME}/survey-paper`;

export const LEVELS = ['Write', 'Compare', 'Settle a conflict', 'Look back', 'Review'] as const;

export type Step = {
  /** Which level it belongs to, from 0. */
  level: number;
  title: string;
  body: string;
  /** The page it happens on. */
  at: string;
  /** What to press or fill in, highlighted on the page. */
  target: string;
  /** Finished by arriving at an address that starts with this… */
  to?: string;
  /** …or once this shows on the page… */
  shows?: string;
  /** …or by typing in the target. */
  typing?: true;
};

export const STEPS: Step[] = [
  {
    level: 0,
    title: 'Open the paper',
    body: 'You’re Ben, and this is a practice project. Nothing you do here is saved. Open Survey paper.',
    at: HOME,
    target: '.doc-card a.doc-name',
    to: PAPER,
  },
  {
    level: 0,
    title: 'Change a sentence',
    body: 'This draft is yours. Nobody else can change it, and the main document stays the same. Type anything here.',
    at: PAPER,
    target: 'textarea.para',
    typing: true,
  },
  {
    level: 1,
    title: 'Check what you changed',
    body: 'Press Review changes. Practice typing isn’t kept, so you’ll see changes Ben made earlier.',
    at: PAPER,
    target: '.page-head .btn.primary',
    to: `${PAPER}/review`,
  },
  {
    level: 2,
    title: 'Ana changed it too',
    body: 'Red was removed and green was added. Ana changed one of the same sentences, so vDocs asks you what to do. Press Settle 1 conflict.',
    at: `${PAPER}/review`,
    target: '.page-head .btn.primary',
    to: `${PAPER}/conflict`,
  },
  {
    level: 2,
    title: 'Choose what it should say',
    body: 'Keep your sentence, keep Ana’s, or write one that says both.',
    at: `${PAPER}/conflict`,
    target: '.sides',
    shows: '.result .doc',
  },
  {
    level: 2,
    title: 'Merge it',
    body: 'Merging puts your changes into the main document, where the whole group can read them.',
    at: `${PAPER}/conflict`,
    target: '.result .btn.primary',
    shows: '.done',
  },
  {
    level: 3,
    title: 'Nothing is lost',
    body: 'Every version of the main document is kept. Press View history.',
    at: `${PAPER}/conflict`,
    target: '.done a',
    to: `${PAPER}/history`,
  },
  {
    level: 3,
    title: 'Open an older version',
    body: 'Each card shows who changed what. Open v2, the one Ana merged.',
    at: `${PAPER}/history`,
    target: '[aria-controls="v-v2"]',
    shows: '.vcard[data-selected]:not(:has(.chip.now))',
  },
  {
    level: 4,
    title: 'Go back to the project',
    body: 'You can compare or restore old versions here. Now a teammate needs you: press the highlighted link at the top.',
    at: `${PAPER}/history`,
    target: `.crumbs a[href="${HOME}"]`,
    to: HOME,
  },
  {
    level: 4,
    title: 'Open Reviews',
    body: 'You own this project, so drafts that need your OK wait in this tab.',
    at: HOME,
    target: '#tab-reviews',
    shows: '#panel-reviews',
  },
  {
    level: 4,
    title: 'Read Carl’s draft',
    body: 'Carl finished a draft and submitted it. Press Review draft.',
    at: HOME,
    target: '#panel-reviews a.btn',
    to: `${PAPER}/drafts/`,
  },
  {
    level: 4,
    title: 'You decide',
    body: 'Merge Carl’s draft, or send it back with a note about what to change.',
    at: `${PAPER}/drafts/`,
    target: '.page-head .actions',
    shows: '.done',
  },
];

/** Whether an address is the page a step means. One ending in / stands for every page under it. */
export const isAt = (path: string, page: string) => (page.endsWith('/') ? path.startsWith(page) : path === page);

/** Petals earned when you're on this step: the levels already finished. */
export const petals = (step: number) => STEPS[step]?.level ?? LEVELS.length;
