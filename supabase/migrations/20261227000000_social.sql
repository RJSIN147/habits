-- Accounts, groups and the weekly leaderboard.
-- Clients never write to tables directly. Every change goes through a function that checks it.
-- App names and screen time are never stored here.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  on_leaderboard boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.sessions (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  locked boolean not null,
  minutes integer not null check (minutes between 0 and 480),
  xp integer not null check (xp >= 0),
  created_at timestamptz not null default now(),
  check (ended_at > started_at)
);
create index sessions_user_started on public.sessions (user_id, started_at);
create index sessions_started on public.sessions (started_at);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 30),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user on public.group_members (user_id);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid references public.profiles (id) on delete set null,
  user_id uuid references public.profiles (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(user_id, group_id) = 1)
);

alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;

revoke all on public.profiles, public.sessions, public.groups,
  public.group_members, public.blocks, public.reports from anon, authenticated;
grant select on public.profiles to authenticated;
create policy "Read your own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

-- Helpers -------------------------------------------------------------------

create function public.require_profile() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.profiles where id = me) then
    raise exception 'Choose a username first.';
  end if;
  return me;
end $$;

-- Weeks run Monday to Sunday in UTC, so everyone shares the same reset.
create function public.week_start() returns timestamptz
language sql stable set search_path = '' as $$
  select date_trunc('week', now() at time zone 'utc') at time zone 'utc'
$$;

-- Account -------------------------------------------------------------------

create function public.set_username(new_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  clean text := lower(trim(new_name));
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if clean is null or clean !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'Use 3 to 20 letters, numbers or underscores.';
  end if;
  if clean in ('admin', 'administrator', 'habits', 'moderator', 'support') then
    raise exception 'That username is taken.';
  end if;
  insert into public.profiles (id, username) values (me, clean)
    on conflict (id) do update set username = excluded.username;
  return clean;
exception when unique_violation then
  raise exception 'That username is taken.';
end $$;

create function public.set_leaderboard_visibility(visible boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_profile();
begin
  update public.profiles set on_leaderboard = visible where id = me;
end $$;

create function public.leave_group(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_profile();
  heir uuid;
begin
  perform 1 from public.groups where id = target for update;
  delete from public.group_members where group_id = target and user_id = me;
  if not found then return; end if;
  if exists (select 1 from public.groups where id = target and owner_id = me) then
    select user_id into heir from public.group_members
      where group_id = target order by joined_at, user_id limit 1;
    if heir is null then
      delete from public.groups where id = target;
    else
      update public.groups set owner_id = heir where id = target;
    end if;
  end if;
end $$;

create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  g uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  -- Hand groups over first, so deleting an owner does not delete everyone's group.
  for g in select group_id from public.group_members where user_id = me loop
    perform public.leave_group(g);
  end loop;
  delete from auth.users where id = me;
end $$;

-- Sessions and XP -----------------------------------------------------------

-- Takes [{id, startedAt, endedAt, locked}] with times in milliseconds.
-- Returns the ids that are settled, so the phone can stop sending them.
create function public.submit_sessions(items jsonb) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_profile();
  item jsonb;
  sid uuid;
  s timestamptz;
  e timestamptz;
  is_locked boolean;
  used integer;
  mins integer;
  settled uuid[] := '{}';
begin
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) > 100 then
    raise exception 'Send up to 100 sessions at a time.';
  end if;
  -- One submission per person at a time, so two phones cannot slip past the checks together.
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));

  for item in select value from jsonb_array_elements(items) loop
    sid := (item ->> 'id')::uuid;
    s := to_timestamp((item ->> 'startedAt')::double precision / 1000);
    e := to_timestamp((item ->> 'endedAt')::double precision / 1000);
    is_locked := coalesce((item ->> 'locked')::boolean, false);
    -- Not finished yet by our clock. The phone may try again later.
    continue when sid is null or s is null or e is null or e > now() + interval '2 minutes';
    settled := settled || sid;

    continue when e - s < interval '1 minute' or e - s > interval '24 hours'
      or s < now() - interval '8 days'
      or exists (select 1 from public.sessions where id = sid)
      or exists (select 1 from public.sessions x
                 where x.user_id = me and x.started_at < e and x.ended_at > s);

    select coalesce(sum(minutes), 0) into used from public.sessions
      where user_id = me
        and (started_at at time zone 'utc')::date = (s at time zone 'utc')::date;
    mins := least(round(extract(epoch from e - s) / 60)::integer, 480 - used);
    continue when mins <= 0;
    insert into public.sessions (id, user_id, started_at, ended_at, locked, minutes, xp)
      values (sid, me, s, e, is_locked, mins, round(mins * case when is_locked then 1.5 else 1 end));
  end loop;
  return settled;
end $$;

