/**
 * The document model shared by the editor, diff, merge and history.
 *
 * A document is an ordered list of blocks (headings and paragraphs). Every
 * block carries a permanent id: it survives edits, moves, splits and pastes,
 * so two versions of a document can be compared paragraph by paragraph.
 */

export type BlockType = 'paragraph' | 'heading';

/** A run of text with the same formatting. */
export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

export interface Block {
  id: string;
  type: BlockType;
  /** Heading level, 1–3. Only set on headings. */
  level?: 1 | 2 | 3;
  runs: Run[];
  /**
   * Fingerprints of the pictures in the paragraph, from a Word file, so a
   * picture swapped for another counts as a change even when its text (the
   * alt text) is the same.
   */
  image?: string;
  /**
   * A stamp that's new each time an upload changes the paragraph's footnotes
   * or endnotes, whose text isn't in `runs`. None means they're as they were
   * when the paragraph was first saved.
   */
  notes?: string;
  /**
   * Spreadsheets (lib/xlsx) are documents too: a heading for each sheet, then
   * a paragraph for each row that has anything in it. `cells` marks a row, and
   * `row` is its number in the sheet. Its `runs` hold the same values as text.
   */
  cells?: Cell[];
  row?: number;
  /** On a workbook's first sheet: what else the file has that Google Sheets may change, like "charts". */
  extras?: string;
}

/** Column (from 0), what the cell shows, and its formula if it has one. */
export type Cell = [column: number, text: string, formula?: string];

export type Doc = Block[];

/** The plain text of a block, without formatting. */
export function blockText(block: Block): string {
  return block.runs.map((r) => r.text).join('');
}

/**
 * A string that changes when, and only when, the block's formatting changes:
 * its type, heading level, where bold and italic start and end, and its pictures.
 */
export function formatKey(block: Block): string {
  const runs = normalizeRuns(block.runs).map((r) => `${r.text.length}:${r.bold ? 'b' : ''}${r.italic ? 'i' : ''}`);
  return `${block.type}${block.level ?? ''}|${runs.join(',')}${block.image ? `|${block.image}` : ''}`;
}

/** True when two blocks have the same text, type and formatting. Footnotes don't count: they merge on their own, beside the words. */
export function sameBlock(a: Block, b: Block): boolean {
  return blockText(a) === blockText(b) && formatKey(a) === formatKey(b);
}

/** Merge neighbouring runs that share formatting and drop empty runs. */
export function normalizeRuns(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (!r.text) continue;
    const last = out[out.length - 1];
    if (last && !!last.bold === !!r.bold && !!last.italic === !!r.italic) {
      last.text += r.text;
    } else {
      out.push({ text: r.text, ...(r.bold ? { bold: true } : {}), ...(r.italic ? { italic: true } : {}) });
    }
  }
  return out;
}
