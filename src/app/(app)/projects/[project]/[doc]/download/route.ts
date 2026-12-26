import { NextResponse, type NextRequest } from 'next/server';
import { FILES, kindOf } from '@/lib/files';
import { PRACTICE_VERSIONS } from '@/lib/demo';
import { isSample } from '@/lib/sample';
import { createClient } from '@/lib/supabase/server';

/**
 * Downloads the Word or Excel file of the newest main version, or of ?version=<id>.
 * The database and storage only show it to the project's members; the link
 * it sends you to works for one minute.
 *
 * With ?link, it answers with the storage link itself (for five minutes), so
 * the browser can fetch just the parts of the file it needs (wordFile.ts).
 */
export async function GET(request: NextRequest, ctx: RouteContext<'/projects/[project]/[doc]/download'>) {
  const { project, doc } = await ctx.params;
  const version = request.nextUrl.searchParams.get('version');
  if (isSample(project) || isSample(doc)) {
    // The practice thesis's files come with the app (public/practice).
    const file = version ?? 'v2';
    if (!PRACTICE_VERSIONS.some((v) => v === file)) return new NextResponse('There’s no Word file for this version.', { status: 404 });
    const url = `/practice/thesis-proposal-${file}.docx`;
    return request.nextUrl.searchParams.has('link') ? NextResponse.json({ url }) : NextResponse.redirect(new URL(url, request.url), 303);
  }
  const supabase = await createClient();
  let query = supabase.from('versions').select('number, file, documents!inner(title, project_id)').eq('document_id', doc).eq('documents.project_id', project);
  query = version ? query.eq('id', version) : query.is('draft_id', null).order('number', { ascending: false }).limit(1);
  const { data } = await query.maybeSingle();
  const file = data?.file as string | null | undefined;
  if (!data || !file) return new NextResponse('There’s no file for this version.', { status: 404 });

  const title = (data.documents as unknown as { title: string }).title;
  const name = `${title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Document'}${data.number ? ` v${data.number}` : ''}.${FILES[kindOf(file) ?? 'word'].ext}`;
  const parts = request.nextUrl.searchParams.has('link');
  const { data: signed, error } = await supabase.storage.from('files').createSignedUrl(file, parts ? 300 : 60, parts ? undefined : { download: name });
  if (error || !signed) {
    console.error('Download link failed:', error?.message);
    return new NextResponse('The file couldn’t be fetched. Try again in a moment.', { status: 502 });
  }
  if (parts) return NextResponse.json({ url: signed.signedUrl }, { headers: { 'Cache-Control': 'private, no-store' } });
  return NextResponse.redirect(signed.signedUrl, 303);
}
