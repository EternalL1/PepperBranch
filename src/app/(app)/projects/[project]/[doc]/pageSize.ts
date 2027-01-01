/** A US Letter page with 1-inch margins, in points. */
const PAGE = { width: '612pt', minHeight: '792pt' };
const MARGIN = '72pt';

/**
 * Some converters leave the page's size or margins out of the file. docx-preview
 * then shrinks the page to its text, with the words against the edges: give it
 * a normal page instead. What a file does say is left alone.
 */
export function pageSize(style: CSSStyleDeclaration) {
  if (!style.width) Object.assign(style, PAGE);
  for (const side of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'] as const) style[side] ||= MARGIN;
}
