import { NextRequest } from 'next/server';
import { beforeEach, expect, test, vi } from 'vitest';

let signedIn: boolean;
const signOut = vi.hoisted(() => vi.fn(async () => ({ error: new Error('Supabase is down') })));
vi.mock('./config', () => ({ hasSupabase: true, supabaseUrl: 'https://made-up.supabase.co', supabaseKey: 'made-up' }));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({ auth: { signOut, getClaims: async () => ({ data: signedIn ? { claims: { sub: 'a' } } : null }) } }),
}));

const { IDLE_LIMIT, updateSession } = await import('./proxy');
const visit = (ago?: number, page = '/projects', headers = {}) =>
  updateSession(
    new NextRequest(`https://vdocs.test${page}`, { headers: { ...headers, cookie: `sb-made-up-auth-token.0=token${ago === undefined ? '' : `; vdocs-seen=${Date.now() - ago}`}` } }),
  );

beforeEach(() => {
  signedIn = true;
  signOut.mockClear();
});

test('the first visit starts the clock', async () => {
  expect(Number((await visit()).cookies.get('vdocs-seen')?.value)).toBeGreaterThan(Date.now() - 5000);
  expect(signOut).not.toHaveBeenCalled();
});

test('a visit within the limit starts it again', async () => {
  expect(Number((await visit(IDLE_LIMIT - 60_000)).cookies.get('vdocs-seen')?.value)).toBeGreaterThan(Date.now() - 5000);
  expect(signOut).not.toHaveBeenCalled();
});

test('after the limit you’re signed out here, even when Supabase can’t be reached', async () => {
  const response = await visit(IDLE_LIMIT + 1000);
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(response.cookies.get('sb-made-up-auth-token.0')?.value).toBe('');
  expect(response.cookies.get('vdocs-seen')?.value).toBe('');
  // The page behind it doesn't see the old session either.
  expect(response.headers.get('x-middleware-request-cookie') ?? '').not.toContain('token');
});

test('a button on a page left open gets no session, and the page isn’t reloaded', async () => {
  const response = await visit(IDLE_LIMIT + 1000, '/projects', { 'next-action': 'a' });
  expect(response.headers.get('x-middleware-request-cookie') ?? '').not.toContain('token');
  expect(response.cookies.getAll()).toEqual([]);
});

test('signing in from a page left open starts fresh', async () => {
  expect((await visit(IDLE_LIMIT + 1000, '/sign-in', { 'next-action': 'a' })).cookies.get('vdocs-seen')?.value).toBe('');
});

test('signed out: the old time is dropped, so the next sign-in starts fresh', async () => {
  signedIn = false;
  expect((await visit(60_000)).cookies.get('vdocs-seen')?.value).toBe('');
});
