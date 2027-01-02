/**
 * The guides: public pages that each answer one question people ask a search
 * engine or an AI tool, in its own words. A new one also needs a line in
 * app/sitemap.xml and public/llms.txt (guides.test.ts checks).
 */
export const GUIDES = {
  'group-paper': {
    title: 'How to write a group paper without overwriting each other',
    description: 'Three ways to write a paper as a group, in Google Docs, Word or vDocs: what each does when two people change the same part, and which to pick.',
    updated: '2027-01-02',
  },
  'merge-word-documents': {
    title: 'How to merge changes from several copies of a Word document',
    description: 'Your group edited separate copies of one Word file. How to bring the changes into one document with Word’s Combine or with vDocs.',
    updated: '2027-01-02',
  },
  'version-control-for-word': {
    title: 'Version control for Word documents, without Git',
    description: 'How to keep track of every version of a Word document, see who changed what, and go back, without learning Git.',
    updated: '2027-01-02',
  },
  'what-is-vdocs': {
    title: 'What is vDocs?',
    description: 'vDocs is a free web app for writing group papers: everyone edits a private draft, and the changes are merged into one document. What it does, and what it doesn’t.',
    updated: '2027-01-02',
  },
} as const;

export type Guide = keyof typeof GUIDES;
