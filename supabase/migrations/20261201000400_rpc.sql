-- =============================================================================
-- DriveSales Kanban — RPC functions for multi-step operations.
-- All are SECURITY INVOKER: they run with the caller's privileges, so every
-- statement inside is still checked by RLS.
-- =============================================================================

-- Fractional-index key for the n-th item of a fresh list (n = 0..61).
-- Matches the key format of the `fractional-indexing` npm package ('a0', 'a1', ...).
create or replace function app_private.initial_position(n integer)
returns text
language sql immutable set search_path = ''
as $$
  select 'a' || substr('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', n + 1, 1);
$$;
grant execute on function app_private.initial_position(integer) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- create_board: board + lists (blank or copied from a template) + board admins,
-- in one transaction. Only workspace admins pass the RLS insert check.
-- -----------------------------------------------------------------------------
create or replace function public.create_board(
  p_name text,
  p_description text default null,
  p_template_id uuid default null,
  p_admin_ids uuid[] default '{}'
)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_board_id uuid;
  v_workspace_id uuid;
  v_uid uuid := (select auth.uid());
begin
  if not app_private.is_workspace_admin() then
    raise exception 'Only workspace administrators can create boards.' using errcode = '42501';
  end if;

  select id into v_workspace_id from public.workspace limit 1;

  insert into public.boards (workspace_id, name, description, created_by)
  values (v_workspace_id, btrim(p_name), nullif(btrim(coalesce(p_description, '')), ''), v_uid)
  returning id into v_board_id;

  if p_template_id is not null then
    if not exists (select 1 from public.board_templates where id = p_template_id) then
      raise exception 'Template not found.' using errcode = 'P0002';
    end if;
    insert into public.lists (board_id, name, position, is_done_list)
    select v_board_id, tl.name, app_private.initial_position((row_number() over (order by tl.position))::int - 1), tl.is_done_list
      from public.template_lists tl
     where tl.template_id = p_template_id
     order by tl.position
     limit 62;
  end if;

  insert into public.board_admins (board_id, user_id, assigned_by)
  select v_board_id, a, v_uid from unnest(coalesce(p_admin_ids, '{}')) as a
  on conflict do nothing;

  return v_board_id;
end;
$$;
revoke all on function public.create_board(text, text, uuid, uuid[]) from public, anon;
grant execute on function public.create_board(text, text, uuid, uuid[]) to authenticated;

-- -----------------------------------------------------------------------------
-- save_template: create or update a template and replace its lists atomically.
-- p_lists: [{"name": "To Do", "is_done_list": false}, ...] in display order.
-- Boards created earlier from this template are NOT affected.
-- -----------------------------------------------------------------------------
create or replace function public.save_template(
  p_template_id uuid,
  p_name text,
  p_description text,
  p_lists jsonb
)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid := p_template_id;
begin
  if not app_private.is_workspace_admin() then
    raise exception 'Only workspace administrators can manage templates.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_lists) <> 'array' or jsonb_array_length(p_lists) = 0 then
    raise exception 'A template needs at least one list.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lists) > 30 then
    raise exception 'A template can have at most 30 lists.' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.board_templates (name, description, created_by)
    values (btrim(p_name), nullif(btrim(coalesce(p_description, '')), ''), (select auth.uid()))
    returning id into v_id;
  else
    update public.board_templates
       set name = btrim(p_name), description = nullif(btrim(coalesce(p_description, '')), '')
     where id = v_id;
    if not found then
      raise exception 'Template not found.' using errcode = 'P0002';
    end if;
    delete from public.template_lists where template_id = v_id;
  end if;

  insert into public.template_lists (template_id, name, position, is_done_list)
  select v_id, btrim(e.value ->> 'name'), (e.ordinality - 1)::int, coalesce((e.value ->> 'is_done_list')::boolean, false)
    from jsonb_array_elements(p_lists) with ordinality as e(value, ordinality);

  return v_id;
end;
$$;
revoke all on function public.save_template(uuid, text, text, jsonb) from public, anon;
grant execute on function public.save_template(uuid, text, text, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- search_workspace: global search (spec §7). Matches board names, card titles,
-- card descriptions, assignee names and label names. Archived cards excluded.
-- Runs as the caller, so RLS decides what is visible (everything, for active users).
-- -----------------------------------------------------------------------------
create or replace function public.search_workspace(p_query text, p_limit integer default 40)
returns table (
  kind        text,      -- 'board' | 'card'
  id          uuid,
  title       text,
  snippet     text,
  matched_on  text,      -- 'name' | 'title' | 'description' | 'assignee' | 'label'
  board_id    uuid,
  board_name  text,
  list_id     uuid,
  list_name   text,
  updated_at  timestamptz
)
language sql stable security invoker set search_path = ''
as $$
  with q as (
    select '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat
  ),
  board_hits as (
    select 'board'::text as kind, b.id, b.name as title, coalesce(b.description, '') as snippet,
           'name'::text as matched_on, b.id as board_id, b.name as board_name,
           null::uuid as list_id, null::text as list_name, b.updated_at
      from public.boards b, q
     where b.name ilike q.pat
  ),
  card_hits as (
    select 'card'::text as kind, c.id, c.title, left(c.description_text, 160) as snippet,
           case
             when c.title ilike q.pat then 'title'
             when c.description_text ilike q.pat then 'description'
             when exists (select 1 from public.card_assignees ca join public.profiles p on p.id = ca.user_id
                           where ca.card_id = c.id and p.full_name ilike q.pat) then 'assignee'
             else 'label'
           end as matched_on,
           b.id as board_id, b.name as board_name, l.id as list_id, l.name as list_name, c.updated_at
      from public.cards c
      join public.boards b on b.id = c.board_id
      join public.lists l on l.id = c.list_id
      cross join q
     where not c.is_archived
       and (
         c.title ilike q.pat
         or c.description_text ilike q.pat
         or exists (select 1 from public.card_assignees ca join public.profiles p on p.id = ca.user_id
                     where ca.card_id = c.id and p.full_name ilike q.pat)
         or exists (select 1 from public.card_labels cl join public.labels lb on lb.id = cl.label_id
                     where cl.card_id = c.id and lb.name ilike q.pat)
       )
  )
  select * from (
    select * from board_hits
    union all
    select * from card_hits
  ) r
  where char_length(btrim(p_query)) >= 2
  order by (r.kind = 'board') desc, r.updated_at desc
  limit least(greatest(coalesce(p_limit, 40), 1), 100);
$$;
revoke all on function public.search_workspace(text, integer) from public, anon;
grant execute on function public.search_workspace(text, integer) to authenticated;
