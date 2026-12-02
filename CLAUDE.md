<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## DriveSales Kanban conventions

- Read `docs/project-specification.md` before adding features; don't add features outside it without a reason.
- Every permission lives in the database (RLS in `supabase/migrations`). Server actions also check, and the UI only hides controls. Never rely on the UI alone.
- Server actions: `src/modules/<feature>/actions.ts`, wrapped with `action(schema, handler)` and returning an `ActionResult` with a friendly message.
- Use the per-request Supabase client (`@/lib/supabase/server`) so RLS applies. Use `@/lib/supabase/admin` (service role) only for auth-user admin operations and Storage cleanup, after `requireWorkspaceAdmin()`.
- Schema changes go in a NEW migration. Add tests to `supabase/tests/rls_test.sql` and run `npm run test:db`.
- Before committing, run `npm run typecheck && npm run lint && npm test && npm run build`.
