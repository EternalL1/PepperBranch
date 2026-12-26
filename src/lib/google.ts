import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { FILES, type FileKind } from './files';

/**
 * Google Drive, with the narrowest access Google offers: `drive.file` lets
 * vDocs see only the files it made in your Drive, nothing else.
 *
 * Needs three server-only settings in .env.local: GOOGLE_CLIENT_ID and
 * GOOGLE_CLIENT_SECRET from Google Cloud, and GOOGLE_TOKEN_KEY, any long
 * random string, which encrypts the sign-ins stored in the database.
 */

export const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GOOGLE_TYPE = { word: 'application/vnd.google-apps.document', sheet: 'application/vnd.google-apps.spreadsheet' };
/** Google can export up to 10 MB, the same as our upload limit. */
const MAX_EXPORT = 10 * 1024 * 1024;

export const hasGoogle = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_TOKEN_KEY);

export const STATE_COOKIE = 'pb_google';

export function redirectUri(origin: string) {
  return `${origin}/google/callback`;
}

export class GoogleError extends Error {
  constructor(
    readonly problem: 'not-connected' | 'gone' | 'failed' | 'too-big',
    detail?: string,
  ) {
    super(detail ?? problem);
  }
}

// --- Stored sign-ins -------------------------------------------------------

function key() {
  return createHash('sha256').update(process.env.GOOGLE_TOKEN_KEY ?? '').digest();
}

function seal(text: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), data.toString('base64url')].join('.');
}

function unseal(sealed: string): string | null {
  const [v, iv, tag, data] = sealed.split('.');
  if (v !== 'v1' || !iv || !tag || !data) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** The Google account you connected, if any. */
export async function getGoogleAccount(supabase: SupabaseClient): Promise<{ email: string | null } | null> {
  if (!hasGoogle) return null;
  const { data } = await supabase.from('google_accounts').select('email').maybeSingle();
  return data ? { email: (data.email as string | null) ?? null } : null;
}

/** A short-lived Google access token for you, from your stored sign-in. */
async function accessToken(supabase: SupabaseClient): Promise<string> {
  const { data } = await supabase.from('google_accounts').select('token').maybeSingle();
  const refresh = data && unseal(data.token as string);
  if (!refresh) throw new GoogleError('not-connected');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: refresh,
      grant_type: 'refresh_token',
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (body.access_token) return body.access_token;
  // You took vDocs' access away in your Google account, or it expired.
  if (body.error === 'invalid_grant') {
    await supabase.from('google_accounts').delete().not('user_id', 'is', null);
    throw new GoogleError('not-connected');
  }
  throw new GoogleError('failed', `Google token refresh failed: ${res.status} ${body.error ?? ''}`);
}

/** Exchanges the code Google sent back for your sign-in, and stores it. */
export async function connect(supabase: SupabaseClient, userId: string, code: string, verifier: string, origin: string) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      code,
      code_verifier: verifier,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri(origin),
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; scope?: string; error?: string };
  if (!body.refresh_token || !body.access_token) throw new GoogleError('failed', `Google sign-in failed: ${res.status} ${body.error ?? 'no refresh token'}`);
  // You can untick Drive on Google's consent screen; then there's nothing to connect.
  if (!body.scope?.split(' ').includes(SCOPE)) throw new GoogleError('not-connected');

  const about = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: `Bearer ${body.access_token}` } });
  const email = about.ok ? (((await about.json()) as { user?: { emailAddress?: string } }).user?.emailAddress ?? null) : null;
  const { error } = await supabase.from('google_accounts').upsert({ user_id: userId, token: seal(body.refresh_token), email, updated_at: new Date().toISOString() });
  if (error) throw new GoogleError('failed', `Saving the Google sign-in failed: ${error.message}`);
}

/** Forgets your sign-in here and asks Google to cancel it too. */
export async function disconnect(supabase: SupabaseClient) {
  const { data } = await supabase.from('google_accounts').select('token').maybeSingle();
  const refresh = data && unseal(data.token as string);
  if (refresh) {
    await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: refresh }),
    }).catch(() => {});
  }
  await supabase.from('google_accounts').delete().not('user_id', 'is', null);
}

// --- Drive -----------------------------------------------------------------

/** Uploads a Word file to your Drive as a Google Doc, or an Excel file as a Google Sheet. Returns its id. */
export async function createGoogleDoc(supabase: SupabaseClient, name: string, bytes: Uint8Array, kind: FileKind): Promise<string> {
  const token = await accessToken(supabase);
  const boundary = `pb${randomBytes(12).toString('hex')}`;
  const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, mimeType: GOOGLE_TYPE[kind] })}\r\n--${boundary}\r\nContent-Type: ${FILES[kind].type}\r\n\r\n`;
  const body = Buffer.concat([Buffer.from(head), Buffer.from(bytes), Buffer.from(`\r\n--${boundary}--`)]);
  const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  const out = (await res.json().catch(() => ({}))) as { id?: string };
  if (!res.ok || !out.id) throw new GoogleError('failed', `Creating the Google Doc failed: ${res.status}`);
  return out.id;
}

/** Whether a Google Doc is gone: deleted, in the bin, or in another account than the one connected now. */
export async function isGoogleDocGone(supabase: SupabaseClient, fileId: string): Promise<boolean> {
  return isGone(await accessToken(supabase), fileId);
}

async function isGone(token: string, fileId: string): Promise<boolean> {
  const meta = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=trashed`, { headers: { Authorization: `Bearer ${token}` } });
  return meta.status === 404 || (meta.ok && !!((await meta.json()) as { trashed?: boolean }).trashed);
}

/** Your Google Doc as a Word file, or your Google Sheet as an Excel file. */
export async function exportGoogleDoc(supabase: SupabaseClient, fileId: string, kind: FileKind): Promise<Uint8Array> {
  const token = await accessToken(supabase);
  if (await isGone(token, fileId)) throw new GoogleError('gone');
  const id = encodeURIComponent(fileId);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=${encodeURIComponent(FILES[kind].type)}`, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 404) throw new GoogleError('gone');
  if (res.status === 403) {
    const reason = await res.text();
    if (/exportSizeLimitExceeded/.test(reason)) throw new GoogleError('too-big');
  }
  if (!res.ok) throw new GoogleError('failed', `Exporting the Google Doc failed: ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength > MAX_EXPORT) throw new GoogleError('too-big');
  return bytes;
}

/** What to tell you when Google Drive didn't work. */
export function googleMessage(e: GoogleError, kind: FileKind): string {
  const { google, copy, a } = FILES[kind];
  switch (e.problem) {
    case 'not-connected':
      return 'vDocs can’t reach your Google Drive any more. Connect it again, then try again.';
    case 'gone':
      return `Your ${google} copy was deleted or moved to the bin. Open your draft in ${google} again to make a new copy.`;
    case 'too-big':
      return `Y${copy.slice(1)} is too big to bring back; the most is 10 MB as ${a}.`;
    default:
      return 'Google Drive didn’t answer. Try again in a moment.';
  }
}

export function googleDocUrl(fileId: string, kind: FileKind) {
  return `https://docs.google.com/${kind === 'sheet' ? 'spreadsheets' : 'document'}/d/${encodeURIComponent(fileId)}/edit`;
}
