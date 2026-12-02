# DriveSales Kanban

A private, Trello-style task management app for DriveSales. Everything happens in
one company workspace that holds many boards. Every employee can see every board.
Board administrators manage their own boards, and workspace administrators manage
everything.

- **Stack:** Next.js 16 (App Router, TypeScript), Tailwind CSS 4, Radix UI (shadcn/ui style), Supabase (PostgreSQL, Auth, Storage, Realtime, Edge Functions), Resend
- **Sign-in:** email and password. Workspace admins create accounts with a temporary password; there is no public registration.
- **Security:** every permission is enforced in PostgreSQL with Row Level Security (RLS). The UI and server actions are additional layers on top.

The full specification is in [`docs/project-specification.md`](docs/project-specification.md).

---

## Features

| Area          | What's included                                                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Roles         | Workspace admin · board admin (per board) · viewer. Everyone can read everything.                                                                                     |
| Boards        | Overview with admins, created/updated dates and active-card counts. Create a board blank or from a template; edit or delete it (delete needs typed confirmation).     |
| Templates     | Reusable list structures. Editing a template never changes boards already made from it.                                                                               |
| Lists         | Add, rename, delete (blocked while the list still holds cards), drag to reorder, "counts as completed" flag                                                           |
| Cards         | Title, formatted description (Tiptap), several assignees, labels, attachments, comments, history                                                                      |
| Drag & drop   | Cards within and between lists, and list reordering. Works with mouse, touch and keyboard.                                                                            |
| Archive       | Archive and restore cards; everything on the card is kept. Restoring offers a choice of list.                                                                         |
| Attachments   | Private Storage bucket, 25 MB limit, allow-listed file types, 60-second signed URLs                                                                                   |
| Comments      | All roles can comment. Authors can edit or delete their own comments.                                                                                                 |
| Search        | Board names, task names and descriptions, assignee names and labels. Each result shows its board and list.                                                            |
| Notifications | In-app and email for: assigned, removed, new comment, card moved, account created. Per-user preferences; you're never notified about your own actions; no duplicates. |
| Realtime      | Supabase Realtime Broadcast on private channels: other people's changes appear without a refresh                                                                      |
| Members       | Workspace admins add employees, change roles, and deactivate or reactivate accounts. History is kept.                                                                 |

## Project structure

```text
src/
  app/                    Routes (thin): (auth)/login, (auth)/set-password, (app)/… pages
  modules/<feature>/      actions.ts (server actions) · components · hooks
    auth  boards  lists  cards  labels  attachments  comments
    notifications  members  templates  workspace  home
  components/ui/          Shared UI primitives (Radix + Tailwind)
  lib/                    Supabase clients, auth (DAL), permissions, positions, env
  proxy.ts                Session refresh + redirect to /login (Next 16's "middleware")
supabase/
  migrations/             Versioned SQL: schema, functions, RLS, RPCs, triggers, storage
  tests/rls_test.sql      95 permission & integrity tests (role × table × operation)
  functions/send-emails/  Edge Function: email outbox → Resend
  sql/                    One-off, per-project SQL (email cron schedule)
scripts/                  bootstrap-admin, seed-dev, test-db
docs/                     Specification
```

## How security works

1. **Authentication:** Supabase Auth (email + password) issues a JWT. `proxy.ts` refreshes the cookie, and server code verifies the JWT with `getClaims()`.
2. **Accounts:** sign-ups are disabled. A workspace admin creates an account on the Members page and gets a temporary password to hand over. At first sign-in the employee must choose their own password (`profiles.must_change_password`, writable only by the server). Admins can reset a forgotten password the same way, so no email service is needed for sign-in. An optional _Before User Created_ hook rejects emails outside the company domain once that domain is set in Settings.
3. **Authorization (RLS):** every table has policies built on four helper functions: `is_active_user()`, `is_workspace_admin()`, `is_board_admin(board)` and `can_manage_board(board)`. Reads require only an active account. Writes require the right role for that board. Column-level grants fix which columns a client may write.
4. **Integrity:** a composite foreign key stops a card moving to another board's list. Triggers prevent users changing their own role, keep at least one workspace admin, and block deleting lists that still hold cards.
5. **Service role:** used only in `src/lib/supabase/admin.ts` (marked `server-only`), for creating or banning auth users and for Storage cleanup after a board is deleted. Every caller is verified as a workspace admin first.

## Local development

Requirements: Node 20.9+, Docker (for the local Supabase stack).

