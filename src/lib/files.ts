/** The two kinds of file a document can be kept as, and what each is called on screen. */

export type FileKind = 'word' | 'sheet';

export const FILES = {
  word: {
    ext: 'docx',
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    app: 'Word',
    a: 'a Word file',
    google: 'Google Docs',
    copy: 'your Google Doc',
    export: 'Microsoft Word',
  },
  sheet: {
    ext: 'xlsx',
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    app: 'Excel',
    a: 'an Excel file',
    google: 'Google Sheets',
    copy: 'your Google Sheet',
    export: 'Microsoft Excel',
  },
} as const;

/** The kind of a file, from its name or its path in storage. Null for any other. */
export function kindOf(name: string | null | undefined): FileKind | null {
  if (!name) return null;
  if (/\.docx$/i.test(name)) return 'word';
  return /\.xlsx$/i.test(name) ? 'sheet' : null;
}
