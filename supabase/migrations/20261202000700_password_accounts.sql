-- =============================================================================
-- DriveSales Kanban — email + password accounts (replaces Google sign-in)
--
-- Workspace admins create accounts with a temporary password and hand it to
-- the employee. must_change_password forces a new password at first sign-in
-- (and after an admin resets it). Only server code using the service role can
-- set this flag: clients have no UPDATE grant on the column.
-- =============================================================================

alter table public.profiles
  add column if not exists must_change_password boolean not null default false;

-- Welcome notification text for password accounts.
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
    'Your account is ready. Sign in with your email and the temporary password your administrator gave you; you will then choose your own password.',
    null, null, 'account_created');
  return null;
end;
$$;
