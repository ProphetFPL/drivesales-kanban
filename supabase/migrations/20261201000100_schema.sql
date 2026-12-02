-- =============================================================================
-- DriveSales Kanban — core schema
-- Tables, types, constraints and indexes. Policies live in *_rls.sql,
-- behaviour (triggers/functions) in *_functions.sql.
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;

-- Internal schema for trigger/helper functions. It is NOT exposed through the
-- Data API, so nothing in it can be called directly as an RPC.
create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Types
-- -----------------------------------------------------------------------------

-- A profile is either a workspace administrator or a member. Board
-- administration is per board (board_admins); a member is a "viewer" on every
-- board they do not administer.
create type public.app_role as enum ('workspace_admin', 'member');

create type public.notification_type as enum (
  'card_assigned',
  'card_unassigned',
  'card_comment',
  'card_moved',
  'account_created'
);

-- Label colours (Trello-like palette). The UI maps each name to a colour.
create type public.label_color as enum (
  'green', 'yellow', 'orange', 'red', 'purple', 'blue', 'sky', 'lime', 'pink', 'gray'
);

-- -----------------------------------------------------------------------------
-- profiles: one row per employee, 1:1 with auth.users.
-- Credentials are managed by Supabase Auth only; no passwords here.
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete restrict,
  full_name   text not null check (char_length(full_name) between 1 and 120),
  email       text not null,
  avatar_url  text,
  role        public.app_role not null default 'member',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));
