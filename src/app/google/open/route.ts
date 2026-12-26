import { NextResponse, type NextRequest } from 'next/server';
import { getMyDraft } from '@/lib/data';
import { GoogleError, createGoogleDoc, googleDocUrl, hasGoogle, isGoogleDocGone } from '@/lib/google';
import { createClient } from '@/lib/supabase/server';

/**
 * Opens your draft in Google Docs, or Google Sheets for a spreadsheet. The first time, and whenever the draft
 * changed some other way since, it copies the draft's file into your
 * Drive as a Google file; after that it opens the same copy. If you deleted
 * that copy, it makes a new one.
 *
 * A form posts here, so it opens in a new tab and only this site can start it.
 */
export async function POST(request: NextRequest) {
  if (!hasGoogle) return new NextResponse('Google Drive isn’t set up on this site yet.', { status: 404 });
  if (request.headers.get('origin') !== request.nextUrl.origin) return new NextResponse('Open it from your draft’s page.', { status: 403 });
  const form = await request.formData();
  const [project, doc, draft] = ['project', 'document', 'draft'].map((k) => String(form.get(k) ?? ''));
  const back = (problem: string) => NextResponse.redirect(new URL(`/projects/${project}/${doc}/write/${draft}?google=${problem}`, request.url), 303);

  const found = await getMyDraft(project, doc, draft);
  if (!found) return new NextResponse('This draft couldn’t be found.', { status: 404 });
  const { draft: d, document } = found;
  if (d.status !== 'open' && d.status !== 'sent_back') return back('locked');
  if (!d.file) return back('no-file');
  const supabase = await createClient();
  if (d.google?.current) {
    try {
      if (!(await isGoogleDocGone(supabase, d.google.file))) return NextResponse.redirect(googleDocUrl(d.google.file, d.file.kind), 303);
    } catch (e) {
      if (!(e instanceof GoogleError)) throw e;
      // Google didn't answer us, but the copy may well open for you.
      if (e.problem === 'failed') return NextResponse.redirect(googleDocUrl(d.google.file, d.file.kind), 303);
      return back(e.problem);
    }
  }

  const { data: version } = await supabase.from('versions').select('file').eq('id', d.file.download).single();
  const { data: blob } = version?.file ? await supabase.storage.from('files').download(version.file as string) : { data: null };
  if (!blob) return back('failed');
  try {
    const id = await createGoogleDoc(supabase, `${document.title} – ${d.name}`.slice(0, 200), new Uint8Array(await blob.arrayBuffer()), d.file.kind);
    const { error } = await supabase.rpc('set_draft_google', { p_draft: d.id, p_file: id, p_from: d.file.download });
    if (error) {
      console.error('Saving the Google Doc failed:', error.message);
      return back('failed');
    }
    return NextResponse.redirect(googleDocUrl(id, d.file.kind), 303);
  } catch (e) {
    if (!(e instanceof GoogleError)) throw e;
    if (e.problem === 'failed') console.error(e.message);
    return back(e.problem);
  }
}
