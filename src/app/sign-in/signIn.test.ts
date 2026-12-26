import { beforeEach, expect, test, vi } from 'vitest';

/** The projects the stand-in Supabase finds, or null when the look-up fails. */
let projects: { id: string }[] | null;
let wrongPassword: boolean;

const redirect = vi.hoisted(() => vi.fn());
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('@/lib/session', () => ({ startSession: vi.fn(), endSession: vi.fn() }));
vi.mock('@/lib/supabase/config', () => ({ hasSupabase: true, MIN_PASSWORD: 8 }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { signInWithPassword: async () => ({ error: wrongPassword ? { code: 'invalid_credentials' } : null }) },
    from: () => ({ select: () => ({ limit: async (n: number) => ({ data: projects?.slice(0, n) ?? null }) }) }),
  }),
}));

const { signIn } = await import('./actions');
const send = (next?: string) => {
  const form = new FormData();
  form.set('email', 'ben.tester@school.edu');
  form.set('password', 'made-up-password');
  if (next) form.set('next', next);
  return signIn({ status: 'idle' }, form);
};

beforeEach(() => {
  projects = [];
  wrongPassword = false;
  redirect.mockClear();
});

test('one project: straight to it', async () => {
  projects = [{ id: 'a' }];
  await send();
  expect(redirect).toHaveBeenCalledWith('/projects/a');
});

test.each([[[]], [[{ id: 'a' }, { id: 'b' }]], [[{ id: 'a' }, { id: 'b' }, { id: 'c' }]], [null]])('otherwise Your projects: %j', async (found) => {
  projects = found;
  await send();
  expect(redirect).toHaveBeenCalledWith('/projects');
});

test('a page you were on your way to comes first', async () => {
  projects = [{ id: 'a' }];
  await send('/join/abc');
  expect(redirect).toHaveBeenCalledWith('/join/abc');
});

test('a wrong password goes nowhere', async () => {
  projects = [{ id: 'a' }];
  wrongPassword = true;
  expect(await send()).toMatchObject({ status: 'error', field: 'password' });
  expect(redirect).not.toHaveBeenCalled();
});
