import { createBrowserClient } from '@supabase/ssr';
import { supabaseKey, supabaseUrl } from './config';

/** Supabase in the browser, sharing the session cookie with the server. */
export function createClient() {
  return createBrowserClient(supabaseUrl, supabaseKey, { auth: { detectSessionInUrl: false } });
}
