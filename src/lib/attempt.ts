import { unstable_rethrow } from 'next/navigation';

/** Marks the error an action ends with when you're signed out (supabase/signedIn.ts). The digest is all of it the browser gets. */
export const SIGNED_OUT = 'signed-out';
export const SIGN_IN_AGAIN = 'You’re signed out. Sign in again in a new tab, then come back here and try again.';
const NOT_REACHED = 'We couldn’t reach vDocs, so this may not have worked. Check your connection and try again.';

/**
 * Runs a server action. If it can't be reached, breaks, or you're signed out,
 * `failed` turns the reason into the answer the caller expects, so the page and
 * what you typed on it stay. Otherwise the whole page becomes an error.
 */
export async function attempt<T, F>(work: () => Promise<T>, failed: (message: string) => F): Promise<T | F> {
  try {
    return await work();
  } catch (e) {
    // How an action opens the next page.
    unstable_rethrow(e);
    console.error(e);
    return failed((e as { digest?: string } | null)?.digest === SIGNED_OUT ? SIGN_IN_AGAIN : NOT_REACHED);
  }
}
