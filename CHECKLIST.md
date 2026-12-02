# Development checklist

Status as of the first complete build. ✅ done · 🔶 needs the real environment · ⬜ not started

## Application

- ✅ Next.js 16 + TypeScript + Tailwind 4 + Radix/shadcn-style UI, feature-module structure
- ✅ Email + password sign-in, forced password change at first sign-in, change password in Settings, sign-out, session refresh (`proxy.ts`), no public registration
- ✅ Persistent sidebar (Home, All Boards, Members, Search, Notifications, Settings) + mobile menu
- ✅ Home: recently updated boards, recently modified cards, my tasks, recently completed, recent notifications
- ✅ Boards overview with search; create (blank/template, board admins), edit, delete with confirmation
- ✅ Board admin appointment/removal (workspace admins)
- ✅ Templates: create, edit, reorder lists, delete; copied (not linked) into new boards
- ✅ Kanban: lists add/rename/delete/reorder (drag), "counts as completed" flag
- ✅ Cards: create inline, card dialog (no navigation), title, Tiptap description, assignees, labels (+ create inline), move-to-list
- ✅ Drag & drop for cards (within/between lists) and lists; optimistic UI with rollback; touch + keyboard sensors
- ✅ Attachments: signed upload to private bucket, type/size checks, signed open/download, delete
- ✅ Comments: post, edit/delete own, chronological, author + time
- ✅ Activity log (triggers) + History section for admins
- ✅ Archive & restore (archive page per board, restore into a chosen list)
- ✅ Global search (boards, titles, descriptions, assignees, labels) with board + list on results
- ✅ Notifications: triggers for 6 events, no self-notifications, deduplicated, notification center, unread badge, live toasts
- ✅ Notification preferences (in-app / email per type)
- ✅ Email outbox + `send-emails` Edge Function (Resend, idempotent, retries with backoff) + cron SQL
- ✅ Realtime Broadcast (private channels) for board changes and notifications
- ✅ Members: add employee with temporary password, reset password, change role, deactivate/reactivate (with auth ban)
- ✅ Workspace settings (name, description, company email domain)
- ✅ Understandable error messages for every action (`friendlyError`), error boundary, 404 page

## Database & security

- ✅ Schema with constraints, composite FKs, indexes, deletion rules (7 versioned migrations)
- ✅ RLS on every table + column-level grants + storage policies + realtime topic policies
- ✅ Before User Created domain hook
- ✅ 95 automated permission/integrity tests (`npm run test:db`), all passing
- ✅ Service-role key isolated in a `server-only` module

## Verification done in the build environment

- ✅ `typecheck`, `lint`, unit tests (18), production `build` pass
- ✅ Migrations + RLS tests on PostgreSQL 16
- ✅ UI rendered in Chrome with sample data: board, card dialog, drag-and-drop between lists, mobile layout, login page

## Needs the real environment

- 🔶 Run against a real Supabase project (local `supabase start` or hosted). Confirm end to end: sign-in, CRUD, uploads, realtime between two browsers.
- 🔶 Resend domain verification, Edge Function deploy, cron schedule (email notifications)
- 🔶 Production deploy (Vercel), domain, bootstrap first admin, backup check
- ⬜ Playwright end-to-end suite against a seeded local stack (recommended next step)