create index profiles_full_name_trgm on public.profiles using gin (full_name extensions.gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- workspace: exactly one company workspace.
-- -----------------------------------------------------------------------------
create table public.workspace (
  id                   uuid primary key default gen_random_uuid(),
  singleton            boolean not null default true unique check (singleton),
  name                 text not null check (char_length(name) between 1 and 100),
  description          text check (char_length(description) <= 1000),
  -- Only emails at this domain may get an account (enforced by the auth hook).
  -- NULL disables the check (local development).
  allowed_email_domain text check (allowed_email_domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- boards
-- -----------------------------------------------------------------------------
create table public.boards (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspace (id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 100),
  description   text check (char_length(description) <= 2000),
  created_by    uuid not null references public.profiles (id) on delete restrict,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index boards_workspace_idx on public.boards (workspace_id);
create index boards_updated_idx on public.boards (updated_at desc);
create index boards_name_trgm on public.boards using gin (name extensions.gin_trgm_ops);

create table public.board_admins (
  board_id     uuid not null references public.boards (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  assigned_by  uuid references public.profiles (id) on delete set null,
  assigned_at  timestamptz not null default now(),
  primary key (board_id, user_id)
);
create index board_admins_user_idx on public.board_admins (user_id);

-- -----------------------------------------------------------------------------
-- Templates. Lists are COPIED into a board when it is created, so editing a
-- template never changes boards made from it.
-- -----------------------------------------------------------------------------
create table public.board_templates (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(btrim(name)) between 1 and 100),
  description  text check (char_length(description) <= 1000),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index board_templates_name_key on public.board_templates (lower(name));

create table public.template_lists (
  id            uuid primary key default gen_random_uuid(),
  template_id   uuid not null references public.board_templates (id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 100),
  position      integer not null check (position >= 0),
  is_done_list  boolean not null default false,
  unique (template_id, position)
);

-- -----------------------------------------------------------------------------
-- lists. position is a fractional-index key; "C" collation keeps byte order
-- so keys sort exactly as the fractional-indexing library expects.
-- -----------------------------------------------------------------------------
create table public.lists (
  id            uuid primary key default gen_random_uuid(),
  board_id      uuid not null references public.boards (id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 100),
  position      text collate "C" not null check (position ~ '^[0-9A-Za-z]+$'),
  is_done_list  boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, board_id)
);
create index lists_board_position_idx on public.lists (board_id, position);

-- -----------------------------------------------------------------------------
-- cards
-- The composite foreign key (list_id, board_id) -> lists(id, board_id) makes it
-- impossible for a card to sit in a list that belongs to another board.
-- list_id becomes NULL only for ARCHIVED cards whose list was deleted
-- (enforced by triggers in *_functions.sql).
-- -----------------------------------------------------------------------------
create table public.cards (
  id                uuid primary key default gen_random_uuid(),
  board_id          uuid not null references public.boards (id) on delete cascade,
  list_id           uuid,
  title             text not null check (char_length(btrim(title)) between 1 and 300),
  description       jsonb,                       -- Tiptap document (no raw HTML)
  description_text  text not null default '',    -- derived by trigger, used by search
  position          text collate "C" not null check (position ~ '^[0-9A-Za-z]+$'),
  is_archived       boolean not null default false,
  archived_at       timestamptz,
  archived_by       uuid references public.profiles (id) on delete set null,
  completed_at      timestamptz,                 -- set when the card enters a "completed" list
  created_by        uuid not null references public.profiles (id) on delete restrict,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (id, board_id),
  foreign key (list_id, board_id) references public.lists (id, board_id) on delete set null (list_id),
  check (description is null or jsonb_typeof(description) = 'object'),
  check (char_length(description_text) <= 20000)
);
create index cards_list_position_idx on public.cards (list_id, position) where not is_archived;
create index cards_board_idx on public.cards (board_id) where not is_archived;
create index cards_board_archived_idx on public.cards (board_id, archived_at desc) where is_archived;
create index cards_updated_idx on public.cards (updated_at desc) where not is_archived;
create index cards_completed_idx on public.cards (completed_at desc) where completed_at is not null and not is_archived;
create index cards_title_trgm on public.cards using gin (title extensions.gin_trgm_ops);
create index cards_description_trgm on public.cards using gin (description_text extensions.gin_trgm_ops);

-- Many-to-many: a card can have several assignees. board_id is filled by a
-- trigger from the card and pinned by a composite FK, so RLS can check the
-- board cheaply. Removing an assignment never touches the profile.
create table public.card_assignees (
  card_id      uuid not null,
  board_id     uuid not null,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  assigned_by  uuid references public.profiles (id) on delete set null,
  assigned_at  timestamptz not null default now(),
  primary key (card_id, user_id),
  foreign key (card_id, board_id) references public.cards (id, board_id) on delete cascade
);
create index card_assignees_user_idx on public.card_assignees (user_id);

-- -----------------------------------------------------------------------------
-- labels (per board)
-- -----------------------------------------------------------------------------
create table public.labels (
  id           uuid primary key default gen_random_uuid(),
  board_id     uuid not null references public.boards (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 50),
  color        public.label_color not null default 'blue',
  description  text check (char_length(description) <= 500),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, board_id)
);
create index labels_board_idx on public.labels (board_id);
create index labels_name_trgm on public.labels using gin (name extensions.gin_trgm_ops);

-- The composite FKs guarantee a label can only be put on a card of the SAME board.
create table public.card_labels (
  card_id   uuid not null,
  label_id  uuid not null,
  board_id  uuid not null,
  primary key (card_id, label_id),
  foreign key (card_id, board_id) references public.cards (id, board_id) on delete cascade,
  foreign key (label_id, board_id) references public.labels (id, board_id) on delete cascade
);
create index card_labels_label_idx on public.card_labels (label_id);

-- -----------------------------------------------------------------------------
-- attachments: metadata only; file bytes live in the private Storage bucket.
-- -----------------------------------------------------------------------------
create table public.attachments (
  id           uuid primary key default gen_random_uuid(),
  card_id      uuid not null,
  board_id     uuid not null,
  uploaded_by  uuid not null references public.profiles (id) on delete restrict,
  file_name    text not null check (char_length(file_name) between 1 and 255),
  file_path    text not null unique,
  file_type    text not null,
  file_size    bigint not null check (file_size > 0 and file_size <= 26214400), -- 25 MB
  created_at   timestamptz not null default now(),
  foreign key (card_id, board_id) references public.cards (id, board_id) on delete cascade,
  -- Path layout: boards/<board_id>/cards/<card_id>/<uuid>/<file name>
  check (file_path like 'boards/' || board_id::text || '/cards/' || card_id::text || '/%')
);
create index attachments_card_idx on public.attachments (card_id, created_at);

-- -----------------------------------------------------------------------------
-- comments
-- -----------------------------------------------------------------------------
create table public.comments (
  id          uuid primary key default gen_random_uuid(),
  card_id     uuid not null references public.cards (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete restrict,
  content     text not null check (char_length(btrim(content)) between 1 and 5000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index comments_card_idx on public.comments (card_id, created_at);

-- -----------------------------------------------------------------------------
-- notifications (in-app) and preferences
-- -----------------------------------------------------------------------------
create table public.notifications (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  actor_id          uuid references public.profiles (id) on delete set null,
  type              public.notification_type not null,
  title             text not null,
  message           text not null,
  related_card_id   uuid references public.cards (id) on delete cascade,
  related_board_id  uuid references public.boards (id) on delete cascade,
  is_read           boolean not null default false,
  -- Unique per recipient: the same event can never produce two notifications.
  dedupe_key        text not null,
  created_at        timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where not is_read;

create table public.notification_preferences (
  user_id            uuid not null references public.profiles (id) on delete cascade,
  notification_type  public.notification_type not null,
  in_app_enabled     boolean not null default true,
  email_enabled      boolean not null default true,
  updated_at         timestamptz not null default now(),
  primary key (user_id, notification_type)
);

-- -----------------------------------------------------------------------------
-- email_outbox: emails waiting to be sent by the send-emails Edge Function.
-- No client can read or write this table (no RLS policies).
-- -----------------------------------------------------------------------------
create table public.email_outbox (
  id               uuid primary key default gen_random_uuid(),
  notification_id  uuid references public.notifications (id) on delete set null,
  user_id          uuid references public.profiles (id) on delete cascade,
  to_email         text not null,
  type             public.notification_type not null,
  subject          text not null,
  payload          jsonb not null default '{}'::jsonb,  -- title, message, card/board ids
  status           text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts         integer not null default 0,
  last_error       text,
  next_attempt_at  timestamptz not null default now(),
  sent_at          timestamptz,
  created_at       timestamptz not null default now()
);
create index email_outbox_pending_idx on public.email_outbox (next_attempt_at) where status in ('pending', 'sending');

-- -----------------------------------------------------------------------------
-- activity_log: what happened to a card or board over time. Written only by
-- triggers. Not a performance measurement tool: no per-person reporting.
-- -----------------------------------------------------------------------------
create table public.activity_log (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid references public.profiles (id) on delete set null,
  board_id            uuid not null references public.boards (id) on delete cascade,
  card_id             uuid references public.cards (id) on delete cascade,
  action_type         text not null,
  action_description  text not null,
  metadata            jsonb not null default '{}'::jsonb,
  created_at          timestamptz not null default now()
);
create index activity_card_idx on public.activity_log (card_id, created_at desc);
create index activity_board_idx on public.activity_log (board_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Board overview helper view. security_invoker => the caller's RLS applies.
-- -----------------------------------------------------------------------------
create view public.board_summaries with (security_invoker = true) as
select
  b.id,
  b.name,
  b.description,
  b.created_at,
  b.updated_at,
  b.created_by,
  (select count(*) from public.cards c where c.board_id = b.id and not c.is_archived)::int as active_card_count,
  coalesce(
    (select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_url', p.avatar_url) order by p.full_name)
       from public.board_admins ba join public.profiles p on p.id = ba.user_id
      where ba.board_id = b.id),
    '[]'::jsonb
  ) as admins
from public.boards b;
