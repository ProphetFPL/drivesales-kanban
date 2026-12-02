-- =============================================================================
-- DriveSales Kanban — helper functions and data-integrity triggers
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Permission helpers used by every RLS policy.
-- SECURITY DEFINER so they can read profiles/board_admins without recursing
-- into those tables' own policies. search_path pinned for safety.
-- Policies call them as (select app_private.fn()) so they run once per query.
-- -----------------------------------------------------------------------------
create or replace function app_private.is_active_user()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active
  );
$$;

create or replace function app_private.is_workspace_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active and p.role = 'workspace_admin'
  );
$$;

create or replace function app_private.is_board_admin(p_board_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.board_admins ba
    join public.profiles p on p.id = ba.user_id
    where ba.board_id = p_board_id
      and ba.user_id = (select auth.uid())
      and p.is_active
  );
$$;

-- Workspace admin OR an administrator of this board.
create or replace function app_private.can_manage_board(p_board_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select app_private.is_workspace_admin() or app_private.is_board_admin(p_board_id);
$$;

revoke all on function app_private.is_active_user() from public;
revoke all on function app_private.is_workspace_admin() from public;
revoke all on function app_private.is_board_admin(uuid) from public;
revoke all on function app_private.can_manage_board(uuid) from public;
grant execute on function app_private.is_active_user() to authenticated, service_role;
grant execute on function app_private.is_workspace_admin() to authenticated, service_role;
grant execute on function app_private.is_board_admin(uuid) to authenticated, service_role;
grant execute on function app_private.can_manage_board(uuid) to authenticated, service_role;

-- Public wrapper so the app can ask "what can I do on this board?" in one call.
create or replace function public.my_board_permissions(p_board_id uuid)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'is_workspace_admin', app_private.is_workspace_admin(),
    'is_board_admin',     app_private.is_board_admin(p_board_id),
    'can_manage',         app_private.can_manage_board(p_board_id)
  );