```bash
npm install
npx supabase start                 # local Postgres/Auth/Storage/Realtime; prints the keys
cp .env.example .env.local         # paste API URL, publishable key and secret key from the output
npx supabase db reset              # applies supabase/migrations
node --env-file=.env.local scripts/seed-dev.mjs   # test users + a sample board
npm run dev                        # http://localhost:3000
```

The seed script creates `admin@`, `boardadmin@` and `viewer@drivesales.test`, all with the password `kanban-dev-password`.

### Checks

```bash
npm run typecheck
npm run lint
npm test                 # unit tests (Vitest)
npm run test:db          # migrations + 95 RLS/integrity tests on any PostgreSQL 15+ (PGURL=postgres://…)
npm run build
```

CI (`.github/workflows/ci.yml`) runs all of these on every push.

## Environment variables

| Variable                        | Where            | Purpose                                                        |
| ------------------------------- | ---------------- | -------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | browser + server | Supabase project URL                                           |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | Public (anon/publishable) key. Safe because RLS protects data. |
| `NEXT_PUBLIC_SITE_URL`          | browser + server | App URL, e.g. `https://kanban.drivesales.com`                  |
| `SUPABASE_SERVICE_ROLE_KEY`     | **server only**  | Account creation/deactivation, Storage cleanup                 |

Edge Function secrets (set with `supabase secrets set`): `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL`, `EMAIL_WORKER_SECRET`, and optionally `EMAIL_DEV_REDIRECT`.

## Database migrations

- Migrations live in `supabase/migrations/` and are applied in filename order. Never edit an applied migration; add a new one with `npx supabase migration new <name>`.
- Apply them to a project with `npx supabase link --project-ref <ref>`, then `npx supabase db push`.
- After schema changes, run `npm run db:types` (requires a linked project) to regenerate `src/types/database.generated.ts`, then keep `src/types/domain.ts` in sync.

## Deployment (production)

1. **Supabase project** (Pro plan before company-wide use; it includes the daily backups the spec requires).
2. **Database:** `supabase link --project-ref <ref>` then `supabase db push`, or paste all files from `supabase/migrations` in order into the SQL Editor.
3. **Auth settings** (Authentication → Sign In / Providers): turn **off** "Allow new users to sign up". Keep the Email provider on. Optionally set Authentication → Hooks → Before User Created → `public.hook_before_user_created` (enforces the company email domain set in Settings → Workspace).
4. **Vercel:** import the GitHub repository and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable key), `SUPABASE_SERVICE_ROLE_KEY` (secret key) and `NEXT_PUBLIC_SITE_URL`. Deploy.
5. **URL configuration** (Authentication → URL Configuration): Site URL = your app URL.
6. **First admin:** Supabase → Authentication → Users → Add user (email, password, Auto Confirm), then in the SQL Editor:
   `update public.profiles set role = 'workspace_admin' where email = 'you@drivesales.com';`
   (or run `scripts/bootstrap-admin.mjs`, which prints a temporary password).
7. **Email notifications (optional, later):** verify your domain in Resend, deploy the function with `supabase functions deploy send-emails --no-verify-jwt`, set its secrets (`RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL`, `EMAIL_WORKER_SECRET`), and run `supabase/sql/schedule-email-worker.sql`. In-app notifications work without this.
8. **Verify** before company-wide rollout: sign in as each role, create an employee and sign in with the temporary password, upload and download a file, and confirm a backup exists under Database → Backups.

## Decisions taken on open points in the spec

1. The profile role is `workspace_admin` or `member`. A board admin is a member listed in `board_admins` for that board, and a viewer everywhere else.
2. Lists have a "counts as completed" flag, which powers "Recently completed".
3. A list can't be deleted while it holds active cards. Archived cards from a deleted list are restored into a list chosen at restore time.
4. Comment authors can edit and delete their own comments.
5. @mentions are not included in this version.
6. "Card moved" notifications go to the card's assignees, except the person who moved it.
7. Activity history is visible to workspace admins and that board's admins.
8. Editing a template never changes existing boards.
9. Labels have an optional description.
10. Employees are deactivated, never deleted.
11. Attachments are capped at 25 MB, and only allow-listed types are accepted.
12. Deleting a board needs typed confirmation and also removes its files.
13. Email defaults: everything is on except "card moved".
14. Sign-in is email + password with admin-created accounts and temporary passwords (Google sign-in was removed on request, 2 Dec 2026).
