/*
 * The tutorial: a walk through the practice project where you move on by doing
 * the real thing. Five levels, one for each petal of the orchid.
 */
export const HOME = '/projects/practice-thesis';
const PAPER = `${HOME}/thesis-proposal`;

export const LEVELS = ['Write', 'Compare', 'Settle a conflict', 'Look back', 'Review'] as const;

export type Step = {
  /** Which level it belongs to, from 0. */
  level: number;
  title: string;
  body: string;
  /** The page it happens on. */
  at: string;
  /** What to press, highlighted on the page. */
  target: string;
  /** What else works on this step: everything outside the highlight is off, so you can't wander away. It also lets you redo what a reload undid. */
  also?: string;
  /** Finished by arriving at an address that starts with this… */
  to?: string;
  /** …or once this shows on the page. */
  shows?: string;
};

export const STEPS: Step[] = [
  {
    level: 0,
    title: 'Open the paper',
    body: 'You’re Ben, and this is a practice project. Nothing you do here is saved. Open Thesis proposal.',
    at: HOME,
    target: '.doc-card a.doc-name',
    to: PAPER,
  },
  {
    level: 0,
    title: 'Edit it in Word or Google Docs',
    body: 'This draft is yours alone. You’d download it, edit it outside vDocs, then upload it. Ben’s edited copy is ready, so just press Upload your version.',
    at: PAPER,
    target: '.page-head .btn.primary',
    to: `${PAPER}/review`,
  },
  {
    level: 1,
    title: 'Check what you changed',
    body: 'These are the pages before and after your edit. Press the down arrow to jump to the first change.',
    at: `${PAPER}/review`,
    target: '.diff-nav [aria-label="Next change"]',
    shows: '.diff [data-flash]',
  },
  {
    level: 1,
    title: 'Ana changed it too',
    body: 'Red was removed and green was added. Ana changed one of the same sentences, so you choose what it says. Scroll up and press Settle 1 conflict.',
    at: `${PAPER}/review`,
    target: '.page-head .btn.primary',
    also: '.diff-nav',
    to: `${PAPER}/conflict`,
  },
  {
    level: 2,
    title: 'Choose what it should say',
    body: 'Keep your sentence, keep Ana’s, or write one that says both.',
    at: `${PAPER}/conflict`,
    target: '.sides',
    also: '.combine',
    shows: '.result .doc',
  },
  {
    level: 2,
    title: 'Merge it',
    body: 'Merging puts your changes into the main document, where the whole group can read them.',
    at: `${PAPER}/conflict`,
    target: '.result .btn.primary',
    also: '.sides, .combine',
    shows: '.done',
  },
  {
    level: 3,
    title: 'Nothing is lost',
    body: 'Every version of the main document is kept. Press View history.',
    at: `${PAPER}/conflict`,
    target: '.done a',
    also: '.sides, .combine, .result .btn.primary',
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
    also: '.vcard',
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
    also: '#tab-reviews',
    to: `${PAPER}/drafts/`,
  },
  {
    level: 4,
    title: 'You decide',
    body: 'Merge Carl’s draft, or send it back with a note about what to change.',
    at: `${PAPER}/drafts/`,
    target: '.page-head .actions',
    // The note to Carl.
    also: '.field',
    shows: '.done',
  },
];

/** Whether an address is the page a step means. One ending in / stands for every page under it. */
export const isAt = (path: string, page: string) => (page.endsWith('/') ? path.startsWith(page) : path === page);

/** Petals earned when you're on this step: the levels already finished. */
export const petals = (step: number) => STEPS[step]?.level ?? LEVELS.length;
