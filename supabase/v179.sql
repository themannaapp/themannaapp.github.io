-- Manna Version 179: reporting people in Friends.
-- Run this once in Supabase (SQL Editor > New query > paste > Run). Safe to run again.
-- Reporting someone also blocks them, using the block that friends.sql already provides,
-- so they disappear from your list and can't send you requests.

create table if not exists public.friend_reports (
  id           bigserial primary key,
  reporter     uuid not null references auth.users(id) on delete cascade,
  reported     uuid not null references auth.users(id) on delete cascade,
  reason       text not null check (reason in ('spam', 'harass', 'inapp', 'other')),
  created_at   timestamptz not null default now(),
  handled      boolean not null default false
);
create index if not exists friend_reports_reported on public.friend_reports (reported, created_at desc);

-- Nobody reads or writes this table directly; only the function below can add to it.
-- You can review reports in the Supabase Table Editor.
alter table public.friend_reports enable row level security;
revoke all on public.friend_reports from anon, authenticated;

create or replace function public.friend_report(p_username text, p_reason text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid; n int;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  select id into them from handles where username = lower(trim(coalesce(p_username, '')));
  if them is null or them = me then return json_build_object('ok', false, 'error', 'not_found'); end if;
  if p_reason not in ('spam', 'harass', 'inapp', 'other') then p_reason := 'other'; end if;
  -- At most 20 reports a day from one person, so the table can't be flooded.
  select count(*) into n from friend_reports where reporter = me and created_at > now() - interval '1 day';
  if n < 20 then
    insert into friend_reports (reporter, reported, reason) values (me, them, p_reason);
  end if;
  delete from friendships where (a = me and b = them) or (a = them and b = me);
  insert into friendships (a, b, status, blocked_by) values (me, them, 'blocked', me);
  return json_build_object('ok', true);
end $$;

revoke all on function public.friend_report(text, text) from public, anon;
grant execute on function public.friend_report(text, text) to authenticated;


-- =====================================================================================
-- Accountability groups
-- A small private group (up to 12 people) you join with an invite code. Members see each
-- other's workouts this week and streak, but only if that person shares workouts with friends
-- (Settings in Friends). Meals and weight are never shown in groups. Anyone can leave, the
-- owner can remove people, and people you blocked (or who blocked you) are hidden from you.
-- =====================================================================================

create table if not exists public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 40),
  code        text not null unique,
  owner       uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create table if not exists public.group_members (
  group_id    uuid not null references public.groups(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  joined_at   timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user on public.group_members (user_id);
alter table public.groups        enable row level security;
alter table public.group_members enable row level security;
revoke all on public.groups, public.group_members from anon, authenticated;

-- Is either of these people blocking the other?
create or replace function public.is_blocked(x uuid, y uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from friendships where status = 'blocked' and ((a = x and b = y) or (a = y and b = x)));
$$;
revoke execute on function public.is_blocked(uuid, uuid) from public, anon, authenticated;

-- Do these two people share a group?
create or replace function public.share_group(x uuid, y uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members m1 join group_members m2 on m1.group_id = m2.group_id
                 where m1.user_id = x and m2.user_id = y);
$$;
revoke execute on function public.share_group(uuid, uuid) from public, anon, authenticated;

create or replace function public.group_create(p_name text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g uuid; c text; n int; i int := 0;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  if not exists (select 1 from handles where id = me) then return json_build_object('ok', false, 'error', 'no_username'); end if;
  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) < 1 or char_length(p_name) > 40 then return json_build_object('ok', false, 'error', 'name'); end if;
  select count(*) into n from group_members where user_id = me;
  if n >= 5 then return json_build_object('ok', false, 'error', 'too_many_groups'); end if;
  loop
    -- 6 letters/numbers without look-alikes (no 0, O, 1, I, L)
    c := (select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 6));
    exit when not exists (select 1 from groups where code = c);
    i := i + 1; if i > 20 then return json_build_object('ok', false, 'error', 'retry'); end if;
  end loop;
  insert into groups (name, code, owner) values (p_name, c, me) returning id into g;
  insert into group_members (group_id, user_id) values (g, me);
  return json_build_object('ok', true, 'id', g, 'code', c);
end $$;

create or replace function public.group_join(p_code text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g groups; n int;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  if not exists (select 1 from handles where id = me) then return json_build_object('ok', false, 'error', 'no_username'); end if;
  select * into g from groups where code = upper(btrim(coalesce(p_code, '')));
  if g.id is null then return json_build_object('ok', false, 'error', 'bad_code'); end if;
  if exists (select 1 from group_members where group_id = g.id and user_id = me) then return json_build_object('ok', true, 'id', g.id, 'already', true); end if;
  if public.is_blocked(me, g.owner) then return json_build_object('ok', false, 'error', 'bad_code'); end if;
  select count(*) into n from group_members where user_id = me;
  if n >= 5 then return json_build_object('ok', false, 'error', 'too_many_groups'); end if;
  select count(*) into n from group_members where group_id = g.id;
  if n >= 12 then return json_build_object('ok', false, 'error', 'group_full'); end if;
  insert into group_members (group_id, user_id) values (g.id, me);
  return json_build_object('ok', true, 'id', g.id, 'name', g.name);
end $$;

-- Leave a group. If the owner leaves, the longest-standing member becomes owner; an empty group is deleted.
create or replace function public.group_leave(p_group uuid)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); nxt uuid;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  delete from group_members where group_id = p_group and user_id = me;
  if exists (select 1 from groups where id = p_group and owner = me) then
    select user_id into nxt from group_members where group_id = p_group order by joined_at limit 1;
    if nxt is null then delete from groups where id = p_group;
    else update groups set owner = nxt where id = p_group; end if;
  end if;
  return json_build_object('ok', true);
end $$;

-- The owner removes someone, and can change the invite code so they can't rejoin.
create or replace function public.group_remove(p_group uuid, p_username text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  if not exists (select 1 from groups where id = p_group and owner = me) then return json_build_object('ok', false, 'error', 'not_owner'); end if;
  select id into them from handles where username = lower(btrim(coalesce(p_username, '')));
  if them is null or them = me then return json_build_object('ok', false, 'error', 'not_found'); end if;
  delete from group_members where group_id = p_group and user_id = them;
  return json_build_object('ok', true);
end $$;

create or replace function public.group_newcode(p_group uuid)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c text;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  if not exists (select 1 from groups where id = p_group and owner = me) then return json_build_object('ok', false, 'error', 'not_owner'); end if;
  loop
    c := (select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 6));
    exit when not exists (select 1 from groups where code = c);
  end loop;
  update groups set code = c where id = p_group;
  return json_build_object('ok', true, 'code', c);
end $$;

-- Encourage someone in one of your groups (once per kind per day). Uses the same cheers as Friends.
create or replace function public.group_cheer(p_username text, p_kind text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  if p_kind not in ('pray', 'strong', 'fire') then return json_build_object('ok', false, 'error', 'kind'); end if;
  select id into them from handles where username = lower(btrim(coalesce(p_username, '')));
  if them is null or them = me or not public.share_group(me, them) or public.is_blocked(me, them) then
    return json_build_object('ok', false, 'error', 'not_in_group');
  end if;
  insert into cheers (from_id, to_id, kind) values (me, them, p_kind) on conflict do nothing;
  return json_build_object('ok', true);
end $$;

-- My groups, their members (workouts this week and streak, only if shared), and cheers I got from group members.
create or replace function public.groups_list()
returns json language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  return json_build_object('ok', true,
    'groups', coalesce((
      select json_agg(json_build_object(
        'id', g.id, 'name', g.name, 'code', g.code, 'mine', g.owner = me,
        'members', (select json_agg(json_build_object(
            'username', h.username, 'display', h.display, 'me', h.id = me, 'owner', h.id = g.owner,
            'workouts', case when coalesce((s.allow->>'workouts')::boolean, true)
                             then (select json_agg(json_build_object('n', w->>'n', 'min', w->'min', 'ts', w->'ts'))
                                   from jsonb_array_elements(coalesce(s.summary->'workouts', '[]'::jsonb)) w) end,
            'streak',   case when coalesce((s.allow->>'workouts')::boolean, true) then s.summary->'streak' end,
            'cheered',  coalesce((select json_agg(c.kind) from cheers c where c.from_id = me and c.to_id = h.id
                                  and c.day = (now() at time zone 'America/New_York')::date), '[]'::json)
          ) order by (h.id = me) desc, h.username)
          from group_members m join handles h on h.id = m.user_id left join shares s on s.id = h.id
          where m.group_id = g.id and (h.id = me or not public.is_blocked(me, h.id)))
      ) order by g.created_at)
      from groups g join group_members gm on gm.group_id = g.id and gm.user_id = me), '[]'::json),
    'cheers', coalesce((select json_agg(json_build_object('username', h.username, 'kind', c.kind, 'at', c.created_at) order by c.created_at desc)
      from (select * from cheers where to_id = me and created_at > now() - interval '7 days' order by created_at desc limit 30) c
      join handles h on h.id = c.from_id
      where public.share_group(me, c.from_id) and not public.are_friends(me, c.from_id) and not public.is_blocked(me, c.from_id)), '[]'::json)
  );
end $$;

revoke execute on function public.group_create(text)          from public, anon;
revoke execute on function public.group_join(text)            from public, anon;
revoke execute on function public.group_leave(uuid)           from public, anon;
revoke execute on function public.group_remove(uuid, text)    from public, anon;
revoke execute on function public.group_newcode(uuid)         from public, anon;
revoke execute on function public.group_cheer(text, text)     from public, anon;
revoke execute on function public.groups_list()               from public, anon;
grant  execute on function public.group_create(text)          to authenticated;
grant  execute on function public.group_join(text)            to authenticated;
grant  execute on function public.group_leave(uuid)           to authenticated;
grant  execute on function public.group_remove(uuid, text)    to authenticated;
grant  execute on function public.group_newcode(uuid)         to authenticated;
grant  execute on function public.group_cheer(text, text)     to authenticated;
grant  execute on function public.groups_list()               to authenticated;


-- =====================================================================================
-- Usage counts (private analytics)
-- Only daily totals per page, like "Home was opened 120 times on Nov 28". No user IDs, no
-- cookies, no IP addresses. People can switch it off in Settings. Only the server can write,
-- and you read it in the Table Editor (usage_daily).
-- =====================================================================================
create table if not exists public.usage_daily (
  day    date not null,
  item   text not null check (item ~ '^[a-z0-9_:.-]{1,40}$'),
  n      bigint not null default 0,
  primary key (day, item)
);
alter table public.usage_daily enable row level security;
revoke all on public.usage_daily from anon, authenticated;

create or replace function public.usage_bump(p_items text[])
returns void language plpgsql security definer set search_path = public as $$
declare it text; d date := (now() at time zone 'America/New_York')::date;
begin
  foreach it in array coalesce(p_items, '{}') loop
    if it ~ '^[a-z0-9_:.-]{1,40}$' then
      insert into usage_daily (day, item, n) values (d, it, 1)
      on conflict (day, item) do update set n = usage_daily.n + 1;
    end if;
  end loop;
end $$;
revoke execute on function public.usage_bump(text[]) from public, anon, authenticated;


-- =====================================================================================
-- Google Health automatic checking
-- Holds each person's Google refresh token, encrypted by the server before it gets here.
-- Only the server can use these functions; the app can never read the table.
-- =====================================================================================
create table if not exists public.gh_links (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  rt          text not null,
  updated_at  timestamptz not null default now()
);
alter table public.gh_links enable row level security;
revoke all on public.gh_links from anon, authenticated;

create or replace function public.gh_link_set(p_user uuid, p_rt text)
returns void language sql security definer set search_path = public as $$
  insert into gh_links (user_id, rt, updated_at) values (p_user, p_rt, now())
  on conflict (user_id) do update set rt = excluded.rt, updated_at = now();
$$;
create or replace function public.gh_link_get(p_user uuid)
returns text language sql stable security definer set search_path = public as $$
  select rt from gh_links where user_id = p_user;
$$;
create or replace function public.gh_link_del(p_user uuid)
returns void language sql security definer set search_path = public as $$
  delete from gh_links where user_id = p_user;
$$;
revoke execute on function public.gh_link_set(uuid, text) from public, anon, authenticated;
revoke execute on function public.gh_link_get(uuid)       from public, anon, authenticated;
revoke execute on function public.gh_link_del(uuid)       from public, anon, authenticated;
grant execute on function public.gh_link_set(uuid, text) to service_role;
grant execute on function public.gh_link_get(uuid)       to service_role;
grant execute on function public.gh_link_del(uuid)       to service_role;
grant execute on function public.usage_bump(text[])      to service_role;
