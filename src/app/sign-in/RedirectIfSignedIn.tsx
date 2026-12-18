import { redirect } from 'next/navigation';
import { getSignedInEmail } from '@/lib/session';

/**
 * Sends you on to your projects if you're already signed in. Render it inside
 * <Suspense>: it reads the session cookie, and only this check waits for the
 * request, so the rest of the page is still prerendered.
 */
export async function RedirectIfSignedIn() {
  if (await getSignedInEmail()) redirect('/projects');
  return null;
}
