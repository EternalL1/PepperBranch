# App requirements

**Vision Controll:** to be decided

**In one line:** a web app where groups write documents together without overwriting each other, using Git's ideas without Git's commands.

**Problems it solves**

- People overwrite each other's work.
- People lose track of versions.

**First users:** student groups writing papers (to be confirmed).

**Status marks:** `[x]` built and tested, `[~]` designed only, `[ ]` not started. A `[x]` covers the logic or database. No working screens exist yet.

**Correction (18 Dec 2026):** the database and account items were marked `[x]` but no code for them existed, so they are back to `[ ]`. The version logic (`src/lib/versioning/`) is built and covered by tests.

---

## 1. MVP features

### Accounts

- [x] Sign in with an email and password (email links need our own email provider first)
- [~] Sign in with Google (built; needs the Google Cloud setup in the README)
- [~] Create a profile at first sign-in, with name and picture (name done; pictures need file storage)
- [x] People can edit only their own name and picture
- [x] Sign out (on the profile screen)
- [ ] Delete my account: my versions stay but show as "Former member"; my name, email, picture and unmerged drafts are deleted. Owners hand over ownership first

### Projects and members

- [~] List of my projects, with a "New project" button
- [ ] Create a project, and its creator becomes the owner
- [~] Project page with Documents, Reviews, Members and Settings tabs
- [ ] Invite by link: owner only, expires after 7 days, can be turned off
- [~] Join screen that shows the project name and who sent the invite
- [ ] Leave a project, or remove a member as the owner
- [ ] Hand ownership to another member (required before the owner can leave)
- [ ] Rename: any member renames a document; only the owner renames the project
- [ ] Delete: only the owner deletes a project or document, after a warning that names anyone with an open draft
- [ ] "Recently deleted": the owner can restore a deleted project or document for 30 days
- [ ] Setting for who can merge: anyone (default), or only the owner after a review

### Documents and drafts

