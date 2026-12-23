import { expect, it } from 'vitest';
import { safeNext } from './safeNext';

it('keeps a path on this site, with its query', () => {
  expect(safeNext('/projects/a/b?tab=reviews#x')).toBe('/projects/a/b?tab=reviews#x');
});

it('never leaves this site', () => {
  for (const bad of ['//evil.com', '/\\evil.com', '/\t/evil.com', '/\n\\evil.com', '/.//evil.com', '/a/..//evil.com', 'https://evil.com', 'javascript:alert(1)', '', null, undefined])
    expect(safeNext(bad)).toBe('/projects');
});
