/*
 * The practice project: a short made-up thesis the tutorial (lib/tutorial.ts)
 * walks through. You see it as Ben, its owner. Its address always opens it;
 * it's only listed with your projects when Supabase isn't set up.
 */
import type { ComparedSide } from './history';
import type { Block, Doc } from './versioning/types';

/** A person's colour: their join order in the project (see theme.css, --author-1 to 6). */
export type Slot = 1 | 2 | 3 | 4 | 5 | 6;
export type Person = { name: string; slot: Slot };

export type DocumentSummary = {
  id: string;
  title: string;
  lastChange: string;
  lastBy?: Person;
  drafts: number;
  when: string;
};

export type Project = {
  id: string;
  name: string;
  about: string;
  role: 'Owner' | 'Member';
  /** Chips on the project card, after the role. */
  status?: { label: string; due?: boolean };
  /** `id` is set on real projects: the member's account id. */
  members: (Person & { role: 'Owner' | 'Member'; id?: string })[];
  documents: DocumentSummary[];
  /** Drafts waiting for the owner's review. */
  /** `href` opens a real submitted draft; the practice review leaves it out. */
  reviews: { title: string; by: Person; document: string; note: string; href?: string }[];
  /** Who can merge: anyone, or only the owner after a review. */
  policy: 'anyone' | 'owner';
  updated: string;
  /** The card's little page picture: which line is highlighted, in whose colour. */
  thumb: { slot: Slot; mark: number };
  /** The working invite link's code, for owners. */
  inviteCode?: string;
  /** The last day that link works, like "December 30". */
  inviteUntil?: string;
  /** From the database (true), or the practice project below. */
  live?: boolean;
};

export const ben: Person = { name: 'Ben', slot: 1 };
export const ana: Person = { name: 'Ana', slot: 2 };
export const carl: Person = { name: 'Carl', slot: 3 };

const projects: Project[] = [
  {
    id: 'practice-thesis',
    name: 'Practice thesis',
    about: 'A made-up thesis proposal to try vDocs on.',
    role: 'Owner',
    status: { label: '1 to review', due: true },
    members: [
      { ...ben, role: 'Owner' },
      { ...ana, role: 'Member' },
      { ...carl, role: 'Member' },
    ],
    documents: [{ id: 'thesis-proposal', title: 'Thesis proposal', lastChange: 'Ana merged the research design', lastBy: ana, drafts: 2, when: 'Today, 2:10 PM' }],
    reviews: [{ title: 'Add the expected results', by: carl, document: 'Thesis proposal', note: 'Merges without conflicts.' }],
    policy: 'owner',
    updated: 'Today, 2:10 PM',
    thumb: { slot: 2, mark: 2 },
  },
];

/* ── The practice thesis ── */

/** Its Word files, in public/practice: two main versions, and Ben's and Carl's drafts. */
export const PRACTICE_VERSIONS = ['v1', 'v2', 'ben', 'carl'] as const;
type PracticeVersion = (typeof PRACTICE_VERSIONS)[number];

/** Where a version's Word file is downloaded. Browsers keep it by this address, so a changed file needs a new version name. */
export const practiceFile = (version: string) => `/projects/practice-thesis/thesis-proposal/download?version=${version}`;

const BACKGROUND = ['Background goes here.', 'Potholes damage cars and hurt people. Finding them quickly is the first step to fixing them.'] as const;
const PHOTOS = ['We will test the detector on 500 road photos.', 'We will test the detector on 500 road photos taken in October.', 'We will test the detector on 1,200 road photos.'] as const;
const RESULTS = ['Expected results go here.', 'We expect the corrected scores to help most in dark and rainy photos.'] as const;

/** The paragraphs that differ between versions: background, research design, expected results. */
const BOTH = 'We will test the detector on 1,200 road photos taken in October.';
const PARTS: Record<PracticeVersion | 'v3', [string, string, string]> = {
  v1: [BACKGROUND[0], PHOTOS[0], RESULTS[0]],
  ben: [BACKGROUND[1], PHOTOS[1], RESULTS[0]],
  v2: [BACKGROUND[0], PHOTOS[2], RESULTS[0]],
  carl: [BACKGROUND[0], PHOTOS[2], RESULTS[1]],
  v3: [BACKGROUND[1], BOTH, RESULTS[0]],
};