$$;
revoke all on function public.my_board_permissions(uuid) from public, anon;
grant execute on function public.my_board_permissions(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Generic updated_at
-- -----------------------------------------------------------------------------
create or replace function app_private.set_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function app_private.set_updated_at();
create trigger workspace_updated_at before update on public.workspace
  for each row execute function app_private.set_updated_at();
create trigger boards_updated_at before update on public.boards
  for each row execute function app_private.set_updated_at();
create trigger board_templates_updated_at before update on public.board_templates
  for each row execute function app_private.set_updated_at();
create trigger lists_updated_at before update on public.lists
  for each row execute function app_private.set_updated_at();
create trigger cards_updated_at before update on public.cards
  for each row execute function app_private.set_updated_at();
create trigger labels_updated_at before update on public.labels
  for each row execute function app_private.set_updated_at();
create trigger notification_prefs_updated_at before update on public.notification_preferences
  for each row execute function app_private.set_updated_at();

-- Comments: only bump updated_at when the text actually changes (shows "edited").
create or replace function app_private.comments_set_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.content is distinct from old.content then
    new.updated_at := now();
  end if;
  return new;
end;
$$;
create trigger comments_updated_at before update on public.comments
  for each row execute function app_private.comments_set_updated_at();

-- -----------------------------------------------------------------------------
-- "Last updated" on the board overview: bump boards.updated_at whenever
-- something on the board changes.
-- -----------------------------------------------------------------------------
create or replace function app_private.touch_board()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_board uuid;
begin
  v_board := case when tg_op = 'DELETE' then old.board_id else new.board_id end;
  update public.boards set updated_at = now()
   where id = v_board and updated_at < now() - interval '2 seconds';
  return null;
end;
$$;

create trigger lists_touch_board after insert or update or delete on public.lists
  for each row execute function app_private.touch_board();
create trigger cards_touch_board after insert or update on public.cards
  for each row execute function app_private.touch_board();
create trigger labels_touch_board after insert or update or delete on public.labels
  for each row execute function app_private.touch_board();

-- -----------------------------------------------------------------------------
-- New auth user -> profile. Name/photo come from the Google identity or from
-- the metadata the admin supplied when creating the account.
-- -----------------------------------------------------------------------------
create or replace function app_private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_name text;
begin
  v_name := coalesce(
    nullif(btrim(v_meta ->> 'full_name'), ''),
    nullif(btrim(v_meta ->> 'name'), ''),
    split_part(new.email, '@', 1)
  );
  insert into public.profiles (id, full_name, email, avatar_url, role)
  values (
    new.id,
    left(v_name, 120),
    lower(new.email),
    coalesce(v_meta ->> 'avatar_url', v_meta ->> 'picture'),
    'member'  -- the first workspace admin is promoted by scripts/bootstrap-admin.mjs
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app_private.handle_new_user();

-- When the employee first signs in with Google, pick up their Google photo
-- (and real name if the profile still shows the email prefix).
create or replace function app_private.handle_user_metadata_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_avatar text := coalesce(v_meta ->> 'avatar_url', v_meta ->> 'picture');
  v_name text := coalesce(nullif(btrim(v_meta ->> 'full_name'), ''), nullif(btrim(v_meta ->> 'name'), ''));
begin
  update public.profiles p
     set avatar_url = coalesce(p.avatar_url, v_avatar),
         full_name  = case when p.full_name = split_part(p.email, '@', 1) and v_name is not null
                           then left(v_name, 120) else p.full_name end
   where p.id = new.id
     and (p.avatar_url is null or p.full_name = split_part(p.email, '@', 1));
  return new;
end;
$$;

create trigger on_auth_user_updated after update of raw_user_meta_data on auth.users
  for each row execute function app_private.handle_user_metadata_update();

-- -----------------------------------------------------------------------------
-- Profile guard: only workspace admins (or the service role) may change role
-- or active status, nobody may change email here, and the last active
-- workspace admin can never be demoted or deactivated.
-- -----------------------------------------------------------------------------
create or replace function app_private.guard_profile_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  -- Trusted callers: the service-role key (server-side admin code), or SQL run
  -- with no API request at all (migrations, dashboard SQL editor). Every API
  -- request from a signed-in user carries role "authenticated".
  -- (current_user can't be used: inside SECURITY DEFINER it is the owner.)
  v_is_service boolean := coalesce((select auth.role()), 'service_role') = 'service_role';
begin
  if new.email is distinct from old.email and not v_is_service then
    raise exception 'Email addresses cannot be changed here.' using errcode = '42501';
  end if;

  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active)
     and not v_is_service and not app_private.is_workspace_admin() then
    raise exception 'Only workspace administrators can change roles or account status.' using errcode = '42501';
  end if;

  if old.role = 'workspace_admin' and old.is_active
     and (new.role <> 'workspace_admin' or not new.is_active)
     and not exists (
       select 1 from public.profiles
        where role = 'workspace_admin' and is_active and id <> old.id
     ) then
    raise exception 'The workspace must keep at least one active workspace administrator.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
  for each row execute function app_private.guard_profile_update();

-- -----------------------------------------------------------------------------
-- Child rows inherit board_id from their card (client values are ignored).
-- The composite FKs then guarantee consistency.
-- -----------------------------------------------------------------------------
create or replace function app_private.set_board_from_card()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  select c.board_id into new.board_id from public.cards c where c.id = new.card_id;
  if new.board_id is null then
    raise exception 'Card not found.' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger card_assignees_board before insert on public.card_assignees
  for each row execute function app_private.set_board_from_card();
create trigger card_labels_board before insert on public.card_labels
  for each row execute function app_private.set_board_from_card();
create trigger attachments_board before insert on public.attachments
  for each row execute function app_private.set_board_from_card();

-- -----------------------------------------------------------------------------
-- Card rules
--  * an active card must always be in a list
--  * description_text is derived from the Tiptap JSON (for search)
--  * completed_at follows the list's "counts as completed" flag
--  * archived_at / archived_by follow is_archived
-- -----------------------------------------------------------------------------
create or replace function app_private.cards_before_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_done boolean;
begin
  if tg_op = 'INSERT' then
    if new.list_id is null then
      raise exception 'A card must be placed in a list.' using errcode = '23502';
    end if;
    new.is_archived := false;
    new.archived_at := null;
    new.archived_by := null;
  end if;

  -- Restoring an archived card requires a list to return it to.
  if tg_op = 'UPDATE' and old.is_archived and not new.is_archived and new.list_id is null then
    raise exception 'Choose a list to restore this card to.' using errcode = '23502';
  end if;

  if tg_op = 'INSERT' or new.description is distinct from old.description then
    new.description_text := left(coalesce((
      select string_agg(t #>> '{}', ' ')
      from jsonb_path_query(coalesce(new.description, '{}'::jsonb), 'strict $.**.text') as t
    ), ''), 20000);
  end if;

  if (tg_op = 'INSERT' or new.list_id is distinct from old.list_id) and new.list_id is not null then
    select l.is_done_list into v_done from public.lists l where l.id = new.list_id;
    new.completed_at := case when coalesce(v_done, false) then now() else null end;
  end if;

  if tg_op = 'UPDATE' and new.is_archived is distinct from old.is_archived then
    if new.is_archived then
      new.archived_at := now();
      new.archived_by := (select auth.uid());
    else
      new.archived_at := null;
      new.archived_by := null;
    end if;
  end if;

  return new;
end;
$$;

create trigger cards_before_write before insert or update on public.cards
  for each row execute function app_private.cards_before_write();

-- Flipping a list's "completed" flag updates completed_at of its active cards.
create or replace function app_private.lists_done_flag_changed()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.is_done_list and not old.is_done_list then
    update public.cards set completed_at = now()
     where list_id = new.id and not is_archived and completed_at is null;
  elsif old.is_done_list and not new.is_done_list then
    update public.cards set completed_at = null
     where list_id = new.id and completed_at is not null;
  end if;
  return null;
end;
$$;

create trigger lists_done_flag after update of is_done_list on public.lists
  for each row execute function app_private.lists_done_flag_changed();

-- -----------------------------------------------------------------------------
-- List deletion: blocked while the list still holds active cards. Archived
-- cards in it lose their list (FK sets list_id NULL) and are restored to a
-- list chosen at restore time. Skipped when the whole board is being deleted.
-- -----------------------------------------------------------------------------
create or replace function app_private.lists_before_delete()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.boards b where b.id = old.board_id)
     and exists (select 1 from public.cards c where c.list_id = old.id and not c.is_archived) then
    raise exception 'This list still has cards. Move or archive them before deleting the list.'
      using errcode = 'P0001';
  end if;
  return old;
end;
$$;

create trigger lists_before_delete before delete on public.lists
  for each row execute function app_private.lists_before_delete();

-- -----------------------------------------------------------------------------
-- Comment author is always the caller (cannot post as someone else).
-- -----------------------------------------------------------------------------
create or replace function app_private.comments_set_author()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    new.user_id := (select auth.uid());
  end if;
  return new;
end;
$$;
create trigger comments_set_author before insert on public.comments
  for each row execute function app_private.comments_set_author();
