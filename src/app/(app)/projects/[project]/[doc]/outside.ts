/** What's in the file itself (a font, a picture bullet), or in the drawing. */
const INSIDE = /url\(\s*["']?(?:data:|blob:|#)[^)]*\)/gi;
const STRINGS = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g;

/** Whether a style's value would load something from another site, or hides what it does behind escapes. */
export function outside(value: string): boolean {
  const rest = value.replace(INSIDE, '');
  return /\b(?:url|src|image|image-set|cross-fade)\(/i.test(rest) || rest.replace(STRINGS, '').includes('\\');
}

/** Takes out whatever would contact another site: that site would learn who opened the paper, and when. */
export function keepInside(style: CSSStyleDeclaration) {
  // An empty value is one the browser can't work out yet, so it can't be checked.
  for (const name of [...style]) if (!style.getPropertyValue(name) || outside(style.getPropertyValue(name))) style.removeProperty(name);
}

/** The same for the styles written on the drawn elements themselves. Before they're in the page: once there, they load. */
export function keepElementsInside(root: HTMLElement) {
  for (const el of root.querySelectorAll<HTMLElement | SVGElement>('[style]')) keepInside(el.style);
  for (const el of root.querySelectorAll('svg, svg *')) for (const { name, value } of [...el.attributes]) if (name !== 'style' && name !== 'href' && outside(value)) el.removeAttribute(name);
}
