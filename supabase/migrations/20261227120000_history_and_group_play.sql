-- Restores session history on a new phone, and adds group sessions, cheers and challenges.

create function public.require_member(target uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.require_profile();
begin
  if not exists (select 1 from public.group_members m where m.group_id = target and m.user_id = me) then
    raise exception 'You are not in that group.';
  end if;
  return me;
end $$;

-- History -------------------------------------------------------------------

-- One value rather than rows, so a long history is not cut off by the API's row limit.
create function public.my_sessions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.require_profile();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'locked', s.locked, 'minutes', s.minutes,
      'startedAt', round(extract(epoch from s.started_at) * 1000),
      'endedAt', round(extract(epoch from s.ended_at) * 1000)) order by s.started_at)
    from public.sessions s where s.user_id = me), '[]'::jsonb);
end $$;

-- As before, but time spent on a break earns nothing. Items may now include breakMs.
create or replace function public.submit_sessions(items jsonb) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_profile();
  item jsonb;
  sid uuid;
  s timestamptz;
  e timestamptz;
  is_locked boolean;
  rest double precision;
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
    rest := greatest(0, coalesce((item ->> 'breakMs')::double precision, 0)) / 1000;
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
    mins := least(round((extract(epoch from e - s) - rest) / 60)::integer, 480 - used);
    continue when mins <= 0;
    insert into public.sessions (id, user_id, started_at, ended_at, locked, minutes, xp)
      values (sid, me, s, e, is_locked, mins, round(mins * case when is_locked then 1.5 else 1 end));
  end loop;
  return settled;
end $$;

-- Group sessions ------------------------------------------------------------

create table public.group_sessions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  host_id uuid references public.profiles (id) on delete set null,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  check (ends_at > started_at)
);
create index group_sessions_group on public.group_sessions (group_id, ends_at);

create table public.group_session_people (
  session_id uuid not null references public.group_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (session_id, user_id)
);

create table public.cheers (
  session_id uuid not null,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null,
  primary key (session_id, from_id, to_id),
  foreign key (session_id, to_id) references public.group_session_people (session_id, user_id) on delete cascade,
  check (from_id <> to_id)
);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  creator_id uuid references public.profiles (id) on delete set null,
  minutes integer not null check (minutes between 30 and 6000),
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  check (ends_at > started_at)
);
create index challenges_group on public.challenges (group_id, ends_at);

alter table public.group_sessions enable row level security;
alter table public.group_session_people enable row level security;
alter table public.cheers enable row level security;
alter table public.challenges enable row level security;
revoke all on public.group_sessions, public.group_session_people, public.cheers, public.challenges
  from anon, authenticated;

