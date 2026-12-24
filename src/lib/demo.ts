/*
 * DEMO DATA, until the database (Step 2).
 *
 * The sample projects from the design mockups, so every screen can be built
 * and clicked through now. You see them as Ben, the owner of Thesis Group 3.
 * The pages only read through the functions at the bottom; when Supabase
 * arrives, those become queries and the pages stay as they are.
 */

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
  /** `href` opens a real submitted draft; sample reviews leave it out. */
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
  /** From the database (true), or one of the sample projects below. */
  live?: boolean;
};

export const ben: Person = { name: 'Ben', slot: 1 };
export const ana: Person = { name: 'Ana', slot: 2 };
export const carl: Person = { name: 'Carl', slot: 3 };

const projects: Project[] = [
  {
    id: 'thesis-group-3',
    name: 'Thesis Group 3',
    about: 'Our survey on how students write papers together.',
    role: 'Owner',
    status: { label: '1 waiting for your review', due: true },
    members: [
      { ...ben, role: 'Owner' },
      { ...ana, role: 'Member' },
      { ...carl, role: 'Member' },
    ],
    documents: [
      { id: 'survey-paper', title: 'Survey paper', lastChange: 'Ana merged the methodology', lastBy: ana, drafts: 2, when: 'Today, 2:10 PM' },
      { id: 'interview-questions', title: 'Interview questions', lastChange: 'Carl restored an earlier version', drafts: 0, when: 'Yesterday' },
      { id: 'consent-form', title: 'Consent form', lastChange: 'Ben created the document', drafts: 0, when: 'Monday' },
    ],
    reviews: [{ title: 'Add the first results', by: carl, document: 'Survey paper', note: 'Merges without conflicts.' }],
    policy: 'owner',
    updated: 'Today, 2:10 PM',
    thumb: { slot: 2, mark: 2 },
  },
  {
    id: 'optics-lab-report',
    name: 'Optics lab report',
    about: 'Lab 4: measuring the speed of light with a rotating mirror.',
    role: 'Member',
    status: { label: 'Your draft is open' },
    members: [
      { name: 'Maya', slot: 1, role: 'Owner' },
      { name: 'Ben', slot: 2, role: 'Member' },
      { name: 'Leo', slot: 3, role: 'Member' },
      { name: 'Priya', slot: 4, role: 'Member' },
    ],
    documents: [{ id: 'lab-report', title: 'Lab report', lastChange: 'Maya created the document', drafts: 1, when: 'Yesterday' }],
    reviews: [],
    policy: 'anyone',
    updated: 'Yesterday',
    thumb: { slot: 1, mark: 3 },
  },
  {
    id: 'reading-group-notes',
    name: 'Reading group notes',
    about: 'Weekly summaries for the history of science seminar.',
    role: 'Member',
    members: [
      { name: 'Sofia', slot: 1, role: 'Owner' },
      { name: 'Ben', slot: 2, role: 'Member' },
    ],
    documents: [
      { id: 'week-6', title: 'Week 6: Galileo', lastChange: 'Sofia merged the summary', drafts: 0, when: 'Last week' },
      { id: 'week-5', title: 'Week 5: Kepler', lastChange: 'Ben merged the notes', drafts: 0, when: 'Last week' },
      { id: 'week-4', title: 'Week 4: Copernicus', lastChange: 'Sofia merged the summary', drafts: 0, when: '2 weeks ago' },
      { id: 'week-3', title: 'Week 3: Ptolemy', lastChange: 'Ben merged the notes', drafts: 0, when: '3 weeks ago' },
      { id: 'week-2', title: 'Week 2: Aristotle', lastChange: 'Sofia merged the summary', drafts: 0, when: '4 weeks ago' },
      { id: 'week-1', title: 'Week 1: Introductions', lastChange: 'Sofia created the document', drafts: 0, when: '5 weeks ago' },
    ],
    reviews: [],
    policy: 'anyone',
    updated: 'Last week',
    thumb: { slot: 4, mark: 1 },
  },
];

/* ── The one document with content: Ben's draft of the survey paper ── */

export type Section = { id: string; heading: string; text: string };
export type DraftVersion = { note: string; when: string };

/** Ben's draft, as he left it. */
export const surveyDraft = {
  name: 'Write the introduction',
  by: ben,
  title: 'How students write papers together',
  /** The main version the draft was started from (see surveyHistory). */
  startedFrom: { version: 1 },
  sections: [
    { id: 'intro', heading: 'Introduction', text: 'Many students write papers in groups. Most share one online document and edit it at the same time.' },
    { id: 'method', heading: 'Methodology', text: 'We surveyed 50 students in April.' },
    { id: 'results', heading: 'Results', text: 'Results go here.' },
  ] satisfies Section[],
  versions: [
    { note: 'Fix the survey details', when: 'Today, 3:25 PM' },
    { note: 'Write the introduction', when: 'Today, 1:40 PM' },
  ] satisfies DraftVersion[],
};