create function public.weekly_leaderboard()
returns table (place bigint, user_id uuid, username text, xp bigint, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.require_profile();
begin
  return query
  with totals as (
    select p.id, p.username as uname, sum(s.xp)::bigint as total
    from public.sessions s join public.profiles p on p.id = s.user_id
    where s.started_at >= public.week_start()
      and (p.on_leaderboard or p.id = me)
      and not exists (select 1 from public.blocks b where b.blocker_id = me and b.blocked_id = p.id)
    group by p.id
  ), ranked as (
    select rank() over (order by t.total desc) as r, t.* from totals t
  )
  select ranked.r, ranked.id, ranked.uname, ranked.total, ranked.id = me
  from ranked where ranked.r <= 50 or ranked.id = me
  order by ranked.r, ranked.uname limit 101;
end $$;

-- Groups --------------------------------------------------------------------

create function public.create_group(group_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_profile();
  clean text := trim(group_name);
  new_id uuid;
begin
  if clean is null or char_length(clean) not between 1 and 30 then
    raise exception 'Use a name of 1 to 30 characters.';
  end if;
  if (select count(*) from public.group_members where user_id = me) >= 20 then
    raise exception 'You can be in up to 20 groups.';
  end if;
  insert into public.groups (name, owner_id, invite_code)
    values (clean, me, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)))
    returning id into new_id;
  insert into public.group_members (group_id, user_id) values (new_id, me);
  return new_id;
end $$;

create function public.join_group(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_profile();
  target uuid;
begin
  select id into target from public.groups where invite_code = upper(trim(code)) for update;
  if target is null then raise exception 'No group has that code.'; end if;
  if exists (select 1 from public.group_members where group_id = target and user_id = me) then
    return target;
  end if;
  if (select count(*) from public.group_members where group_id = target) >= 50 then
    raise exception 'That group is full.';
  end if;
  if (select count(*) from public.group_members where user_id = me) >= 20 then
    raise exception 'You can be in up to 20 groups.';
  end if;
  insert into public.group_members (group_id, user_id) values (target, me);
  return target;
end $$;

create function public.my_groups()
returns table (id uuid, name text, invite_code text, is_owner boolean, members bigint)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.require_profile();
begin
  return query
  select g.id, g.name, g.invite_code, g.owner_id = me,
    (select count(*) from public.group_members c where c.group_id = g.id)
  from public.groups g join public.group_members m on m.group_id = g.id
  where m.user_id = me order by m.joined_at;
end $$;

create function public.group_leaderboard(target uuid)
returns table (place bigint, user_id uuid, username text, xp bigint, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.require_profile();
begin
  if not exists (select 1 from public.group_members m where m.group_id = target and m.user_id = me) then
    raise exception 'You are not in that group.';
  end if;
  return query
  with totals as (
    select p.id, p.username as uname, coalesce(sum(s.xp), 0)::bigint as total
    from public.group_members m
    join public.profiles p on p.id = m.user_id
    left join public.sessions s on s.user_id = p.id and s.started_at >= public.week_start()
    where m.group_id = target
      and not exists (select 1 from public.blocks b where b.blocker_id = me and b.blocked_id = p.id)
    group by p.id
  )
  select rank() over (order by t.total desc), t.id, t.uname, t.total, t.id = me
  from totals t order by t.total desc, t.uname;
end $$;

create function public.remove_member(target uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_profile();
begin
  if member = me then raise exception 'Leave the group instead.'; end if;
  if not exists (select 1 from public.groups where id = target and owner_id = me) then
    raise exception 'Only the group owner can remove people.';
  end if;
  delete from public.group_members where group_id = target and user_id = member;
  -- A new code keeps the removed person from rejoining with the old one.
  update public.groups
    set invite_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)) where id = target;
end $$;

-- Safety --------------------------------------------------------------------

create function public.block_user(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_profile();
begin
  insert into public.blocks (blocker_id, blocked_id) values (me, target) on conflict do nothing;
end $$;

create function public.report_user(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_profile();
begin
  if (select count(*) from public.reports r
      where r.reporter_id = me and r.created_at > now() - interval '1 day') >= 20 then
    raise exception 'You have sent a lot of reports today. Try again tomorrow.';
  end if;
  insert into public.reports (reporter_id, user_id) values (me, target);
end $$;

create function public.report_group(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_profile();
begin
  if not exists (select 1 from public.group_members m where m.group_id = target and m.user_id = me) then
    raise exception 'You are not in that group.';
  end if;
  insert into public.reports (reporter_id, group_id) values (me, target);
end $$;

-- Only signed-in people may call these, and the helpers are internal.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'require_profile', 'week_start', 'set_username', 'set_leaderboard_visibility', 'leave_group',
      'delete_account', 'submit_sessions', 'weekly_leaderboard', 'create_group', 'join_group',
      'my_groups', 'group_leaderboard', 'remove_member', 'block_user', 'report_user', 'report_group')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if f::text not like 'require_profile%' and f::text not like 'week_start%' then
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
end $$;
