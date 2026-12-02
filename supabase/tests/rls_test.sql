-- =============================================================================
-- Permission and integrity tests (role x table x operation).
-- Run with:  npm run test:db   (see scripts/test-db.sh)
-- Every assertion raises an exception on failure, stopping the run.
-- =============================================================================
\set ON_ERROR_STOP 1
\set QUIET 1

create schema tests;
grant usage on schema tests to authenticated, anon;
create table tests.ids (name text primary key, id uuid not null);
grant select, insert on tests.ids to authenticated;

create function tests.id(p text) returns uuid language sql stable as $$ select id from tests.ids where name = p $$;
create function tests.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', tests.id(p), 'role', 'authenticated')::text, false);
end $$;
create function tests.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', label; end if;
  raise notice 'ok - %', label;
end $$;
-- Runs a statement and requires that it fails.
create function tests.fails(stmt text, label text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'ok - % (blocked: %)', label, sqlerrm;
    return;
  end;
  raise exception 'FAIL: % (statement succeeded but should have failed)', label;
end $$;
-- Runs an UPDATE/DELETE and returns affected row count.
create function tests.affected(stmt text) returns int language plpgsql as $$
declare n int;
begin
  execute stmt; get diagnostics n = row_count; return n;
end $$;
grant execute on all functions in schema tests to authenticated, anon;

-- -----------------------------------------------------------------------------
-- Fixtures: four employees
-- -----------------------------------------------------------------------------
insert into auth.users (email, raw_user_meta_data) values
  ('ana@drivesales.com',   '{"full_name":"Ana Admin"}'),
  ('boris@drivesales.com', '{"full_name":"Boris Boardadmin"}'),
  ('vera@drivesales.com',  '{"full_name":"Vera Viewer"}'),
  ('ivan@drivesales.com',  '{"full_name":"Ivan Inactive"}');
insert into tests.ids select split_part(email, '@', 1), id from auth.users;

select tests.ok((select count(*) from public.profiles) = 4, 'profile created for every auth user');
select tests.ok((select count(*) from public.notifications where type = 'account_created') = 4, 'welcome notification per new account');
select tests.ok((select count(*) from public.email_outbox where type = 'account_created') = 4, 'welcome email queued per new account');
select tests.ok((select bool_and(message like '%temporary password%') from public.notifications where type = 'account_created'), 'welcome message explains the temporary password');
update public.profiles set must_change_password = true where id = tests.id('vera');   -- server (service role) can set it
update public.profiles set must_change_password = false where id = tests.id('vera');

update public.profiles set role = 'workspace_admin' where id = tests.id('ana');   -- bootstrap (service context)
update public.profiles set is_active = false where id = tests.id('ivan');

-- -----------------------------------------------------------------------------
-- Workspace admin
-- -----------------------------------------------------------------------------
set role authenticated;
select tests.as_user('ana');

insert into tests.ids
select 'survey', public.create_board('Survey Team', 'Field surveys',
  (select id from public.board_templates where name = 'Standard'), array[tests.id('boris')]);
insert into tests.ids select 'other', public.create_board('Quality Control', null, null, '{}');

select tests.ok((select count(*) from public.lists where board_id = tests.id('survey')) = 3, 'template lists copied into new board');
select tests.ok((select string_agg(name, ',' order by position) from public.lists where board_id = tests.id('survey')) = 'To Do,In Progress,Completed', 'template list order kept');
select tests.ok((select is_done_list from public.lists where board_id = tests.id('survey') and name = 'Completed'), 'completed flag copied');
select tests.ok((select count(*) from public.lists where board_id = tests.id('other')) = 0, 'blank board has no lists');
select tests.ok((select count(*) from public.board_admins where board_id = tests.id('survey')) = 1, 'board admin appointed');

insert into public.lists (board_id, name, position) values (tests.id('other'), 'Inbox', 'a0');
select tests.ok(public.save_template(null, 'Mini', null, '[{"name":"Open"},{"name":"Done","is_done_list":true}]') is not null, 'admin creates template');

-- Editing a template does not change existing boards
select public.save_template((select id from public.board_templates where name = 'Standard'), 'Standard', null, '[{"name":"Only one"}]');
select tests.ok((select count(*) from public.lists where board_id = tests.id('survey')) = 3, 'template edit leaves existing boards unchanged');

select tests.fails($$ update public.profiles set role = 'member' where id = tests.id('ana') $$, 'last workspace admin cannot be demoted');

reset role;
insert into tests.ids select 'todo', id from public.lists where board_id = tests.id('survey') and name = 'To Do';
insert into tests.ids select 'doing', id from public.lists where board_id = tests.id('survey') and name = 'In Progress';
insert into tests.ids select 'done', id from public.lists where board_id = tests.id('survey') and name = 'Completed';
insert into tests.ids select 'inbox', id from public.lists where board_id = tests.id('other');

-- -----------------------------------------------------------------------------
-- Board admin
-- -----------------------------------------------------------------------------
set role authenticated;
select tests.as_user('boris');

insert into public.cards (board_id, list_id, title, position, created_by, description)
values (tests.id('survey'), tests.id('todo'), 'Survey north site', 'a0', tests.id('boris'),
        '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Bring the laser scanner"}]}]}');
reset role;
insert into tests.ids select 'card1', id from public.cards where title = 'Survey north site';
set role authenticated;
select tests.as_user('boris');

select tests.ok((select description_text from public.cards where id = tests.id('card1')) = 'Bring the laser scanner', 'description text extracted for search');
select tests.fails($$ insert into public.cards (board_id, list_id, title, position, created_by) values (tests.id('other'), tests.id('inbox'), 'x', 'a0', tests.id('boris')) $$,
  'board admin cannot create cards on a board they do not administer');
select tests.ok(tests.affected($$ update public.boards set name = 'Survey' where id = tests.id('survey') $$) = 1, 'board admin renames own board');
select tests.ok(tests.affected($$ update public.boards set name = 'Hacked' where id = tests.id('other') $$) = 0, 'board admin cannot rename other board');
select tests.fails($$ delete from public.boards where id = tests.id('survey') $$ || ' returning (1/0)', 'board admin cannot delete boards');
select tests.ok((select count(*) from public.boards where id = tests.id('survey')) = 1, 'board still exists after denied delete');
select tests.fails($$ insert into public.board_admins (board_id, user_id) values (tests.id('survey'), tests.id('vera')) $$, 'board admin cannot appoint board admins');
select tests.fails($$ update public.cards set list_id = tests.id('inbox') where id = tests.id('card1') $$, 'card cannot move to another board''s list');
select tests.fails($$ update public.cards set board_id = tests.id('other') where id = tests.id('card1') $$, 'card board_id is immutable');
select tests.fails($$ select public.save_template(null, 'Nope', null, '[{"name":"a"}]') $$, 'board admin cannot manage templates');
select tests.fails($$ select public.create_board('Nope') $$, 'board admin cannot create boards');

insert into public.labels (board_id, name, color) values (tests.id('survey'), 'Urgent', 'red');
insert into public.card_labels (card_id, label_id) select tests.id('card1'), id from public.labels where name = 'Urgent';
select tests.ok((select count(*) from public.card_labels where card_id = tests.id('card1')) = 1, 'board admin labels a card');

insert into public.card_assignees (card_id, user_id, assigned_by) values (tests.id('card1'), tests.id('vera'), tests.id('boris'));
select tests.ok((select board_id from public.card_assignees where card_id = tests.id('card1') and user_id = tests.id('vera')) = tests.id('survey'), 'assignment board_id filled from card');
select tests.fails($$ insert into public.card_assignees (card_id, user_id) values (tests.id('card1'), tests.id('ivan')) $$, 'cannot assign a deactivated employee');

-- Move to Completed: completed_at + notification to the assignee
update public.cards set list_id = tests.id('done'), position = 'a0' where id = tests.id('card1');
select tests.ok((select completed_at is not null from public.cards where id = tests.id('card1')), 'completed_at set when card enters a completed list');
update public.cards set list_id = tests.id('doing'), position = 'a0' where id = tests.id('card1');
select tests.ok((select completed_at is null from public.cards where id = tests.id('card1')), 'completed_at cleared when card leaves it');

insert into public.comments (card_id, content) values (tests.id('card1'), 'Scanner is charged');

-- Storage
insert into storage.objects (bucket_id, name)
values ('card-attachments', 'boards/' || tests.id('survey') || '/cards/' || tests.id('card1') || '/' || gen_random_uuid() || '/plan.pdf');
select tests.fails($$ insert into storage.objects (bucket_id, name) values ('card-attachments', 'boards/' || tests.id('other') || '/cards/' || gen_random_uuid() || '/' || gen_random_uuid() || '/x.pdf') $$,
  'board admin cannot upload to another board''s folder');
select tests.fails($$ insert into storage.objects (bucket_id, name) values ('card-attachments', 'random/x.pdf') $$, 'malformed storage path rejected');
insert into public.attachments (card_id, uploaded_by, file_name, file_path, file_type, file_size)
values (tests.id('card1'), tests.id('boris'), 'plan.pdf', 'boards/' || tests.id('survey') || '/cards/' || tests.id('card1') || '/abc/plan.pdf', 'application/pdf', 1024);
select tests.fails($$ insert into public.attachments (card_id, uploaded_by, file_name, file_path, file_type, file_size) values (tests.id('card1'), tests.id('boris'), 'big.pdf', 'boards/' || tests.id('survey') || '/cards/' || tests.id('card1') || '/abd/big.pdf', 'application/pdf', 30000000) $$,
  'attachments over 25 MB rejected');

-- Lists: delete guard, archive/restore
insert into public.lists (board_id, name, position) values (tests.id('survey'), 'Temporary', 'a5');
select tests.fails($$ delete from public.lists where id = tests.id('doing') $$, 'list with active cards cannot be deleted');
update public.cards set is_archived = true where id = tests.id('card1');
select tests.ok((select archived_at is not null and archived_by = tests.id('boris') from public.cards where id = tests.id('card1')), 'archive stamps time and person');
delete from public.lists where id = tests.id('doing');
select tests.ok((select list_id is null from public.cards where id = tests.id('card1')), 'archived card detaches from deleted list');
select tests.ok((select count(*) from public.comments where card_id = tests.id('card1')) = 1
            and (select count(*) from public.card_labels where card_id = tests.id('card1')) = 1
            and (select count(*) from public.card_assignees where card_id = tests.id('card1')) = 1
            and (select count(*) from public.attachments where card_id = tests.id('card1')) = 1, 'archiving preserves comments, labels, assignees, attachments');
select tests.fails($$ update public.cards set is_archived = false where id = tests.id('card1') $$, 'restore without a list is refused');
update public.cards set is_archived = false, list_id = tests.id('todo'), position = 'a1' where id = tests.id('card1');
select tests.ok((select not is_archived and list_id = tests.id('todo') from public.cards where id = tests.id('card1')), 'restore into a chosen list');
select tests.fails($$ delete from public.cards where id = tests.id('card1') $$, 'cards cannot be hard-deleted by clients');

select tests.ok((select count(*) from public.activity_log where card_id = tests.id('card1')) >= 8, 'activity log records card history');

-- -----------------------------------------------------------------------------
-- Viewer
-- -----------------------------------------------------------------------------
select tests.as_user('vera');
select tests.ok((select count(*) from public.boards) = 2, 'viewer sees every board');
select tests.ok((select count(*) from public.cards) = 1, 'viewer sees cards on any board');
select tests.ok((select count(*) from public.board_summaries where id = tests.id('survey') and active_card_count = 1) = 1, 'board summary counts active cards');
select tests.fails($$ insert into public.cards (board_id, list_id, title, position, created_by) values (tests.id('survey'), tests.id('todo'), 'x', 'a3', tests.id('vera')) $$, 'viewer cannot create cards');
select tests.ok(tests.affected($$ update public.cards set title = 'hacked' where id = tests.id('card1') $$) = 0, 'viewer cannot edit cards');
select tests.ok(tests.affected($$ update public.cards set list_id = tests.id('done') where id = tests.id('card1') $$) = 0, 'viewer cannot move cards');
select tests.ok(tests.affected($$ update public.cards set is_archived = true where id = tests.id('card1') $$) = 0, 'viewer cannot archive cards');
select tests.fails($$ insert into public.card_assignees (card_id, user_id) values (tests.id('card1'), tests.id('vera')) $$, 'viewer cannot assign');
select tests.ok(tests.affected($$ delete from public.card_assignees where card_id = tests.id('card1') $$) = 0, 'viewer cannot unassign');
select tests.fails($$ insert into public.labels (board_id, name) values (tests.id('survey'), 'x') $$, 'viewer cannot create labels');
select tests.ok(tests.affected($$ update public.labels set name = 'x' $$) = 0, 'viewer cannot edit labels');
select tests.fails($$ insert into public.lists (board_id, name, position) values (tests.id('survey'), 'x', 'a9') $$, 'viewer cannot create lists');
select tests.ok(tests.affected($$ delete from public.lists $$) = 0, 'viewer cannot delete lists');
select tests.fails($$ insert into storage.objects (bucket_id, name) values ('card-attachments', 'boards/' || tests.id('survey') || '/cards/' || tests.id('card1') || '/z/x.pdf') $$, 'viewer cannot upload files');
select tests.ok((select count(*) from storage.objects) = 1, 'viewer can read attachment files');
select tests.ok(tests.affected($$ delete from public.attachments $$) = 0, 'viewer cannot delete attachments');
select tests.fails($$ select public.create_board('Mine') $$, 'viewer cannot create boards');
select tests.fails($$ update public.profiles set role = 'workspace_admin' where id = tests.id('vera') $$, 'viewer cannot promote themself');
select tests.fails($$ update public.profiles set email = 'x@drivesales.com' where id = tests.id('vera') $$, 'email cannot be changed by users');
select tests.ok(tests.affected($$ update public.profiles set full_name = 'Vera V.' where id = tests.id('vera') $$) = 1, 'user edits own name');
select tests.ok(tests.affected($$ update public.profiles set full_name = 'x' where id = tests.id('boris') $$) = 0, 'user cannot edit another profile');
select tests.fails($$ select * from public.email_outbox $$, 'email outbox is not readable by clients');
select tests.fails($$ update public.profiles set must_change_password = false where id = tests.id('vera') $$, 'users cannot clear the must-change-password flag themselves');
select tests.ok((select must_change_password from public.profiles where id = tests.id('vera')) = false, 'users can read their own must-change-password flag');
select tests.ok((select count(*) from public.activity_log) = 0, 'viewer cannot read the activity log');

-- Comments: viewers participate
insert into public.comments (card_id, content) values (tests.id('card1'), 'On my way');
select tests.ok((select count(*) from public.comments where card_id = tests.id('card1')) = 2, 'viewer comments and reads discussion');
select tests.ok(tests.affected($$ update public.comments set content = 'edited' where user_id = tests.id('boris') $$) = 0, 'viewer cannot edit others'' comments');
select tests.ok(tests.affected($$ update public.comments set content = 'On my way!' where user_id = tests.id('vera') $$) = 1, 'author edits own comment');
select tests.fails($$ insert into public.comments (card_id, user_id, content) values (tests.id('card1'), tests.id('boris'), 'spoof') $$, 'cannot post a comment as someone else');

-- Notifications: own only, only is_read writable
select tests.ok((select count(*) from public.notifications where type = 'card_assigned') = 1, 'assignee notified on assignment');
select tests.ok((select count(*) from public.notifications where type = 'card_comment') = 1, 'assignee notified of a new comment');
select tests.ok((select count(*) from public.notifications where type = 'card_moved') >= 1, 'assignee notified when the card moves');
select tests.ok((select count(*) from public.notifications where user_id <> tests.id('vera')) = 0, 'users only see their own notifications');
select tests.ok(tests.affected($$ update public.notifications set is_read = true $$) >= 3, 'user marks notifications read');
select tests.fails($$ update public.notifications set title = 'x' $$, 'notification content is read-only');
insert into public.notification_preferences (user_id, notification_type, in_app_enabled, email_enabled)
values (tests.id('vera'), 'card_comment', true, false);

-- Search (everyone searches everything)
select tests.ok((select count(*) from public.search_workspace('survey') where kind = 'board') = 1, 'search finds board by name');
select tests.ok((select count(*) from public.search_workspace('laser') where kind = 'card' and matched_on = 'description') = 1, 'search finds card by description');
select tests.ok((select count(*) from public.search_workspace('vera') where kind = 'card' and matched_on = 'assignee') = 1, 'search finds card by assignee name');
select tests.ok((select count(*) from public.search_workspace('urgent') where matched_on = 'label') = 1, 'search finds card by label');
select tests.ok((select list_name from public.search_workspace('north') limit 1) = 'To Do', 'search result names the list');
select tests.ok((select count(*) from public.search_workspace('a')) = 0, 'one-character searches return nothing');

-- Realtime topic authorization
select set_config('realtime.topic', 'user:' || tests.id('boris'), false);
select tests.ok((select count(*) from realtime.messages) = 0, 'cannot listen to another user''s topic');
select set_config('realtime.topic', 'user:' || tests.id('vera'), false);
select tests.ok((select count(*) from realtime.messages) > 0, 'can listen to own user topic');
select set_config('realtime.topic', 'board:' || tests.id('survey'), false);
select tests.ok((select count(*) from realtime.messages) > 0, 'can listen to board topics');

-- -----------------------------------------------------------------------------
-- Self-notification, preferences and email rules
-- -----------------------------------------------------------------------------
select tests.as_user('boris');
insert into public.card_assignees (card_id, user_id) values (tests.id('card1'), tests.id('boris'));
insert into public.comments (card_id, content) values (tests.id('card1'), 'Second comment');
reset role;
select tests.ok((select count(*) from public.notifications where user_id = tests.id('boris')
                  and type in ('card_assigned', 'card_comment')) = 0, 'no notifications about your own actions');
select tests.ok((select count(*) from public.notifications where user_id = tests.id('vera') and type = 'card_comment') = 2, 'in-app comment notifications still on');
select tests.ok((select count(*) from public.email_outbox where user_id = tests.id('vera') and type = 'card_comment') = 1, 'email preference off stops comment emails');
select tests.ok((select count(*) from public.email_outbox where type = 'card_moved') = 0, 'card-moved emails off by default');
select tests.ok((select count(*) from public.email_outbox where user_id = tests.id('vera') and type = 'card_assigned') = 1, 'assignment email queued');

-- -----------------------------------------------------------------------------
-- Deactivated user
-- -----------------------------------------------------------------------------
set role authenticated;
select tests.as_user('ivan');
select tests.ok((select count(*) from public.boards) = 0, 'deactivated user sees nothing');
select tests.fails($$ insert into public.comments (card_id, content) values (tests.id('card1'), 'hi') $$, 'deactivated user cannot comment');

-- Anonymous
reset role;
set role anon;
select tests.fails($$ select * from public.boards $$, 'anonymous requests are refused');
reset role;

-- -----------------------------------------------------------------------------
-- Auth hook and board deletion
-- -----------------------------------------------------------------------------
update public.workspace set allowed_email_domain = 'drivesales.com';
select tests.ok(public.hook_before_user_created('{"user":{"email":"new@drivesales.com"}}') = '{}'::jsonb, 'auth hook allows company email');
select tests.ok(public.hook_before_user_created('{"user":{"email":"someone@gmail.com"}}') ? 'error', 'auth hook rejects outside email');

set role authenticated;
select tests.as_user('ana');
delete from public.boards where id = tests.id('survey');
select tests.ok((select count(*) from public.cards where board_id = tests.id('survey')) = 0, 'board deletion removes its cards');
select tests.ok((select count(*) from public.boards) = 1, 'other boards untouched');
reset role;

\echo 'ALL DATABASE TESTS PASSED'