/** A version's text (v3, which you make by merging, has no file), as lib/docx/read.ts reads its Word file (demo.test.ts checks they match), with the same ids in every version. */
export function practiceText(version: PracticeVersion | 'v3'): Doc {
  const [background, photos, results] = PARTS[version];
  const p = (text: string): Omit<Block, 'id'> => ({ type: 'paragraph', runs: [{ text }] });
  const bold = (text: string): Omit<Block, 'id'> => ({ type: 'paragraph', runs: [{ text, bold: true }] });
  const h = (level: 1 | 2, text: string): Omit<Block, 'id'> => ({ type: 'heading', level, runs: [{ text, bold: true }] });
  const image = (print: string): Omit<Block, 'id'> => ({ type: 'paragraph', runs: [{ text: '[Image]' }], image: print });
  const caption = (text: string): Omit<Block, 'id'> => ({ type: 'paragraph', runs: [{ text, bold: true, italic: true }] });
  return [
    bold('Finding Potholes in Dark and Rainy Photos:'),
    bold('A Confidence Calibration Study'),
    bold('      A Thesis Proposal'),
    p('Presented to'),
    p('THE THESIS PANEL'),
    p('Faculty, Department of Computer Science'),
    p('University of Science and Technology of Southern Philippines'),
    p('Cagayan de Oro City'),
    p('OKAFOR, BEN A.'),
    p('REYES, ANA M.'),
    p('SANTOS, CARL D.'),
    h(1, 'I. Introduction'),
    h(2, '1.1 Background of the Study'),
    p(background),
    h(2, '1.2 Statement of the Problem'),
    p('A pothole detector gives each pothole it finds a confidence score. The score should mean what it says, but in dark or rainy photos it is often too high.'),
    h(2, '1.3 Objectives of the Study'),
    p('This study will correct the scores using three things measured from each photo: blur, light, and contrast. We call the method CCTS.'),
    h(1, 'II. Methodology'),
    h(2, '2.1 Research Design'),
    p(photos),
    h(2, '2.2 Conceptual Framework'),
    p('The study has four stages, shown in Figure 1: build the detector, record what it finds, correct its scores, and decide what to do with each one.'),
    image('ac5b6f33'),
    caption('Figure 1. Conceptual framework of the study.'),
    h(2, '2.3 The Proposed Method'),
    p('Figure 2 shows the idea. The detector stays the same, and CCTS corrects its score for how clear the photo is.'),
    image('38532a12'),
    caption('Figure 2. The idea behind CCTS.'),
    p('Equations (1) and (2) give the corrected score.'),
    image('21572c28'),
    p('Figure 3 shows how the method is fitted, and then used on new photos.'),
    image('99bfc434'),
    caption('Figure 3. Fitting the method and using it.'),
    p('Figure 4 sets it beside an earlier method.'),
    image('0f498358'),
    caption('Figure 4. Küppers et al. (2020) beside CCTS.'),
    h(2, '2.4 Expected Results'),
    p(results),
  ].map((block, i) => ({ id: `p${i}`, ...block }));
}

/** The practice project's card shows its newest main version, before you merge. */
export const practicePreviews = (projectId: string): Record<string, { blocks: Doc; file: string }> => (projectId === 'practice-thesis' ? { 'thesis-proposal': { blocks: practiceText('v2').slice(0, 12), file: 'v2' } } : {});

/** Ben's draft: its name, the main version it started from, and what he uploads (see practiceHistory). */
export const practiceDraft = { name: 'Write the background', startedFrom: 1, version: 'b1' };

/** One version of a document, for History. */
export type HistoryEntry = {
  id: string;
  by: Person;
  message: string;
  when: string;
  /** On the main document (a merge or the first version), or saved in a draft. */
  main: boolean;
  /** The graph (see lib/versioning/graph.ts): one parent, two for a merge (main first), none for the first version. */
  parents: string[];
  /** Nothing came before it. `parents` can be empty for others too: the page doesn't have every version. */
  first?: boolean;
  /** 'main', or whose draft it was saved in. */
  line: string;
  /** For ordering; `when` is what's shown. */
  createdAt: string;
  tag?: string;
  /** Each paragraph it changed: the old text ('' if new) and the new text. */
  changes: [before: string, after: string][];
  /** A spreadsheet's version: how much changed. `changes` lists its cells, rows and columns, but not past a few hundred. */
  cells?: number;
  /** Real documents: what the card's chip says ("v3"), as `id` is the database id. */
  label?: string;
};

