import { NextResponse, type NextRequest } from 'next/server';
import { SIGN_IN_AGAIN } from '@/lib/attempt';
import { getComparison } from '@/lib/data';
import { createClient } from '@/lib/supabase/server';
import { getClaimedUser } from '@/lib/supabase/user';

const GONE = 'This version can’t be compared. It may have been deleted. Reload the page to see what’s there now.';
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

/**
 * What ?version=<id> changed or, with &against=current, how the current
 * version differs from it. A route, not a server action: actions wait for each
 * other, so opening several versions quickly would load them one by one.
 */
export async function GET(request: NextRequest, ctx: RouteContext<'/projects/[project]/[doc]/history/compare'>) {
  const { project, doc } = await ctx.params;
  const version = request.nextUrl.searchParams.get('version') ?? '';
  const against = request.nextUrl.searchParams.get('against') === 'current' ? 'current' : 'before';
  if (!(await getClaimedUser(await createClient()))) return answer({ error: SIGN_IN_AGAIN }, 401);
  const found = [project, doc, version].every((id) => ID.test(id)) ? await getComparison(project, doc, version, against) : undefined;
  return found ? answer(found) : answer({ error: GONE }, 404);
}
