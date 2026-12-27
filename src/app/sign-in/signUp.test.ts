import { beforeEach, expect, test, vi } from 'vitest';
import { PRIVACY_UPDATED, TERMS_UPDATED } from '@/lib/legal';

const redirect = vi.hoisted(() => vi.fn());
const create = vi.hoisted(() => vi.fn(async (account: { options: { data: unknown } }) => ({ data: { session: account }, error: null })));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('@/lib/session', () => ({ startSession: vi.fn(), endSession: vi.fn() }));
vi.mock('@/lib/supabase/config', () => ({ hasSupabase: true, MIN_PASSWORD: 8 }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { signUp: create } }) }));

const { signUp } = await import('./actions');
const send = (agree: boolean) => {
  const form = new FormData();
  form.set('email', 'ben.tester@school.edu');
  form.set('password', 'made-up-password');
  if (agree) form.set('agree', 'on');
  return signUp({ status: 'idle' }, form);
};

beforeEach(() => {
  redirect.mockClear();
  create.mockClear();
});

test('without the tick, no account is made', async () => {
  expect(await send(false)).toMatchObject({ status: 'error', field: 'agree', email: 'ben.tester@school.edu' });
  expect(create).not.toHaveBeenCalled();
});

test('the account keeps what you agreed to, and when', async () => {
  await send(true);
  expect(create.mock.calls[0][0].options.data).toEqual({ agreed: { at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/), terms: TERMS_UPDATED, privacy: PRIVACY_UPDATED } });
  expect(redirect).toHaveBeenCalledWith('/projects');
});
