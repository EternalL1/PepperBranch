/**
 * Where to go after signing in: a path on this site, never somewhere else.
 * The address is parsed the way a browser would, because `//evil.com`,
 * `/\evil.com` and `/<tab>/evil.com` all leave the site.
 */
export function safeNext(next: unknown): string {
  if (typeof next !== 'string' || !next.startsWith('/')) return '/projects';
  try {
    const here = 'http://here.invalid';
    const url = new URL(next, here);
    // A path that normalises to `//…` would leave the site too.
    return url.origin === here && !url.pathname.startsWith('//') ? url.pathname + url.search + url.hash : '/projects';
  } catch {
    return '/projects';
  }
}