create function public.start_group_session(target uuid, minutes integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_member(target);
  new_id uuid;
begin
  if minutes is null or minutes not between 5 and 240 then
    raise exception 'Choose 5 minutes to 4 hours.';
  end if;
  -- Two people pressing start together should end up in one session, not two.
  perform 1 from public.groups where id = target for update;
  if exists (select 1 from public.group_sessions g where g.group_id = target and g.ends_at > now()) then
    raise exception 'A group session is already running. Join that one.';
  end if;
  insert into public.group_sessions (group_id, host_id, ends_at)
    values (target, me, now() + make_interval(mins => minutes)) returning id into new_id;
  insert into public.group_session_people (session_id, user_id) values (new_id, me);
  return new_id;
end $$;

-- Returns the milliseconds left, so everyone finishes together.
create function public.join_group_session(target uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_profile();
  gs public.group_sessions;
begin
  select * into gs from public.group_sessions where id = target;
  if gs.id is null then raise exception 'That session is over.'; end if;
  perform public.require_member(gs.group_id);
  if gs.ends_at < now() + interval '1 minute' then raise exception 'That session is over.'; end if;
  insert into public.group_session_people (session_id, user_id) values (target, me)
    on conflict (session_id, user_id) do update set left_at = null;
  return round(extract(epoch from gs.ends_at - now()) * 1000);
end $$;

create function public.leave_group_session(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_profile();
begin
  -- Ending on time is finishing, not leaving.
  update public.group_session_people p set left_at = now()
    from public.group_sessions g
    where g.id = target and p.session_id = target and p.user_id = me
      and p.left_at is null and g.ends_at > now();
end $$;

create function public.cheer(target uuid, person uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_profile();
  g uuid;
begin
  select group_id into g from public.group_sessions where id = target;
  perform public.require_member(g);
  if person = me then raise exception 'Cheer for someone else.'; end if;
  if not exists (select 1 from public.group_session_people p where p.session_id = target and p.user_id = person) then
    raise exception 'They are not in that session.';
  end if;
  insert into public.cheers (session_id, from_id, to_id) values (target, me, person) on conflict do nothing;
end $$;

-- The running session, or one that ended in the last 10 minutes, or null.
create function public.group_session(target uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public.require_member(target);
  gs public.group_sessions;
begin
  select * into gs from public.group_sessions g
    where g.group_id = target and g.ends_at > now() - interval '10 minutes'
    order by g.ends_at desc limit 1;
  if gs.id is null then return null; end if;
  return jsonb_build_object(
    'id', gs.id,
    'leftMs', greatest(0, round(extract(epoch from gs.ends_at - now()) * 1000)),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object(
        'userId', p.user_id, 'username', u.username, 'isMe', p.user_id = me,
        'status', case when p.left_at is not null then 'left' when gs.ends_at <= now() then 'finished' else 'in' end,
        'cheers', (select count(*) from public.cheers c where c.session_id = gs.id and c.to_id = p.user_id),
        'cheered', exists (select 1 from public.cheers c
          where c.session_id = gs.id and c.to_id = p.user_id and c.from_id = me)
      ) order by p.joined_at, u.username)
      from public.group_session_people p
      join public.profiles u on u.id = p.user_id
      join public.group_members m on m.group_id = target and m.user_id = p.user_id
      where p.session_id = gs.id
        and not exists (select 1 from public.blocks b where b.blocker_id = me and b.blocked_id = p.user_id)
    ), '[]'::jsonb));
end $$;

-- Challenges ----------------------------------------------------------------

create function public.create_challenge(target uuid, minutes integer, days integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_member(target);
  new_id uuid;
begin
  if minutes is null or minutes not between 30 and 6000 then raise exception 'Choose 30 minutes to 100 hours.'; end if;
  if days is null or days not between 1 and 30 then raise exception 'Choose 1 to 30 days.'; end if;
  perform 1 from public.groups where id = target for update;
  if (select count(*) from public.challenges c where c.group_id = target and c.ends_at > now()) >= 3 then
    raise exception 'A group can run 3 challenges at a time.';
  end if;
  insert into public.challenges (group_id, creator_id, minutes, ends_at)
    values (target, me, minutes, now() + make_interval(days => days)) returning id into new_id;
  return new_id;
end $$;

create function public.delete_challenge(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_profile();
begin
  delete from public.challenges c using public.groups g
    where c.id = target and g.id = c.group_id and (c.creator_id = me or g.owner_id = me);
  if not found then raise exception 'Only its creator or the group owner can remove a challenge.'; end if;
end $$;

-- Running challenges and those that ended in the last 3 days, with everyone's minutes.
create function public.group_challenges(target uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.require_member(target);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'minutes', c.minutes,
      'leftMs', greatest(0, round(extract(epoch from c.ends_at - now()) * 1000)),
      'canDelete', c.creator_id is not distinct from me or g.owner_id = me,
      'people', (
        select jsonb_agg(jsonb_build_object(
          'userId', t.id, 'username', t.username, 'isMe', t.id = me, 'minutes', t.total
        ) order by t.total desc, t.username)
        from (
          select p.id, p.username, coalesce(sum(s.minutes), 0) as total
          from public.group_members m
          join public.profiles p on p.id = m.user_id
          left join public.sessions s on s.user_id = p.id
            and s.started_at >= c.started_at and s.started_at < c.ends_at
          where m.group_id = target
            and not exists (select 1 from public.blocks b where b.blocker_id = me and b.blocked_id = p.id)
          group by p.id
        ) t)
    ) order by c.ends_at)
    from public.challenges c join public.groups g on g.id = c.group_id
    where c.group_id = target and c.ends_at > now() - interval '3 days'), '[]'::jsonb);
end $$;

-- Only signed-in people may call these, and the helper is internal.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'require_member', 'my_sessions', 'submit_sessions', 'start_group_session', 'join_group_session',
      'leave_group_session', 'cheer', 'group_session', 'create_challenge', 'delete_challenge', 'group_challenges')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    if f::text not like 'require_member%' then
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
end $$;
