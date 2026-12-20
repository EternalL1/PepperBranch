# PepperBranch

# Version control for Documents

## Running it

```bash
npm install
npm run dev
```

Without Supabase the app runs on a stand-in: any email signs you straight in, and you see the sample projects.

### Connecting Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key (dashboard → **Connect**, or Project Settings → API). Never put the secret key in this file.
3. Open the SQL editor, paste all of `supabase/migrations/20261219000000_init.sql`, and run it once.
4. Authentication → URL Configuration: set **Site URL** to `http://localhost:3000` and add `http://localhost:3000/**` under **Redirect URLs** (add your deployed address too, later).
5. Authentication → Sign In / Providers → **Email**: turn **Confirm email** off for now. Supabase's built-in email sender only sends a couple of emails an hour, and only to your Supabase team. Turn it back on once you've set up your own email provider.
6. Restart `npm run dev`. People sign in with an email and password, and your projects come from the database.

