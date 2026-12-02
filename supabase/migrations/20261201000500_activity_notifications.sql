-- =============================================================================
-- DriveSales Kanban — activity log, notifications, email outbox
-- All functions here are SECURITY DEFINER triggers: clients cannot write
-- activity, notifications or emails directly.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Activity log
-- -----------------------------------------------------------------------------
create or replace function app_private.log_activity(
  p_board uuid, p_card uuid, p_action text, p_description text, p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- Skip when the board/card is being deleted (cascade) — nothing to log against.
  if not exists (select 1 from public.boards where id = p_board) then return; end if;
  if p_card is not null and not exists (select 1 from public.cards where id = p_card) then return; end if;
  insert into public.activity_log (user_id, board_id, card_id, action_type, action_description, metadata)
  values ((select auth.uid()), p_board, p_card, p_action, p_description, coalesce(p_metadata, '{}'::jsonb));
end;
$$;

create or replace function app_private.cards_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_from text;
  v_to text;
begin
  if tg_op = 'INSERT' then
    select name into v_to from public.lists where id = new.list_id;
    perform app_private.log_activity(new.board_id, new.id, 'card_created',
      format('created this card in %s', coalesce(v_to, 'a list')), jsonb_build_object('list_id', new.list_id));
    return null;
  end if;

  if new.is_archived is distinct from old.is_archived then
    perform app_private.log_activity(new.board_id, new.id,
      case when new.is_archived then 'card_archived' else 'card_restored' end,
      case when new.is_archived then 'archived this card' else 'restored this card' end);
  end if;

  if new.list_id is distinct from old.list_id and new.list_id is not null and old.list_id is not null then
    select name into v_from from public.lists where id = old.list_id;
    select name into v_to from public.lists where id = new.list_id;
    perform app_private.log_activity(new.board_id, new.id, 'card_moved',
      format('moved this card from %s to %s', coalesce(v_from, '?'), coalesce(v_to, '?')),
      jsonb_build_object('from_list_id', old.list_id, 'to_list_id', new.list_id));
  end if;

  if new.title is distinct from old.title then
    perform app_private.log_activity(new.board_id, new.id, 'card_renamed',
      format('renamed this card from "%s" to "%s"', left(old.title, 80), left(new.title, 80)));
  end if;

  if new.description is distinct from old.description then
    perform app_private.log_activity(new.board_id, new.id, 'card_description_updated', 'updated the description');
  end if;
  return null;
end;
$$;
create trigger cards_activity after insert or update on public.cards
  for each row execute function app_private.cards_activity();

create or replace function app_private.assignees_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r record := case when tg_op = 'DELETE' then old else new end;
  v_name text;
begin
  select full_name into v_name from public.profiles where id = r.user_id;
  perform app_private.log_activity(r.board_id, r.card_id,
    case when tg_op = 'INSERT' then 'assignee_added' else 'assignee_removed' end,
    case when tg_op = 'INSERT' then format('assigned %s', v_name) else format('removed %s', v_name) end,
    jsonb_build_object('user_id', r.user_id));
  return null;
end;
$$;
create trigger card_assignees_activity after insert or delete on public.card_assignees
  for each row execute function app_private.assignees_activity();

create or replace function app_private.card_labels_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r record := case when tg_op = 'DELETE' then old else new end;
  v_name text;
begin
  select name into v_name from public.labels where id = r.label_id;
  if v_name is null then return null; end if;  -- label itself being deleted
  perform app_private.log_activity(r.board_id, r.card_id,
    case when tg_op = 'INSERT' then 'label_added' else 'label_removed' end,
    case when tg_op = 'INSERT' then format('added the label %s', v_name) else format('removed the label %s', v_name) end,
    jsonb_build_object('label_id', r.label_id));
  return null;
end;
$$;
create trigger card_labels_activity after insert or delete on public.card_labels
  for each row execute function app_private.card_labels_activity();

create or replace function app_private.attachments_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r record := case when tg_op = 'DELETE' then old else new end;
begin
  perform app_private.log_activity(r.board_id, r.card_id,
    case when tg_op = 'INSERT' then 'attachment_added' else 'attachment_removed' end,
    case when tg_op = 'INSERT' then format('attached %s', r.file_name) else format('removed the attachment %s', r.file_name) end);
  return null;
end;
$$;
create trigger attachments_activity after insert or delete on public.attachments
  for each row execute function app_private.attachments_activity();

create or replace function app_private.comments_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_board uuid;
begin
  select board_id into v_board from public.cards where id = new.card_id;
  perform app_private.log_activity(v_board, new.card_id, 'comment_added', 'commented on this card',
    jsonb_build_object('comment_id', new.id));
  return null;
end;
$$;
create trigger comments_activity after insert on public.comments
  for each row execute function app_private.comments_activity();

create or replace function app_private.lists_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform app_private.log_activity(new.board_id, null, 'list_created', format('added the list %s', new.name));
  elsif tg_op = 'UPDATE' and new.name is distinct from old.name then
    perform app_private.log_activity(new.board_id, null, 'list_renamed', format('renamed the list %s to %s', old.name, new.name));
  elsif tg_op = 'DELETE' then
    perform app_private.log_activity(old.board_id, null, 'list_deleted', format('deleted the list %s', old.name));
  end if;
  return null;
end;
$$;
create trigger lists_activity after insert or update or delete on public.lists
  for each row execute function app_private.lists_activity();

-- -----------------------------------------------------------------------------
-- Notifications
-- -----------------------------------------------------------------------------

-- Default email setting when the user has not saved a preference.
-- "Card moved" is the noisiest event, so its email is off by default.
create or replace function app_private.default_email_enabled(p_type public.notification_type)
returns boolean
language sql immutable set search_path = ''
as $$
  select p_type <> 'card_moved';
$$;

-- Create an in-app notification and/or queue an email, honouring preferences.
--  * never notifies the person who performed the action (except account_created)
--  * never notifies deactivated users
--  * (user_id, dedupe_key) is unique, so one event can't notify twice
create or replace function app_private.notify(
  p_user uuid,
  p_type public.notification_type,
  p_title text,
  p_message text,
  p_card uuid,
  p_board uuid,
  p_dedupe text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_profile public.profiles%rowtype;
  v_in_app boolean;
  v_email boolean;
  v_notification_id uuid;
begin
  if p_user is null then return; end if;
  if p_type <> 'account_created' and p_user = v_actor then return; end if;

  select * into v_profile from public.profiles where id = p_user;
  if not found or not v_profile.is_active then return; end if;

  select np.in_app_enabled, np.email_enabled into v_in_app, v_email
    from public.notification_preferences np
   where np.user_id = p_user and np.notification_type = p_type;
  v_in_app := coalesce(v_in_app, true);
  v_email  := coalesce(v_email, app_private.default_email_enabled(p_type));

  if v_in_app then
    insert into public.notifications (user_id, actor_id, type, title, message, related_card_id, related_board_id, dedupe_key)
    values (p_user, v_actor, p_type, p_title, p_message, p_card, p_board, p_dedupe)
    on conflict (user_id, dedupe_key) do nothing
    returning id into v_notification_id;
    -- Duplicate event: already notified, so don't email again either.
    if v_notification_id is null then return; end if;
  end if;

  if v_email then
    insert into public.email_outbox (notification_id, user_id, to_email, type, subject, payload)
    values (v_notification_id, p_user, v_profile.email, p_type, p_title,
            jsonb_build_object('title', p_title, 'message', p_message, 'card_id', p_card,
                               'board_id', p_board, 'recipient_name', v_profile.full_name));
  end if;
end;
$$;

create or replace function app_private.actor_name()
returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce((select full_name from public.profiles where id = (select auth.uid())), 'An administrator');
$$;

-- Assigned / removed
create or replace function app_private.assignees_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r record := case when tg_op = 'DELETE' then old else new end;
  v_card record;
begin
  select c.id, c.title, c.board_id, b.name as board_name into v_card
    from public.cards c join public.boards b on b.id = c.board_id where c.id = r.card_id;
  if v_card.id is null then return null; end if;  -- card/board being deleted

  if tg_op = 'INSERT' then
    perform app_private.notify(r.user_id, 'card_assigned',
      'You were assigned to a card',
      format('%s assigned you to "%s" on %s', app_private.actor_name(), v_card.title, v_card.board_name),
      v_card.id, v_card.board_id,
      format('card_assigned:%s:%s', r.card_id, txid_current()));
  else
    perform app_private.notify(r.user_id, 'card_unassigned',
      'You were removed from a card',
      format('%s removed you from "%s" on %s', app_private.actor_name(), v_card.title, v_card.board_name),
      v_card.id, v_card.board_id,
      format('card_unassigned:%s:%s', r.card_id, txid_current()));
  end if;
  return null;
end;
$$;
create trigger card_assignees_notify after insert or delete on public.card_assignees
  for each row execute function app_private.assignees_notify();

-- New comment -> the card's assignees (except the author)
create or replace function app_private.comments_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_card record;
  v_assignee uuid;
begin
  select c.id, c.title, c.board_id, b.name as board_name into v_card
    from public.cards c join public.boards b on b.id = c.board_id where c.id = new.card_id;

  for v_assignee in select user_id from public.card_assignees where card_id = new.card_id loop
    perform app_private.notify(v_assignee, 'card_comment',
      format('New comment on "%s"', left(v_card.title, 80)),
      format('%s: %s', app_private.actor_name(), left(new.content, 200)),
      v_card.id, v_card.board_id,
      format('card_comment:%s', new.id));
  end loop;
  return null;
end;
$$;
create trigger comments_notify after insert on public.comments
  for each row execute function app_private.comments_notify();

-- Card moved to another list -> the card's assignees (except the mover)
create or replace function app_private.cards_move_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_to text;
  v_board text;
  v_assignee uuid;
begin
  if new.list_id is null or old.list_id is null or new.list_id = old.list_id or new.is_archived then
    return null;
  end if;
  select name into v_to from public.lists where id = new.list_id;
  select name into v_board from public.boards where id = new.board_id;
  for v_assignee in select user_id from public.card_assignees where card_id = new.id loop
    perform app_private.notify(v_assignee, 'card_moved',
      format('"%s" moved to %s', left(new.title, 80), v_to),
      format('%s moved "%s" to %s on %s', app_private.actor_name(), new.title, v_to, v_board),
      new.id, new.board_id,
      format('card_moved:%s:%s', new.id, txid_current()));
  end loop;
  return null;
end;
$$;
create trigger cards_move_notify after update of list_id on public.cards
  for each row execute function app_private.cards_move_notify();

-- Account created -> welcome notification + email to the new employee
create or replace function app_private.profiles_welcome_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_ws text;
begin
  select name into v_ws from public.workspace limit 1;
  perform app_private.notify(new.id, 'account_created',
    format('Welcome to %s Kanban', coalesce(v_ws, 'the company')),
    'Your account is ready. Sign in with your company Google account to see every board.',
    null, null, 'account_created');
  return null;
end;
$$;
create trigger profiles_welcome_notify after insert on public.profiles
  for each row execute function app_private.profiles_welcome_notify();

-- -----------------------------------------------------------------------------
-- Email worker helpers (called only by the send-emails Edge Function with the
-- service-role key). Claims a batch atomically so parallel runs never send twice.
-- -----------------------------------------------------------------------------
create or replace function public.claim_email_batch(p_limit integer default 25)
returns setof public.email_outbox
language sql security definer set search_path = ''
as $$
  update public.email_outbox e
     set status = 'sending', attempts = e.attempts + 1
   where e.id in (
     select id from public.email_outbox
      where (status = 'pending' and next_attempt_at <= now())
         or (status = 'sending' and next_attempt_at <= now() - interval '10 minutes')  -- stuck worker
      order by created_at
      limit greatest(1, least(p_limit, 100))
      for update skip locked
   )
  returning e.*;
$$;
revoke all on function public.claim_email_batch(integer) from public, anon, authenticated;
grant execute on function public.claim_email_batch(integer) to service_role;
