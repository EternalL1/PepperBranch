import { createClient } from '@supabase/supabase-js';
import { connection } from 'next/server';
import { hasSupabase, supabaseKey, supabaseUrl } from '@/lib/supabase/config';

/**
 * One small read a day (vercel.json, "crons"), so Supabase's free plan doesn't
 * pause the database after a week without visitors. It looks up an invite that
 * doesn't exist, which anyone may do, so it needs no sign-in and shows nothing.
 */
export async function GET() {
  await connection();
  if (!hasSupabase) return new Response('No database', { status: 503 });
  const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });
  const { error } = await supabase.rpc('invite_preview', { p_code: 'keep-alive' });
  if (error) console.error('Keep-alive failed:', error.message);
  return new Response(error ? 'Failed' : 'OK', { status: error ? 503 : 200 });
}
