import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { GUIDES } from './guides';

test('every guide has its page, and search engines and AI tools are told about it', () => {
  const sitemap = readFileSync('src/app/sitemap.xml', 'utf8');
  const llms = readFileSync('public/llms.txt', 'utf8');
  for (const [slug, { title }] of Object.entries(GUIDES)) {
    expect(existsSync(`src/app/guides/${slug}/page.tsx`), slug).toBe(true);
    expect(sitemap).toContain(`<loc>https://vdocs.site/guides/${slug}</loc>`);
    expect(llms).toContain(`[${title}](https://vdocs.site/guides/${slug})`);
  }
});
