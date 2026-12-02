-- =============================================================================
-- DriveSales Kanban — Row Level Security and privileges
--
-- Rules (spec §3):
--   * Every ACTIVE employee can READ everything. Board membership never limits reads.
--   * Writes on a board: workspace admins, or administrators of that board.
--   * Comments: anyone active can write; authors edit/delete their own.
--   * Workspace-level management (boards, board admins, templates, accounts,
--     workspace settings): workspace admins only.
-- Column-level GRANTs additionally fix which columns a client may write.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Baseline privileges: anon gets nothing; authenticated gets explicit grants.
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon;

alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on functions from anon;

grant usage on schema public to authenticated;

-- Read access (rows still filtered by RLS)
grant select on
  public.profiles, public.workspace, public.boards, public.board_admins,
  public.board_templates, public.template_lists, public.lists, public.cards,
  public.card_assignees, public.labels, public.card_labels, public.attachments,
  public.comments, public.notifications, public.notification_preferences,
  public.activity_log, public.board_summaries
to authenticated;

-- Write access, column by column
grant update (full_name, avatar_url, role, is_active) on public.profiles to authenticated;
grant update (name, description, allowed_email_domain) on public.workspace to authenticated;

grant insert (workspace_id, name, description, created_by) on public.boards to authenticated;
grant update (name, description) on public.boards to authenticated;
grant delete on public.boards to authenticated;

grant insert (board_id, user_id, assigned_by) on public.board_admins to authenticated;
grant delete on public.board_admins to authenticated;

grant insert (name, description, created_by) on public.board_templates to authenticated;
grant update (name, description) on public.board_templates to authenticated;
grant delete on public.board_templates to authenticated;
grant insert (template_id, name, position, is_done_list) on public.template_lists to authenticated;
grant update (name, position, is_done_list) on public.template_lists to authenticated;
grant delete on public.template_lists to authenticated;

grant insert (board_id, name, position, is_done_list) on public.lists to authenticated;
grant update (name, position, is_done_list) on public.lists to authenticated;
grant delete on public.lists to authenticated;

-- Cards are never hard-deleted by clients (archive instead). board_id and
-- created_by are fixed at creation.
grant insert (board_id, list_id, title, description, position, created_by) on public.cards to authenticated;
grant update (list_id, title, description, position, is_archived) on public.cards to authenticated;

grant insert (card_id, user_id, assigned_by) on public.card_assignees to authenticated;
grant delete on public.card_assignees to authenticated;

grant insert (board_id, name, color, description) on public.labels to authenticated;
grant update (name, color, description) on public.labels to authenticated;
grant delete on public.labels to authenticated;

grant insert (card_id, label_id) on public.card_labels to authenticated;
grant delete on public.card_labels to authenticated;

grant insert (card_id, uploaded_by, file_name, file_path, file_type, file_size) on public.attachments to authenticated;
grant delete on public.attachments to authenticated;

grant insert (card_id, content) on public.comments to authenticated;
grant update (content) on public.comments to authenticated;
grant delete on public.comments to authenticated;

grant update (is_read) on public.notifications to authenticated;

grant insert (user_id, notification_type, in_app_enabled, email_enabled) on public.notification_preferences to authenticated;
grant update (in_app_enabled, email_enabled) on public.notification_preferences to authenticated;

-- service_role (server-only key) keeps full access for admin operations and the email worker.
grant all on all tables in schema public to service_role;

-- -----------------------------------------------------------------------------
-- Enable RLS everywhere
-- -----------------------------------------------------------------------------
alter table public.profiles                 enable row level security;
alter table public.workspace                enable row level security;
alter table public.boards                   enable row level security;
alter table public.board_admins             enable row level security;
alter table public.board_templates          enable row level security;
alter table public.template_lists           enable row level security;
alter table public.lists                    enable row level security;
alter table public.cards                    enable row level security;
alter table public.card_assignees           enable row level security;
alter table public.labels                   enable row level security;
alter table public.card_labels              enable row level security;
alter table public.attachments              enable row level security;
alter table public.comments                 enable row level security;
alter table public.notifications            enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.email_outbox             enable row level security;  -- no policies: no client access
alter table public.activity_log             enable row level security;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
create policy "Active users can read profiles" on public.profiles
  for select to authenticated using ((select app_private.is_active_user()));

