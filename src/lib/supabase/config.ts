/**
 * Where the Supabase project lives. Both values are safe in the browser: the
 * publishable key only lets people do what the access rules in
 * supabase/migrations allow. The secret key never goes in this app.
 *
 * Until they're set (in .env.local, see .env.example), the app keeps running
 * on its stand-in sign-in and the sample projects.
 */
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const hasSupabase = Boolean(supabaseUrl && supabaseKey);

/** Shortest password we accept (Supabase's own minimum is lower). */
export const MIN_PASSWORD = 8;
