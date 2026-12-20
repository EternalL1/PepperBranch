import type { SupabaseClient } from '@supabase/supabase-js';

export type ClaimedUser = { id: string; email: string | null };

/**
 * Who the sign-in cookie belongs to, checked here rather than by asking
 * Supabase: the project signs its tokens with a public key (ES256), so
 * getClaims() verifies the signature itself and only fetches the key once
 * every 10 minutes. A token is trusted until it expires (an hour at most);
 * the database checks it again on every query, so access rules still hold.
 */
export async function getClaimedUser(supabase: SupabaseClient): Promise<ClaimedUser | null> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims.sub) return null;
  const email = data.claims.email;
  return { id: data.claims.sub, email: typeof email === 'string' && email ? email : null };
}
