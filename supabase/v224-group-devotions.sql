-- Manna: group devotions and accountability.
-- Run this once in Supabase (SQL Editor > New query > paste > Run), after v179.sql. Safe to run again.
--
-- Adds to each group:
--   * A shared reading plan the leader picks. Everyone reads the same chapter each day and can see
--     who has read it.
--   * Short reflections on the day's chapter, and prayer requests others can tap "Praying" on.
--   * A weekly workout goal each member sets for themselves, and gentle nudges (once a day) to
--     someone who is behind.
-- Nobody reads these tables directly; only the functions below can. People who blocked each other
-- never see each other's posts.

alter table public.groups add column if not exists plan       text;
alter table public.groups add column if not exists plan_start date;

create table if not exists public.group_reads (
  group_id  uuid not null references public.groups(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  ref       text not null check (char_length(ref) between 1 and 40),
  day       date not null default ((now() at time zone 'America/New_York')::date),
  primary key (group_id, user_id, ref)
);

create table if not exists public.group_posts (
  id          bigserial primary key,
  group_id    uuid not null references public.groups(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('reflect', 'prayer')),
  ref         text check (ref is null or char_length(ref) <= 40),
  body        text not null check (char_length(body) between 1 and 400),
  answered    boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists group_posts_group on public.group_posts (group_id, created_at desc);
create index if not exists group_posts_user  on public.group_posts (user_id, created_at desc);

create table if not exists public.group_prays (
  post_id   bigint not null references public.group_posts(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  primary key (post_id, user_id)
);

create table if not exists public.group_goals (
  group_id    uuid not null references public.groups(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  workouts    int not null check (workouts between 0 and 14),
  note        text check (note is null or char_length(note) <= 80),
  updated_at  timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.group_nudges (
  group_id  uuid not null references public.groups(id) on delete cascade,
  from_id   uuid not null references auth.users(id) on delete cascade,
  to_id     uuid not null references auth.users(id) on delete cascade,
  day       date not null default ((now() at time zone 'America/New_York')::date),
  created_at timestamptz not null default now(),
  primary key (group_id, from_id, to_id, day)
);
create index if not exists group_nudges_to on public.group_nudges (to_id, day);

alter table public.group_reads  enable row level security;
alter table public.group_posts  enable row level security;
alter table public.group_prays  enable row level security;
alter table public.group_goals  enable row level security;
alter table public.group_nudges enable row level security;
revoke all on public.group_reads, public.group_posts, public.group_prays, public.group_goals, public.group_nudges from anon, authenticated;

-- Is this person in this group?
create or replace function public.in_group(p_group uuid, x uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = p_group and user_id = x);
$$;
revoke execute on function public.in_group(uuid, uuid) from public, anon, authenticated;

-- The leader picks the group's reading plan (an id the app knows, like 'john'), or clears it with null.
-- Picking a plan starts it today.
create or replace function public.group_set_plan(p_group uuid, p_plan text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  if not exists (select 1 from groups where id = p_group and owner = me) then return json_build_object('ok', false, 'error', 'not_owner'); end if;
  if p_plan is not null and p_plan !~ '^[a-z]{2,16}$' then return json_build_object('ok', false, 'error', 'plan'); end if;
  update groups set plan = p_plan,
                    plan_start = case when p_plan is null then null else (now() at time zone 'America/New_York')::date end
   where id = p_group;
  return json_build_object('ok', true);
end $$;

-- Mark (or unmark) a chapter of the group's plan as read.
create or replace function public.group_read(p_group uuid, p_ref text, p_read boolean default true)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  if not public.in_group(p_group, me) then return json_build_object('ok', false, 'error', 'not_in_group'); end if;
  p_ref := btrim(coalesce(p_ref, ''));
  if char_length(p_ref) < 1 or char_length(p_ref) > 40 then return json_build_object('ok', false, 'error', 'ref'); end if;
  if coalesce(p_read, true) then
    insert into group_reads (group_id, user_id, ref) values (p_group, me, p_ref) on conflict do nothing;
  else
    delete from group_reads where group_id = p_group and user_id = me and ref = p_ref;
  end if;
  return json_build_object('ok', true);
end $$;

-- Share a reflection on a chapter, or a prayer request. At most 30 posts a day from one person.
create or replace function public.group_post(p_group uuid, p_kind text, p_body text, p_ref text default null)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n int; pid bigint;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  if not public.in_group(p_group, me) then return json_build_object('ok', false, 'error', 'not_in_group'); end if;
  if p_kind not in ('reflect', 'prayer') then return json_build_object('ok', false, 'error', 'kind'); end if;
  p_body := btrim(coalesce(p_body, ''));
  if char_length(p_body) < 1 or char_length(p_body) > 400 then return json_build_object('ok', false, 'error', 'body'); end if;
  select count(*) into n from group_posts where user_id = me and created_at > now() - interval '1 day';
  if n >= 30 then return json_build_object('ok', false, 'error', 'slow_down'); end if;
  insert into group_posts (group_id, user_id, kind, ref, body)
  values (p_group, me, p_kind, nullif(left(btrim(coalesce(p_ref, '')), 40), ''), p_body)
  returning id into pid;
  return json_build_object('ok', true, 'id', pid);
end $$;

-- Delete a post: the person who wrote it, or the group leader.
create or replace function public.group_post_del(p_post bigint)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); p group_posts;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  select * into p from group_posts where id = p_post;
  if p.id is null then return json_build_object('ok', true); end if;
  if p.user_id <> me and not exists (select 1 from groups where id = p.group_id and owner = me) then
    return json_build_object('ok', false, 'error', 'not_owner');
  end if;
  delete from group_posts where id = p_post;
  return json_build_object('ok', true);
end $$;

-- Tap "Praying" on a prayer request (tap again to take it back).
create or replace function public.group_pray(p_post bigint)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); p group_posts;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  select * into p from group_posts where id = p_post and kind = 'prayer';
  if p.id is null or not public.in_group(p.group_id, me) or public.is_blocked(me, p.user_id) then
    return json_build_object('ok', false, 'error', 'not_in_group');
  end if;
  if exists (select 1 from group_prays where post_id = p_post and user_id = me) then
    delete from group_prays where post_id = p_post and user_id = me;
    return json_build_object('ok', true, 'on', false);
  end if;
  insert into group_prays (post_id, user_id) values (p_post, me);
  return json_build_object('ok', true, 'on', true);
end $$;

-- The person who asked marks a prayer request as answered (or not).
create or replace function public.group_answered(p_post bigint, p_on boolean default true)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  update group_posts set answered = coalesce(p_on, true) where id = p_post and user_id = me and kind = 'prayer';
  return json_build_object('ok', true);
end $$;

-- Set my weekly workout goal in a group (0 clears it), with an optional short commitment.
create or replace function public.group_goal_set(p_group uuid, p_workouts int, p_note text default null)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  if not public.in_group(p_group, me) then return json_build_object('ok', false, 'error', 'not_in_group'); end if;
  if p_workouts is null or p_workouts < 0 or p_workouts > 14 then return json_build_object('ok', false, 'error', 'goal'); end if;
  if p_workouts = 0 then
    delete from group_goals where group_id = p_group and user_id = me;
  else
    insert into group_goals (group_id, user_id, workouts, note)
    values (p_group, me, p_workouts, nullif(left(btrim(coalesce(p_note, '')), 80), ''))
    on conflict (group_id, user_id) do update set workouts = excluded.workouts, note = excluded.note, updated_at = now();
  end if;
  return json_build_object('ok', true);
end $$;

-- Give someone in my group a gentle nudge. Once a day per person per group.
create or replace function public.group_nudge(p_group uuid, p_username text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  select id into them from handles where username = lower(btrim(coalesce(p_username, '')));
  if them is null or them = me or not public.in_group(p_group, me) or not public.in_group(p_group, them) or public.is_blocked(me, them) then
    return json_build_object('ok', false, 'error', 'not_in_group');
  end if;
  insert into group_nudges (group_id, from_id, to_id) values (p_group, me, them) on conflict do nothing;
  return json_build_object('ok', true);
end $$;

-- Everything new for all my groups at once: plan, who read which chapter (last 7 days), posts
-- (last 21 days, newest 40 per group), weekly goals, nudges I sent and got today.
create or replace function public.groups_extra()
returns json language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); d date := (now() at time zone 'America/New_York')::date;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  return json_build_object('ok', true, 'today', d,
    'groups', coalesce((
      select json_agg(json_build_object(
        'id', g.id, 'plan', g.plan, 'plan_start', g.plan_start,
        'reads', coalesce((select json_agg(json_build_object('username', h.username, 'ref', r.ref, 'day', r.day))
            from group_reads r join handles h on h.id = r.user_id
            where r.group_id = g.id and r.day > d - 7 and (r.user_id = me or not public.is_blocked(me, r.user_id))), '[]'::json),
        'posts', coalesce((select json_agg(x order by x.at desc) from (
            select p.id, p.kind, p.ref, p.body, p.answered, p.created_at as at, h.username, h.display, p.user_id = me as mine,
                   (select count(*) from group_prays q where q.post_id = p.id) as prays,
                   exists (select 1 from group_prays q where q.post_id = p.id and q.user_id = me) as prayed
            from group_posts p join handles h on h.id = p.user_id
            where p.group_id = g.id and p.created_at > now() - interval '21 days'
              and (p.user_id = me or not public.is_blocked(me, p.user_id))
            order by p.created_at desc limit 40) x), '[]'::json),
        'goals', coalesce((select json_agg(json_build_object('username', h.username, 'workouts', gg.workouts, 'note', gg.note))
            from group_goals gg join handles h on h.id = gg.user_id
            where gg.group_id = g.id and (gg.user_id = me or not public.is_blocked(me, gg.user_id))), '[]'::json),
        'nudged', coalesce((select json_agg(h.username) from group_nudges n join handles h on h.id = n.to_id
            where n.group_id = g.id and n.from_id = me and n.day = d), '[]'::json),
        'nudges', coalesce((select json_agg(h.username) from group_nudges n join handles h on h.id = n.from_id
            where n.group_id = g.id and n.to_id = me and n.day = d and not public.is_blocked(me, n.from_id)), '[]'::json)
      ))
      from groups g join group_members gm on gm.group_id = g.id and gm.user_id = me), '[]'::json)
  );
end $$;

revoke execute on function public.group_set_plan(uuid, text)                 from public, anon;
revoke execute on function public.group_read(uuid, text, boolean)            from public, anon;
revoke execute on function public.group_post(uuid, text, text, text)         from public, anon;
revoke execute on function public.group_post_del(bigint)                     from public, anon;
revoke execute on function public.group_pray(bigint)                         from public, anon;
revoke execute on function public.group_answered(bigint, boolean)            from public, anon;
revoke execute on function public.group_goal_set(uuid, int, text)            from public, anon;
revoke execute on function public.group_nudge(uuid, text)                    from public, anon;
revoke execute on function public.groups_extra()                             from public, anon;
grant  execute on function public.group_set_plan(uuid, text)                 to authenticated;
grant  execute on function public.group_read(uuid, text, boolean)            to authenticated;
grant  execute on function public.group_post(uuid, text, text, text)         to authenticated;
grant  execute on function public.group_post_del(bigint)                     to authenticated;
grant  execute on function public.group_pray(bigint)                         to authenticated;
grant  execute on function public.group_answered(bigint, boolean)            to authenticated;
grant  execute on function public.group_goal_set(uuid, int, text)            to authenticated;
grant  execute on function public.group_nudge(uuid, text)                    to authenticated;
grant  execute on function public.groups_extra()                             to authenticated;

-- Tell the API about the new functions right away.
notify pgrst, 'reload schema';
