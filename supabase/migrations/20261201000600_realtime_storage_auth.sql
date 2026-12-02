-- =============================================================================
-- DriveSales Kanban — Realtime broadcasts, Storage bucket, auth hook, seed data
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Realtime (Broadcast from the database)
-- Each change on a board is sent as one small event to the private topic
-- "board:<board_id>"; new notifications go to "user:<user_id>". Clients
-- refetch what changed, so the database stays the single source of truth.
-- -----------------------------------------------------------------------------
create or replace function app_private.broadcast(p_topic text, p_event text, p_payload jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send(p_payload, p_event, p_topic, true);
exception when others then
  -- Realtime must never break a write. Clients also refetch on focus.
  raise warning 'realtime broadcast failed: %', sqlerrm;
end;
$$;

create or replace function app_private.broadcast_board_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r record := case when tg_op = 'DELETE' then old else new end;
  j jsonb := to_jsonb(r);
  v_board uuid;
  v_card uuid;
begin
  if tg_table_name = 'comments' then
    v_card := (j ->> 'card_id')::uuid;
    select board_id into v_board from public.cards where id = v_card;
  elsif tg_table_name = 'boards' then
    v_board := (j ->> 'id')::uuid;
  elsif tg_table_name = 'cards' then
    v_board := (j ->> 'board_id')::uuid;
    v_card := (j ->> 'id')::uuid;
  else
    v_board := (j ->> 'board_id')::uuid;
    v_card := (j ->> 'card_id')::uuid;
  end if;

  if v_board is null then return null; end if;

  perform app_private.broadcast(
    'board:' || v_board::text,
    'change',
    jsonb_build_object(
      'table', tg_table_name,
      'op', tg_op,
      'id', j ->> 'id',
      'card_id', v_card,
      'list_id', j ->> 'list_id',
      'actor', (select auth.uid())
    )
  );
  return null;
end;
$$;

create trigger boards_broadcast after update or delete on public.boards
  for each row execute function app_private.broadcast_board_change();
create trigger lists_broadcast after insert or update or delete on public.lists
  for each row execute function app_private.broadcast_board_change();
create trigger cards_broadcast after insert or update on public.cards
  for each row execute function app_private.broadcast_board_change();
create trigger card_assignees_broadcast after insert or delete on public.card_assignees
  for each row execute function app_private.broadcast_board_change();
create trigger labels_broadcast after insert or update or delete on public.labels
  for each row execute function app_private.broadcast_board_change();
create trigger card_labels_broadcast after insert or delete on public.card_labels
  for each row execute function app_private.broadcast_board_change();
create trigger attachments_broadcast after insert or delete on public.attachments
  for each row execute function app_private.broadcast_board_change();
create trigger comments_broadcast after insert or update or delete on public.comments
  for each row execute function app_private.broadcast_board_change();

create or replace function app_private.broadcast_notification()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform app_private.broadcast('user:' || new.user_id::text, 'notification', jsonb_build_object('id', new.id));
  return null;
end;
$$;
create trigger notifications_broadcast after insert on public.notifications
  for each row execute function app_private.broadcast_notification();

-- Who may LISTEN on which private topic. Nobody may send from the client.
create policy "Members receive board and own-user events"
  on realtime.messages for select to authenticated
  using (
    (realtime.topic() like 'board:%' and (select app_private.is_active_user()))
    or realtime.topic() = 'user:' || (select auth.uid())::text
  );

-- -----------------------------------------------------------------------------
-- Storage: private attachments bucket (no public URLs; access via signed URLs).
-- Object path: boards/<board_id>/cards/<card_id>/<uuid>/<file name>
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'card-attachments', 'card-attachments', false, 26214400,
  array[
    'application/pdf',
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/csv', 'text/plain',
    'application/zip', 'application/x-zip-compressed'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Board id from an object path, or NULL if the path is malformed.
create or replace function app_private.board_from_path(p_name text)
returns uuid
language plpgsql immutable set search_path = ''
as $$
declare
  parts text[] := string_to_array(p_name, '/');
begin
  if array_length(parts, 1) < 6 or parts[1] <> 'boards' or parts[3] <> 'cards' then
    return null;
  end if;
  return parts[2]::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;
grant execute on function app_private.board_from_path(text) to authenticated, service_role;

create policy "Active users can read attachment files"
  on storage.objects for select to authenticated
  using (bucket_id = 'card-attachments' and (select app_private.is_active_user()));

create policy "Board managers upload attachment files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'card-attachments'
    and app_private.can_manage_board(app_private.board_from_path(name))
  );

create policy "Board managers delete attachment files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'card-attachments'
    and app_private.can_manage_board(app_private.board_from_path(name))
  );

-- -----------------------------------------------------------------------------
-- Auth hook: Before User Created. Rejects any account whose email is not at the
-- company domain (workspace.allowed_email_domain). Configure in the Supabase
-- dashboard: Authentication -> Hooks -> Before User Created ->
-- Postgres function public.hook_before_user_created.
-- -----------------------------------------------------------------------------
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_email text := lower(coalesce(event -> 'user' ->> 'email', ''));
  v_domain text;
begin
  select allowed_email_domain into v_domain from public.workspace limit 1;
  if v_domain is null then
    return '{}'::jsonb;  -- domain lock not configured (local development)
  end if;
  if v_email like '%@' || lower(v_domain) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'Only company email addresses can have an account.'
    )
  );
end;
$$;
revoke all on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant select on public.workspace to supabase_auth_admin;
create policy "Auth service reads workspace domain" on public.workspace
  for select to supabase_auth_admin using (true);

-- -----------------------------------------------------------------------------
-- Initial data: the company workspace and two starter templates (spec §5
-- examples; administrators can edit or delete them).
-- -----------------------------------------------------------------------------
insert into public.workspace (name, description)
values ('DriveSales', 'Company workspace')
on conflict (singleton) do nothing;

with t as (
  insert into public.board_templates (name, description)
  values ('Standard', 'To Do, In Progress, Completed')
  returning id
)
insert into public.template_lists (template_id, name, position, is_done_list)
select t.id, v.name, v.pos, v.done
from t, (values ('To Do', 0, false), ('In Progress', 1, false), ('Completed', 2, true)) as v(name, pos, done);

with t as (
  insert into public.board_templates (name, description)
  values ('Extended workflow', 'Backlog through review to completion')
  returning id
)
insert into public.template_lists (template_id, name, position, is_done_list)
select t.id, v.name, v.pos, v.done
from t, (values ('Backlog', 0, false), ('To Do', 1, false), ('In Progress', 2, false),
                ('Under Review', 3, false), ('On Hold', 4, false), ('Completed', 5, true)) as v(name, pos, done);