-- Users edit their own name/photo; workspace admins edit anyone (role/status
-- changes are additionally checked by the profiles_guard trigger).
create policy "Users update own profile; admins update any" on public.profiles
  for update to authenticated
  using ((select app_private.is_active_user()) and (id = (select auth.uid()) or (select app_private.is_workspace_admin())))
  with check (id = (select auth.uid()) or (select app_private.is_workspace_admin()));

-- -----------------------------------------------------------------------------
-- workspace
-- -----------------------------------------------------------------------------
create policy "Active users can read the workspace" on public.workspace
  for select to authenticated using ((select app_private.is_active_user()));
create policy "Workspace admins update the workspace" on public.workspace
  for update to authenticated
  using ((select app_private.is_workspace_admin()))
  with check ((select app_private.is_workspace_admin()));

-- -----------------------------------------------------------------------------
-- boards and board_admins
-- -----------------------------------------------------------------------------
create policy "Active users can read boards" on public.boards
  for select to authenticated using ((select app_private.is_active_user()));
create policy "Workspace admins create boards" on public.boards
  for insert to authenticated
  with check ((select app_private.is_workspace_admin()) and created_by = (select auth.uid()));
create policy "Board managers edit boards" on public.boards
  for update to authenticated
  using ((select app_private.can_manage_board(id)))
  with check ((select app_private.can_manage_board(id)));
create policy "Workspace admins delete boards" on public.boards
  for delete to authenticated using ((select app_private.is_workspace_admin()));

create policy "Active users can read board admins" on public.board_admins
  for select to authenticated using ((select app_private.is_active_user()));
create policy "Workspace admins appoint board admins" on public.board_admins
  for insert to authenticated
  with check (
    (select app_private.is_workspace_admin())
    and exists (select 1 from public.profiles p where p.id = user_id and p.is_active)
  );
create policy "Workspace admins remove board admins" on public.board_admins
  for delete to authenticated using ((select app_private.is_workspace_admin()));

-- -----------------------------------------------------------------------------
-- templates
-- -----------------------------------------------------------------------------
create policy "Active users can read templates" on public.board_templates
  for select to authenticated using ((select app_private.is_active_user()));
create policy "Workspace admins create templates" on public.board_templates
  for insert to authenticated with check ((select app_private.is_workspace_admin()));
create policy "Workspace admins edit templates" on public.board_templates
  for update to authenticated
  using ((select app_private.is_workspace_admin())) with check ((select app_private.is_workspace_admin()));
create policy "Workspace admins delete templates" on public.board_templates
  for delete to authenticated using ((select app_private.is_workspace_admin()));

create policy "Active users can read template lists" on public.template_lists
  for select to authenticated using ((select app_private.is_active_user()));
create policy "Workspace admins create template lists" on public.template_lists
  for insert to authenticated with check ((select app_private.is_workspace_admin()));
create policy "Workspace admins edit template lists" on public.template_lists
  for update to authenticated
  using ((select app_private.is_workspace_admin())) with check ((select app_private.is_workspace_admin()));
create policy "Workspace admins delete template lists" on public.template_lists
  for delete to authenticated using ((select app_private.is_workspace_admin()));

-- -----------------------------------------------------------------------------
-- lists
-- -----------------------------------------------------------------------------
create policy "Active users can read lists" on public.lists
  for select to authenticated using ((select app_private.is_active_user()));
create policy "Board managers create lists" on public.lists
  for insert to authenticated with check ((select app_private.can_manage_board(board_id)));
create policy "Board managers edit lists" on public.lists
  for update to authenticated
  using ((select app_private.can_manage_board(board_id)))
  with check ((select app_private.can_manage_board(board_id)));
create policy "Board managers delete lists" on public.lists
  for delete to authenticated using ((select app_private.can_manage_board(board_id)));