/** Every saved version of the practice thesis, newest first. */
export const practiceHistory: HistoryEntry[] = [
  { id: 'v3', parents: ['v2', 'b1'], line: 'main', createdAt: '2026-12-16T15:50:00Z', by: ben, message: "Merge Ben's background", tag: 'Main', when: 'Today, 3:50 PM', main: true, changes: [[BACKGROUND[0], BACKGROUND[1]], [PHOTOS[2], BOTH]] },
  { id: 'c1', parents: ['v2'], line: 'carl', createdAt: '2026-12-16T15:40:00Z', by: carl, message: 'Add the expected results', tag: "Carl's draft", when: 'Today, 3:40 PM', main: false, changes: [[RESULTS[0], RESULTS[1]]] },
  { id: 'b1', parents: ['v1'], line: 'ben', createdAt: '2026-12-16T15:25:00Z', by: ben, message: 'Write the background', when: 'Today, 3:25 PM', main: false, changes: [[BACKGROUND[0], BACKGROUND[1]], [PHOTOS[0], PHOTOS[1]]] },
  { id: 'v2', parents: ['v1', 'a1'], line: 'main', createdAt: '2026-12-16T14:10:00Z', by: ana, message: "Merge Ana's research design", when: 'Today, 2:10 PM', main: true, changes: [[PHOTOS[0], PHOTOS[2]]] },
  { id: 'a1', parents: ['v1'], line: 'ana', createdAt: '2026-12-16T13:15:00Z', by: ana, message: 'Use more photos', when: 'Today, 1:15 PM', main: false, changes: [[PHOTOS[0], PHOTOS[2]]] },
  { id: 'v1', parents: [], first: true, line: 'main', createdAt: '2026-12-14T10:00:00Z', by: ana, message: 'Create the outline', when: 'Monday', main: true, changes: [['', BACKGROUND[0]], ['', PHOTOS[0]], ['', RESULTS[0]]] },
];

/** The text and file of each version in practiceHistory. Ana's draft became version 2 as it was. */
const PRACTICE_SIDES: Record<string, PracticeVersion | 'v3'> = { v3: 'v3', c1: 'carl', b1: 'ben', v2: 'v2', a1: 'v2', v1: 'v1' };
export function practiceSide(id: string): ComparedSide {
  const version = PRACTICE_SIDES[id];
  return { doc: practiceText(version), file: version === 'v3' ? null : version, number: id.startsWith('v') ? Number(id.slice(1)) : null };
}

/* ── Reads ── */

/**
 * Invite links: /join/<code>. One that works and one that has expired, so
 * both screens can be seen.
 */
export type Invite = { code: string; project: string; from: Person; expired: boolean };
const invites: Invite[] = [
  { code: 'practice-7k2p', project: 'practice-thesis', from: ben, expired: false },
  { code: 'practice-old', project: 'practice-thesis', from: ben, expired: true },
];

export function listInvites(): Invite[] {
  return invites;
}

export function getInvite(code: string) {
  const invite = invites.find((i) => i.code === code);
  const project = invite && getProject(invite.project);
  return invite && project ? { ...invite, project } : undefined;
}

export function inviteFor(projectId: string) {
  return invites.find((i) => i.project === projectId && !i.expired);
}

export function listProjects(): Project[] {
  return projects.map(withInvite);
}

export function getProject(id: string): Project | undefined {
  const project = projects.find((p) => p.id === id);
  return project && withInvite(project);
}

function withInvite(p: Project): Project {
  return p.role === 'Owner' ? { ...p, inviteCode: inviteFor(p.id)?.code } : p;
}

/** Whether there's a practice document at this address. */
export function hasContent(projectId: string, documentId: string): boolean {
  return projectId === 'practice-thesis' && documentId === 'thesis-proposal';
}

export function getDocument(projectId: string, documentId: string) {
  const project = getProject(projectId);
  const document = project?.documents.find((d) => d.id === documentId);
  if (!project || !document || !hasContent(projectId, documentId)) return undefined;
  return { project, document };
}

/** The colour class for a person: their slot's --pc (app.css, .a1 to .a6). */
export const colour = (p: { slot: Slot }) => `a${p.slot}`;