/** Every saved version of the survey paper, newest first, for History. */
export type HistoryEntry = {
  id: string;
  by: Person;
  message: string;
  when: string;
  /** On the main document (a merge or the first version), or saved in a draft. */
  main: boolean;
  /** The graph (see lib/versioning/graph.ts): one parent, two for a merge (main first), none for the first version. */
  parents: string[];
  /** 'main', or whose draft it was saved in. */
  line: string;
  /** For ordering; `when` is what's shown. */
  createdAt: string;
  tag?: string;
  /** Each paragraph it changed: the old text ('' if new) and the new text. */
  changes: [before: string, after: string][];
  /** Main versions only: the whole document then, one paragraph per section, to compare with the current one. */
  text?: string[];
  /** Real documents: what the card's chip says ("v3"), as `id` is the database id. */
  label?: string;
  /** Real main versions: each paragraph that differs from the current main version, then and now ('' if missing). */
  compare?: { then: string; now: string }[];
};

/** The survey paper's sections, in order, for reading a version's text. */
export const surveySections = ['Introduction', 'Methodology', 'Results'];

export const surveyHistory: HistoryEntry[] = [
  { id: 'v3', parents: ['v2', 'b2'], line: 'main', createdAt: '2026-12-16T15:50:00Z', by: ben, message: "Merge Ben's introduction", tag: 'Main', when: 'Today, 3:50 PM', main: true, changes: [['Introduction goes here.', 'Many students write papers in groups. Most share one online document and edit it at the same time.'], ['We surveyed 120 students.', 'We surveyed 120 students in April.']], text: ['Many students write papers in groups. Most share one online document and edit it at the same time.', 'We surveyed 120 students in April.', 'Results go here.'] },
  { id: 'c1', parents: ['v2'], line: 'carl', createdAt: '2026-12-16T15:40:00Z', by: carl, message: 'Add the first results', tag: "Carl's draft", when: 'Today, 3:40 PM', main: false, changes: [['Results go here.', 'Most groups had lost work before.']] },
  { id: 'b2', parents: ['b1'], line: 'ben', createdAt: '2026-12-16T15:25:00Z', by: ben, message: 'Fix the survey details', when: 'Today, 3:25 PM', main: false, changes: [['We surveyed 50 students.', 'We surveyed 50 students in April.']] },
  { id: 'v2', parents: ['v1', 'a1'], line: 'main', createdAt: '2026-12-16T14:10:00Z', by: ana, message: "Merge Ana's methodology", when: 'Today, 2:10 PM', main: true, changes: [['We surveyed 50 students.', 'We surveyed 120 students.']], text: ['Introduction goes here.', 'We surveyed 120 students.', 'Results go here.'] },
  { id: 'b1', parents: ['v1'], line: 'ben', createdAt: '2026-12-16T13:40:00Z', by: ben, message: 'Write the introduction', when: 'Today, 1:40 PM', main: false, changes: [['Introduction goes here.', 'Many students write papers in groups. Most share one online document and edit it at the same time.']] },
  { id: 'a1', parents: ['v1'], line: 'ana', createdAt: '2026-12-16T13:15:00Z', by: ana, message: 'Update the survey size', when: 'Today, 1:15 PM', main: false, changes: [['We surveyed 50 students.', 'We surveyed 120 students.']] },
  { id: 'v1', parents: [], line: 'main', createdAt: '2026-12-14T10:00:00Z', by: ana, message: 'Create the outline', when: 'Monday', main: true, changes: [['', 'Introduction goes here.'], ['', 'We surveyed 50 students.'], ['', 'Results go here.']], text: ['Introduction goes here.', 'We surveyed 50 students.', 'Results go here.'] },
];

/* ── Reads: these become database queries ── */

/**
 * Invite links: /join/<code>. One that works and one that has expired, so
 * both screens can be seen. Codes become rows in the database later.
 */
export type Invite = { code: string; project: string; from: Person; expired: boolean };
const invites: Invite[] = [
  { code: 'tg3-7k2p', project: 'thesis-group-3', from: ben, expired: false },
  { code: 'tg3-old', project: 'thesis-group-3', from: ben, expired: true },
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

/** Only the survey paper has a draft to open; the other documents are listed but not written yet. */
export function hasContent(projectId: string, documentId: string): boolean {
  return projectId === 'thesis-group-3' && documentId === 'survey-paper';
}

export function getDocument(projectId: string, documentId: string) {
  const project = getProject(projectId);
  const document = project?.documents.find((d) => d.id === documentId);
  if (!project || !document || !hasContent(projectId, documentId)) return undefined;
  return { project, document };
}

/** The colour class for a person: their slot's --pc (app.css, .a1 to .a6). */
export const colour = (p: { slot: Slot }) => `a${p.slot}`;
