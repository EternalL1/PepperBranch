import 'server-only';
import { SIGNED_OUT } from '@/lib/attempt';
import { createClient } from './server';
import { getClaimedUser } from './user';

/** Supabase for an action that needs you signed in. If you aren't, it ends the action, and `attempt` in the browser asks you to sign in. */
export async function signedInClient() {
  const supabase = await createClient();
  if (!(await getClaimedUser(supabase))) throw Object.assign(new Error('Signed out'), { digest: SIGNED_OUT });
  return supabase;
}
