import { createClient } from '@supabase/supabase-js';
import { beforeEach, expect, test, vi } from 'vitest';

/** What the stand-in Supabase answers, and which reset emails it was asked for. */
let account: boolean | null | 'missing';
let recover: { status: number; body: object };
let asked: string[];

vi.mock('next/headers', () => ({ headers: async () => new Headers({ origin: 'http://localhost' }) }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/lib/session', () => ({ startSession: vi.fn(), endSession: vi.fn() }));
vi.mock('@/lib/supabase/config', () => ({ hasSupabase: true, MIN_PASSWORD: 8 }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () =>
    createClient('http://supabase.test', 'key', {
      auth: { persistSession: false },
      global: {
        fetch: async (url, init) => {
          if (String(url).includes('/rpc/has_account'))
            return account === 'missing' ? Response.json({ message: 'no function' }, { status: 404 }) : Response.json(account);
          asked.push(JSON.parse(String(init?.body)).email);
          return Response.json(recover.body, { status: recover.status });
        },
      },
    }),
}));

const { sendReset } = await import('./actions');
const send = (email: string) => {
  const form = new FormData();
  form.set('email', email);
  return sendReset({ status: 'idle' }, form);
};
const email = 'ben.tester@school.edu';

beforeEach(() => {
  account = true;
  recover = { status: 200, body: {} };
  asked = [];
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

test('emails a link to an address with an account', async () => {
  expect(await send(email)).toEqual({ status: 'sent', email, sure: true });
  expect(asked).toEqual([email]);
});

test('says when no account uses the address, and sends nothing', async () => {
  account = false;
  expect(await send(email)).toMatchObject({ status: 'error', field: 'email', message: expect.stringContaining('No vDocs account') });
  expect(asked).toEqual([]);
});

test('carries on without knowing when there were too many checks, or the check fails', async () => {
  for (account of [null, 'missing'] as const) expect(await send(email)).toEqual({ status: 'sent', email, sure: false });
  expect(asked).toHaveLength(2);
});

test('asking again too soon says the link is on its way', async () => {
  recover = { status: 429, body: { code: 'over_email_send_rate_limit', msg: 'For security purposes, you can only request this after 42 seconds.' } };
  expect(await send(email)).toMatchObject({ status: 'sent' });
});

test('the hourly email limit is an error', async () => {
  recover = { status: 429, body: { code: 'over_email_send_rate_limit', msg: 'email rate limit exceeded' } };
  expect(await send(email)).toMatchObject({ status: 'error', message: expect.stringContaining('too many were sent') });
});

test('an address that isn’t one never reaches the database', async () => {
  for (const bad of ["' or 1=1 --", '<script>alert(1)</script>', 'a b@c.d', '']) expect(await send(bad)).toMatchObject({ status: 'error', field: 'email' });
  expect(asked).toEqual([]);
});