-- -----------------------------------------------------------------------------
-- cards (no DELETE policy: cards are archived, never deleted by clients)
-- -----------------------------------------------------------------------------
create policy "Active users can read cards" on public.cards
  for select to authenticated using ((select app_private.is_active_user()));
create policy "Board managers create cards" on public.cards
  for insert to authenticated
  with check ((select app_private.can_manage_board(board_id)) and created_by = (select auth.uid()));
create policy "Board managers edit cards" on public.cards
  for update to authenticated
  using ((select app_private.can_manage_board(board_id)))
  with check ((select app_private.can_manage_board(board_id)));

-- -----------------------------------------------------------------------------
-- card_assignees
-- -----------------------------------------------------------------------------
create policy "Active users can read assignments" on public.card_assignees
  for select to authenticated using ((select app_private.is_active_user()));
create policy "Board managers assign employees" on public.card_assignees
  for insert to authenticated
  with check (
    (select app_private.can_manage_board(board_id))
    and exists (select 1 from public.profiles p where p.id = user_id and p.is_active)
  );
create policy "Board managers unassign employees" on public.card_assignees
  for delete to authenticated using ((select app_private.can_manage_board(board_id)));

-- -----------------------------------------------------------------------------
-- labels and card_labels
-- -----------------------------------------------------------------------------
create policy "Active users can read labels" on public.labels
  for select to authenticated using ((select app_private.is_active_user()));
create policy "Board managers create labels" on public.labels
  for insert to authenticated with check ((select app_private.can_manage_board(board_id)));
create policy "Board managers edit labels" on public.labels
  for update to authenticated
  using ((select app_private.can_manage_board(board_id)))
  with check ((select app_private.can_manage_board(board_id)));
create policy "Board managers delete labels" on public.labels
  for delete to authenticated using ((select app_private.can_manage_board(board_id)));

create policy "Active users can read card labels" on public.card_labels
  for select to authenticated using ((select app_private.is_active_user()));
create policy "Board managers add card labels" on public.card_labels
  for insert to authenticated with check ((select app_private.can_manage_board(board_id)));
create policy "Board managers remove card labels" on public.card_labels
  for delete to authenticated using ((select app_private.can_manage_board(board_id)));

-- -----------------------------------------------------------------------------
-- attachments (metadata; Storage has its own policies in *_storage.sql)
-- -----------------------------------------------------------------------------
create policy "Active users can read attachments" on public.attachments
  for select to authenticated using ((select app_private.is_active_user()));
create policy "Board managers add attachments" on public.attachments
  for insert to authenticated
  with check ((select app_private.can_manage_board(board_id)) and uploaded_by = (select auth.uid()));
create policy "Board managers delete attachments" on public.attachments
  for delete to authenticated using ((select app_private.can_manage_board(board_id)));

-- -----------------------------------------------------------------------------
-- comments: everyone participates; authors edit/delete their own
-- -----------------------------------------------------------------------------
create policy "Active users can read comments" on public.comments
  for select to authenticated using ((select app_private.is_active_user()));
create policy "Active users write comments" on public.comments
  for insert to authenticated
  with check ((select app_private.is_active_user()) and user_id = (select auth.uid()));
create policy "Authors edit own comments" on public.comments
  for update to authenticated
  using ((select app_private.is_active_user()) and user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Authors delete own comments" on public.comments
  for delete to authenticated
  using ((select app_private.is_active_user()) and user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- notifications and preferences: strictly per user
-- -----------------------------------------------------------------------------
create policy "Users read own notifications" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users mark own notifications read" on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Users read own preferences" on public.notification_preferences
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users create own preferences" on public.notification_preferences
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users update own preferences" on public.notification_preferences
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- activity_log: workspace admins see all; board admins see their boards.
-- Inserted only by SECURITY DEFINER triggers.
-- -----------------------------------------------------------------------------
create policy "Admins read activity" on public.activity_log
  for select to authenticated using ((select app_private.can_manage_board(board_id)));