- [ ] Create a document in a project
- [ ] Upload a document in a project
- [ ] Start a private draft from the main document, one open draft per person per document
- [ ] Discard my own draft (withdraw it first if it's waiting for review). Its saved versions stay in History, hidden behind "Show discarded drafts"
- [~] Editor with paragraphs, headings, bold and italic
- [x] Give every paragraph a permanent, unique ID, including after splitting and pasting
- [ ] Autosave the draft
- [ ] Save a version with a short note
- [~] Notice when the main document has changed since the draft started
- [x] Bring the main document's newer changes into a draft

### Reviewing changes

- [x] Side-by-side diff matched by paragraph, with changed words highlighted
- [x] Detect moved paragraphs and formatting-only changes
- [~] Diff screen in the Glass · Authors theme: each person's changes in their own color, no red/green (see `design/theme.css`)
- [~] Diff colors for dark mode (tokens in `design/theme.css`)
- [ ] Single-column diff on phones

### Merging

- [x] Merge automatically when changes don't clash
- [x] Detect conflicts when two people change the same paragraph
- [~] Conflict screen: keep mine, keep theirs, or combine both
- [ ] Save nothing if someone else merged first, then merge again with the newest version
- [x] Keep earlier conflict choices when merging again, if those paragraphs haven't changed

### Owner review (when turned on)

- [ ] Submit a draft, which locks it
- [ ] Withdraw a submitted draft to keep writing
- [ ] Owner merges it, or sends it back with a required note
- [~] "Waiting for your review" list
- [ ] Restoring old versions follows this setting too

### Version history

- [ ] Every version records its author, date and note
- [x] Layout for the version graph, showing the main document, drafts and merges
- [~] History screen with the graph and each version's changes
- [ ] Choose any two versions to compare
- [ ] Restore an old version by adding it on top, so nothing is deleted

---

## 2. Screens

| Screen | Status |
|---|---|
| Sign in | Designed |
| Join a project | Designed |
| Project page (4 tabs) | Designed |
| Draft editor | Designed |
| Review changes | Designed |
| Resolve a conflict | Designed |
| Version history | Designed |
| Submit for review, waiting, sent back | Designed |
| Owner review | Designed |
| My projects and New project | Designed |
| New document (blank or upload) | Designed |
| Profile and sign out | Designed |
| Empty, loading and error states | Designed: no projects, loading projects, no documents, offline editor, file not supported, and error pages for expired invites, expired sign-in links, not found and other errors |

---

## 3. Rules the app must follow

1. Nobody edits the main document directly. Changes arrive through a merge or a restore.
2. The app never discards someone's work silently. If it can't decide, it asks.
3. A draft is private while its author is writing. Members can see it once it's submitted or merged.
4. Members merge only their own drafts. The owner can also merge drafts submitted to them.
5. A submitted draft is locked, so the owner merges exactly what they read.
6. If a submitted draft conflicts with the main document, send it back so its author can resolve it.
7. A draft with unsaved text can't be submitted or merged.
8. When someone leaves, their merged work and name stay, but their access ends.
9. Use plain words in the app: "draft" and "version", not "branch" and "commit".

---

## 4. Technical setup

| Part | Choice |
|---|---|
| Platform | Web app |
| Language | TypeScript |
| Frontend | React, Next.js, Tailwind |
| Editor | Tiptap |
| Theme | Glass · Authors: frosted-glass panels over a warm backdrop, SF/Inter UI, serif documents. `design/theme.css` (light and dark tokens, Tailwind v4 `@theme`), all designed screens rebuilt on it in `design/` (start at `design/index.html`) |
| Database and sign-in | Supabase (Postgres) |
| Word-level diff | `jsdiff` |
| Tests | Vitest |
| Hosting | Vercel |

### Security

- [x] Only members can read a project
- [x] All changes go through checked database functions, not direct table edits
- [ ] Document size limit (5 MB of text data)
- [x] Keep Supabase secret keys out of the browser and out of GitHub
- [ ] Set up an email provider for sign-in links, since Supabase's built-in one is meant for testing
- [ ] Set up database backups before real users join

### Quality

- [ ] Works with a keyboard and a screen reader
- [ ] Works on phones for reading, reviewing and merging
- [ ] Test two merges at the same moment on the real Supabase project
- [ ] Test with a real group writing a real document

---

## 5. After the MVP

In this order:

1. Upload a Word file, with a preview of anything that couldn't be brought in, and download as Word
2. Tables and images (view, move and delete at first)
3. Equations (move up to second if engineering students are the first users)
4. Re-upload a file edited in Word, as a draft
5. Read-only link for a teacher or adviser
6. "Ben is also editing this paragraph" warning
7. Comments
8. Files that can't be merged, such as CAD drawings, with check-out and version history

**Not planned for now:** live co-editing, drafts of drafts, PDF import, and a desktop (.exe) app.

---

## 6. Still to decide

- [ ] What is the app called?
- [ ] Who is it for first: student groups in general, or engineering students?
- [ ] Is this for a class, a thesis, or a public launch?
- [x] Who can rename or delete a project or document? Decided 18 Dec 2026: any member renames documents; only the owner renames the project and deletes anything; deleted items can be restored for 30 days
- [x] Can someone discard a draft? Decided 18 Dec 2026: yes, their own; its versions stay in History, hidden
- [x] What happens to a person's versions if they delete their account? Decided 18 Dec 2026: they stay, shown as "Former member"; personal data and unmerged drafts are deleted. Leaving a project keeps their name

---

## 7. Build order

- [x] **Step 1:** version graph, merge and diff logic
- [ ] **Step 2:** database, access rules and owner review
- [ ] **Step 3:** sign-in, projects page and editor
- [ ] **Step 4:** diff, conflict, review and history screens
- [ ] **Step 5:** test with a real group, fix problems, then launch

**The MVP is done when** two people can change the same paragraph, resolve the conflict and merge, without losing any work and without help.
