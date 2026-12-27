-- Runs as a signed-in person, the way the app does.
create function act(n int) returns void language sql as
  $$ select set_config('request.uid', '00000000-0000-0000-0000-00000000000' || n, false) $$;
create function u(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function ms(t timestamptz) returns bigint language sql as $$ select (extract(epoch from t) * 1000)::bigint $$;
create function ok(cond boolean, label text) returns text language plpgsql as
  $$ begin if cond is not true then raise exception 'FAILED: %', label; end if; return 'ok  ' || label; end $$;
create function fails(q text, part text, label text) returns text language plpgsql as $$
begin
  begin execute q;
  exception when others then
    if sqlerrm ilike '%' || part || '%' then return 'ok  ' || label; end if;
    raise exception 'FAILED: % (got: %)', label, sqlerrm;
  end;
  raise exception 'FAILED: % (no error)', label;
end $$;
create function item(n int, s timestamptz, mins int, l boolean default false) returns jsonb language sql as $$
  select jsonb_build_object('id', ('10000000-0000-0000-0000-' || lpad(n::text, 12, '0')), 'startedAt', ms(s),
    'endedAt', ms(s + make_interval(mins => mins)), 'locked', l) $$;
grant execute on all functions in schema public to authenticated;
revoke execute on function require_profile(), week_start() from authenticated;
-- A fixed point an hour ago, but never before this week began.
create table clock as select greatest(now() - interval '60 minutes', week_start() + interval '1 second') as t;
grant select on clock to authenticated;

set role authenticated;
select act(1);
select fails('select create_group(''x'')', 'username', 'a username is needed before anything else');
select fails('select set_username(''a b'')', '3 to 20', 'odd usernames are refused');
select fails('select set_username(''Admin'')', 'taken', 'reserved usernames are refused');
select ok(set_username(' Asha_1 ') = 'asha_1', 'usernames are tidied');
select act(2); select fails('select set_username(''ASHA_1'')', 'taken', 'usernames are unique in any case');
select set_username('ben'); select act(3); select set_username('chen'); select act(4); select set_username('dee');

select act(1);
select ok((select count(*) from profiles) = 1, 'people can read only their own profile');
select fails('select * from sessions', 'permission', 'sessions cannot be read directly');
select fails('insert into profiles values (u(1), ''zed'')', 'permission', 'profiles cannot be written directly');
select fails('update profiles set username = ''zed''', 'permission', 'profiles cannot be changed directly');
select fails('select require_profile()', 'permission', 'helpers cannot be called directly');

select ok(array_length(submit_sessions(jsonb_build_array(item(1, (select t from clock), 10))), 1) = 1, 'a session is accepted');
select ok(xp = 10, 'a minute earns 1 XP') from weekly_leaderboard() where is_me;
select submit_sessions(jsonb_build_array(item(1, (select t from clock), 10)));
select ok(xp = 10, 'sending it twice counts once') from weekly_leaderboard() where is_me;
select submit_sessions(jsonb_build_array(item(2, (select t from clock) + interval '5 minutes', 10)));
select ok(xp = 10, 'overlapping sessions are ignored') from weekly_leaderboard() where is_me;
select ok(submit_sessions(jsonb_build_array(item(3, now(), 60))) = '{}', 'unfinished sessions are left for later');
select submit_sessions(jsonb_build_array(item(4, now() - interval '9 days', 60)));
select fails('select submit_sessions(''{}'')', 'up to 100', 'only lists are accepted');

select act(2);
select submit_sessions(jsonb_build_array(item(1, (select t from clock) + interval '20 minutes', 10)));
select ok(not exists (select 1 from weekly_leaderboard() where is_me), 'someone else''s session id cannot be reused');
select submit_sessions(jsonb_build_array(item(5, (select t from clock), 10, true)));
select ok(xp = 15 and place = 1, 'Locked earns 1.5x and ranks first') from weekly_leaderboard() where is_me;
select ok((select count(*) from weekly_leaderboard()) = 2, 'others appear on the leaderboard');
select set_leaderboard_visibility(false);
select ok(exists (select 1 from weekly_leaderboard() where is_me), 'hidden people still see themselves');
select act(1); select ok((select count(*) from weekly_leaderboard()) = 1, 'hidden people are not shown to others');

select act(3);
select submit_sessions(jsonb_build_array(
  item(6, date_trunc('day', now() at time zone 'utc') at time zone 'utc' - interval '2 days', 400),
  item(7, date_trunc('day', now() at time zone 'utc') at time zone 'utc' - interval '2 days' + interval '500 minutes', 400)));
reset role;
select ok((select sum(minutes) from sessions where user_id = u(3)) = 480, 'a day is capped at 480 minutes');
select ok(not exists (select 1 from sessions where id::text like '%000004'), 'old sessions are ignored');
set role authenticated;

select act(1);
create temp table g as select create_group('  Study crew ') as id;
grant select on g to public;
select ok(name = 'Study crew' and is_owner and members = 1, 'a group can be created') from my_groups();
create temp table code as select invite_code as c from my_groups();
select act(2);
select fails('select * from group_leaderboard((select id from g))', 'not in that group', 'outsiders cannot see a group');
select fails('select join_group(''nope'')', 'No group', 'wrong codes are refused');
select ok(join_group(lower((select c from code))) = (select id from g), 'the invite code works in any case');
select join_group((select c from code));
select ok(members = 2, 'joining twice counts once') from my_groups();
select ok((select count(*) from group_leaderboard((select id from g))) = 2, 'members see the group ranking');
select fails('select remove_member((select id from g), u(1))', 'owner', 'only the owner removes people');
select act(3); select join_group((select c from code));
select act(1); select remove_member((select id from g), u(3));
select act(3); select fails('select join_group((select c from code))', 'No group', 'removed people cannot reuse the code');
select act(1); select block_user(u(2)); select report_user(u(2)); select report_group((select id from g));
select ok(not exists (select 1 from group_leaderboard((select id from g)) where user_id = u(2)), 'blocked people are hidden');

select delete_account();
reset role;
select ok(not exists (select 1 from auth.users where id = u(1)) and not exists (select 1 from sessions where user_id = u(1)), 'deleting an account removes its data');
select ok((select owner_id from groups) = u(2), 'the group passes to the next member');
set role authenticated; select act(2); select leave_group((select id from g)); reset role;
select ok(not exists (select 1 from groups), 'an empty group is removed');
set role anon; select set_config('request.uid', '', false);
select fails('select * from weekly_leaderboard()', 'permission', 'signed-out visitors can do nothing');
