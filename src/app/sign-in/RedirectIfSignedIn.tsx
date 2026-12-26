import { redirect } from 'next/navigation';
import { homePath } from '@/lib/home';
import { getSignedInEmail } from '@/lib/session';
import { hasSupabase } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

/**
 * Sends you on to your project, or your projects, if you're already signed in. Render it inside
 * <Suspense>: it reads the session cookie, and only this check waits for the
 * request, so the rest of the page is still prerendered.
 */
export async function RedirectIfSignedIn() {
  if (await getSignedInEmail()) redirect(hasSupabase ? await homePath(await createClient()) : '/projects');
  return null;
}
