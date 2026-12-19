import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { io } from 'next/cache';
import { cookies } from 'next/headers';
import { supabaseKey, supabaseUrl } from './config';

/**
 * Supabase for server components, server actions and route handlers, signed
 * in as whoever's session cookie came with the request. Make a new one per
 * request; never share it.
 */
export async function createClient() {
  const store = await cookies();
  // Supabase reads the clock (session expiry), which only makes sense for a real request.
  await io();
  return createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        // Pages can't set cookies while they render. That's fine: proxy.ts
        // refreshes the session before the page runs, and actions can set them.
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {}
      },
    },
  });
}
