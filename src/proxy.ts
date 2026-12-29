import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/proxy';

/** Runs before every page: renews the Supabase sign-in (see lib/supabase/proxy.ts). */
export function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Not for static files, images, the icon or the files search engines and AI tools read: they don't need a session.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt|sitemap.xml|llms.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
