# vDocs

Like GitHub, but for documents. A group writes in Word, Excel, Google Docs or Google Sheets, each person in their own private draft, and vDocs brings the changes together into one shared document.

**Live:** [vdocs.site](https://vdocs.site)

- **Private drafts:** nobody else can change yours.
- **Side-by-side changes:** see what's different before it goes in.
- **Merging, paragraph by paragraph:** you choose only when two people changed the same one.
- **Spreadsheets, cell by cell:** see which cells and rows changed. Two people's edits to the same spreadsheet can't be combined yet, so the second person starts again from the newest version.
- **Google Docs and Sheets:** open a draft there, edit it, and bring the changes back.
- **Reviews:** the project's owner can check drafts before they're merged.
- **History:** every version is kept, and earlier ones can be brought back.

New here? Play the short tutorial in the app, or read the [user guide](<vDocs User Guide.docx>).

Built with Next.js, Supabase and Tailwind CSS.

## Running it

You need [Node.js](https://nodejs.org) 24.

```bash
npm install
npm run dev
```

Without Supabase the app runs on a stand-in: any email signs you straight in, and you see the practice project.

### Connecting Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Make a file named `.env.local` with the project URL and publishable key (dashboard → **Connect**, or Project Settings → API). Never put the secret key in this file:

   ```
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
   ```
3. Open the SQL editor and run every file in `supabase/migrations/` once, in order of its name.
4. Authentication → URL Configuration: set **Site URL** to `http://localhost:3000` and add `http://localhost:3000/**` under **Redirect URLs** (when you deploy, set **Site URL** to your live address and add it under **Redirect URLs** too).
5. Authentication → Sign In / Providers → **Email**: turn **Confirm email** off for now. Supabase's built-in email sender only sends a couple of emails an hour, and only to your Supabase team. Turn it back on once you've set up your own email provider.
6. For **Forgot your password?** to reach everyone, set up your own email provider (Authentication → Emails → SMTP Settings). Then, in the **Reset password** template, point the link at the app, so it works on any device:

   ```html
   <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/new-password">Set a new password</a>
   ```
7. Restart `npm run dev`. People sign in with an email and password, and your projects come from the database. After 24 hours without use they're signed out (`IDLE_LIMIT` in `src/lib/supabase/proxy.ts`).

### Optional settings

Add these to `.env.local`, and to your host's environment settings when you deploy. All of them are server-only, so never prefix them with `NEXT_PUBLIC_`.

| Setting | What it's for |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Docs and Sheets. In Google Cloud, turn on the Google Drive API, then go to Google Auth Platform → Clients and make a Web application client. Add `<your address>/google/callback` as a redirect URI for each address you use, such as `http://localhost:3000/google/callback`. |
| `GOOGLE_TOKEN_KEY` | Any long random string (`openssl rand -base64 32`). It encrypts the Google sign-ins stored in the database. Keep it the same, or everyone has to reconnect. |
| `CONTACT_EMAIL` | The contact address shown on `/privacy` and `/terms`. |

Without the three Google settings, the Google card on a draft stays hidden.

## Limits

- A file can be up to 10 MB.
- A project's files can take up to 50 MB in all, because Supabase's free plan stores 1 GB for everyone together. Every uploaded or merged version keeps its own file. When a project is full, people can still write in vDocs, but not add files until a draft or document is deleted. The limit is in `project_full()` in the database, and in `src/lib/projectFull.ts`.

## Deleting and backups

Deleting is permanent: there is no undo.

| What | Who can delete it | Check first |
| --- | --- | --- |
| A draft | Its author, unless it's submitted or merged | A warning |
| A document, with everyone's drafts of it | The project's owner | A warning |
| A project, with everything in it | The project's owner | A warning, and typing the project's name |

The owner can hand the project to another member first: **Members** → **Make owner**.

The database enforces who can delete, not only the buttons. Every merged version stays in History, and an earlier one can be brought back.

Supabase's Free plan has no backups, and on any plan its backups leave out the uploaded Word and Excel files. So:

- [Automatic backups](#automatic-backups) save both every day, once they're set up. Keep your own copy of anything important too.
- Supabase's free plan pauses a project after a week without use. `vercel.json` calls `/keep-alive` once a day, which makes one small read. It only runs on the live site.
- Export the data before running a new migration. The export holds people's emails and password hashes: never commit it.
- Don't delete a user in the Supabase dashboard without checking. Their drafts go too.

### Automatic backups

`.github/workflows/backup.yml` runs `scripts/backup.sh` every day at about 2:23 am in Manila and Singapore. It copies the live database and the uploaded files to a private Cloudflare R2 bucket. Everything is locked (encrypted) first, and only your private key opens it. It does nothing until these steps are done.

**1. Make your key.** On your Mac, outside this folder. It asks you to make up a password:

```bash
mkdir -p ~/vdocs-backup-key && cd ~/vdocs-backup-key && openssl req -x509 -newkey rsa:4096 -keyout private.pem -out public.pem -days 36500 -subj "/CN=vDocs backup"
```

Keep `private.pem` and its password in two safe places, such as a password manager and a USB drive. **Without both, no backup can ever be opened.** Never commit or send `private.pem`.

**2. Make the bucket.** In Cloudflare → R2 (it asks for a card; the first 10 GB is free), create a bucket named `vdocs-backup`, with public access off. In its Settings, add:

| Rule | Applies to (prefix) | Setting |
| --- | --- | --- |
| Object lifecycle | `db/` | Delete after 30 days |
| Object lifecycle | `files/` | Delete after 65 days |
| Bucket lock | everything | Keep for 29 days, so nobody can delete new backups |

Files are kept longer because each month has its own full copy, and the oldest database copy may still need last month's.

**3. Make the R2 token.** R2 → API Tokens → Object Read & Write, for `vdocs-backup` only.

**4. Get the Supabase details.** Connect → **Session pooler** gives the database address; put the database password in it. Storage → S3 gives the endpoint and a new access key.

**5. Give them to GitHub.** In the repo's Settings → Environments, make one named `backup`, and under Deployment branches allow only `main`. Add these as its secrets:

| Secret | What it is |
| --- | --- |
| `BACKUP_DB_URL` | The session pooler address, with the password |
| `BACKUP_FILES_URL` | Supabase's S3 endpoint |
| `BACKUP_FILES_KEY_ID`, `BACKUP_FILES_SECRET` | Supabase's S3 access key |
| `BACKUP_R2_URL` | `https://<account id>.r2.cloudflarestorage.com` |
| `BACKUP_R2_KEY_ID`, `BACKUP_R2_SECRET` | The R2 token |
| `BACKUP_CERT` | Everything in `public.pem` (not `private.pem`) |

**6. Turn it on.** Settings → Secrets and variables → Actions → Variables: add `BACKUP_READY` with the value `yes`. Then run it once: Actions → Backup → Run workflow.

GitHub emails you if a backup fails. It also switches daily jobs off when a public repo has had no activity for 60 days, so look at the Actions page now and then.

### Restoring a backup

Always restore into a new project, never the live one:

1. Make a new Supabase project and run every file in `supabase/migrations/`, as in [Connecting Supabase](#connecting-supabase). If a migration is newer than the backup, leave it out and run it after step 3.
2. On your Mac, install the tools: `brew install awscli libpq openssl`, and put `psql` on your path as Homebrew says.
3. Set `DB_URL`, `FILES_URL`, `FILES_REGION`, `FILES_KEY_ID` and `FILES_SECRET` for the **new** project, `BACKUP_URL`, `BACKUP_REGION=auto`, `BACKUP_BUCKET=vdocs-backup`, `BACKUP_KEY_ID` and `BACKUP_SECRET` for the bucket, and `BACKUP_PRIVATE_KEY` to where `private.pem` is. Then run `scripts/restore.sh`.
4. Point the live site at the new project, and turn on its sign-in and email settings again.

People keep their passwords. `.github/workflows/backup-test.yml` does a whole backup and restore with made-up data whenever a migration or one of these scripts changes.

## Checks

```bash
npm run typecheck
npm run lint
npm test
```

GitHub runs the same three on every pull request (`.github/workflows/checks.yml`). They must pass before anything can be merged.

## Branches (Gitflow)

| Branch | What it's for | Starts from | Merges into |
| --- | --- | --- | --- |
| `main` | The live site. Merging here deploys it | | |
| `develop` | Finished work waiting for the next release | | |
| `feature/<name>` | One new feature or fix | `develop` | `develop` |
| `release/<version>` | Last fixes before a release | `develop` | `main`, then `develop` |
| `hotfix/<name>` | An urgent fix to the live site | `main` | `main`, then `develop` (or the open release branch, if there is one) |

`main` and `develop` only change through pull requests, merged with a merge commit. Feature, release and hotfix branches are deleted once they're merged. If a release needs no last fixes, open the pull request straight from `develop` to `main`.

Tag `main` after every release and hotfix, so each live version can be found again:

```bash
git switch main && git pull
git tag -a v0.2.0 -m "What changed"
git push origin v0.2.0
```

The tag matches `version` in `package.json`; change that on `develop` or the release branch first. A hotfix raises the last number (`v0.1.1`), new features the middle one (`v0.2.0`).

Every branch uses the same database, so a migration reaches the live site as soon as it's run, whichever branch it's on. Write migrations so the live version keeps working until the release.

## Where things are

| Folder | What's in it |
| --- | --- |
| `src/app` | The pages, and the server actions behind them |
| `src/lib/versioning` | Comparing, matching and merging documents, with its tests |
| `src/lib/docx`, `src/lib/xlsx` | Reading Word and Excel files, building merged Word files, and comparing spreadsheets |
| `src/lib/google.ts` | Connecting Google Drive, and opening and reading back Docs and Sheets |
| `src/lib/supabase` | Signing in and talking to the database |
| `src/components` | Parts shared between pages, such as the tutorial and the loading screens |
| `supabase/migrations` | The database: tables, access rules and functions |
| `scripts` | Backing up and restoring |
| `design` | The colour theme the app uses (`theme.css`), and the first mockups of each screen |
