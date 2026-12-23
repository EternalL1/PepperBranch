# vDocs

Like GitHub, but for documents. A group writes in Word or Google Docs, each person in their own private draft, and vDocs brings the changes together into one paper.

**Live:** [vdocs-write.vercel.app](https://vdocs-write.vercel.app)

- **Private drafts:** nobody else can change yours.
- **Side-by-side changes:** see what's different before it goes in.
- **Merging, paragraph by paragraph:** you choose only when two people changed the same one.
- **Reviews:** the project's owner can check drafts before they're merged.
- **History:** every version is kept, and earlier ones can be brought back.

Built with Next.js, Supabase and Tailwind CSS.

## Running it

```bash
npm install
npm run dev
```

Without Supabase the app runs on a stand-in: any email signs you straight in, and you see the sample projects.

### Connecting Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Make a file named `.env.local` with the project URL and publishable key (dashboard → **Connect**, or Project Settings → API). Never put the secret key in this file:

   ```
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
   ```
3. Open the SQL editor and run every file in `supabase/migrations/` once, in order of its name.
4. Authentication → URL Configuration: set **Site URL** to `http://localhost:3000` and add `http://localhost:3000/**` under **Redirect URLs** (add your deployed address too, later).
5. Authentication → Sign In / Providers → **Email**: turn **Confirm email** off for now. Supabase's built-in email sender only sends a couple of emails an hour, and only to your Supabase team. Turn it back on once you've set up your own email provider.
6. For **Forgot your password?** to reach everyone, set up your own email provider (Authentication → Emails → SMTP Settings). Then, in the **Reset password** template, point the link at the app, so it works on any device:

   ```html
   <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/new-password">Set a new password</a>
   ```
7. Restart `npm run dev`. People sign in with an email and password, and your projects come from the database.

### Optional settings

Add these to `.env.local`, and to your host's environment settings when you deploy. All of them are server-only, so never prefix them with `NEXT_PUBLIC_`.

| Setting | What it's for |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Docs: from Google Cloud → Google Auth Platform → Clients, a Web application client. The redirect URI is `<your address>/google/callback`. |
| `GOOGLE_TOKEN_KEY` | Any long random string (`openssl rand -base64 32`). It encrypts the Google sign-ins stored in the database. Keep it the same, or everyone has to reconnect. |
| `CONTACT_EMAIL` | The contact address shown on `/privacy` and `/terms`. |

Without the three Google settings, the Google Docs card stays hidden.

## Checks

```bash
npm run typecheck
npm run lint
npm test
```

GitHub runs the same three on every pull request (`.github/workflows/checks.yml`). Merging to `main` deploys to Vercel.

## Where things are

| Folder | What's in it |
| --- | --- |
| `src/app` | The pages, and the server actions behind them |
| `src/lib/versioning` | Comparing, matching and merging documents, with its tests |
| `src/lib/supabase` | Signing in and talking to the database |
| `supabase/migrations` | The database: tables, access rules and functions |
| `design` | The colour theme the app uses (`theme.css`), and the first mockups of each screen |
