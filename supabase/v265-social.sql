-- Manna 1.1.40 (build 265): credits, kudos and comments, Pro ticks and friend streaks.
-- Run once in the Supabase SQL editor (or apply as a migration). Safe to run again.

-- 1) Credits: 3 a day for free accounts, plus up to 2 more from short videos. Paid stays at 100.
alter table public.ai_usage add column if not exists bonus int not null default 0;

create or replace function public.use_ai(p_user uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_plan  text;
  v_limit int;
  v_n     int;
  v_day   date := (now() at time zone 'America/New_York')::date;
begin
  select plan into v_plan from profiles where id = p_user;
  v_plan := coalesce(v_plan, 'free');
  v_limit := case when v_plan = 'paid' then 100 else 3 + coalesce((select bonus from ai_usage where user_id = p_user and day = v_day), 0) end;
  insert into ai_usage (user_id, day, n) values (p_user, v_day, 1)
  on conflict (user_id, day) do update set n = ai_usage.n + 1 where ai_usage.n < v_limit
  returning n into v_n;
  if v_n is null then
    return json_build_object('allowed', false, 'used', v_limit, 'limit', v_limit, 'plan', v_plan);
  end if;
  return json_build_object('allowed', true, 'used', v_n, 'limit', v_limit, 'plan', v_plan);
end $$;

create or replace function public.ai_today(p_user uuid)
returns json language sql security definer set search_path = public as $$
  select json_build_object(
    'used',  coalesce((select n from ai_usage where user_id = p_user and day = (now() at time zone 'America/New_York')::date), 0),
    'limit', case when coalesce((select plan from profiles where id = p_user), 'free') = 'paid' then 100
                  else 3 + coalesce((select bonus from ai_usage where user_id = p_user and day = (now() at time zone 'America/New_York')::date), 0) end,
    'bonus', coalesce((select bonus from ai_usage where user_id = p_user and day = (now() at time zone 'America/New_York')::date), 0),
    'plan',  coalesce((select plan from profiles where id = p_user), 'free'));
$$;

-- One more credit after a video, at most 2 a day. Only the server calls this.
create or replace function public.ai_bonus(p_user uuid)
returns json language plpgsql security definer set search_path = public as $$
declare v_day date := (now() at time zone 'America/New_York')::date; v_b int;
begin
  insert into ai_usage (user_id, day, n, bonus) values (p_user, v_day, 0, 1)
  on conflict (user_id, day) do update set bonus = ai_usage.bonus + 1 where ai_usage.bonus < 2
  returning bonus into v_b;
  if v_b is null then return json_build_object('ok', false, 'error', 'bonus_max'); end if;
  return json_build_object('ok', true, 'bonus', v_b);
end $$;
revoke all on function public.ai_bonus(uuid) from public, anon, authenticated;
grant execute on function public.ai_bonus(uuid) to service_role;

-- 2) Kudos and comments on workouts in the feed. Only friends (and the owner) can see or add them.
create table if not exists public.kudos (
  owner uuid not null references auth.users(id) on delete cascade,
  ts bigint not null,
  from_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner, ts, from_id)
);
create table if not exists public.comments (
  id bigserial primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  ts bigint not null,
  from_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists comments_owner_ts on public.comments (owner, ts);
create index if not exists comments_from_at on public.comments (from_id, created_at);
alter table public.kudos enable row level security;
alter table public.comments enable row level security;
-- No policies: the tables are only reached through the functions below.

create or replace function public.feed_social(p_keys text[])
returns json language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); k text; u text; t bigint; v_owner uuid; v_out jsonb := '{}'::jsonb;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  foreach k in array coalesce(p_keys[1:40], '{}') loop
    u := split_part(k, ':', 1);
    begin t := split_part(k, ':', 2)::bigint; exception when others then continue; end;
    select id into v_owner from handles where username = u;
    if v_owner is null or not (v_owner = me or public.are_friends(me, v_owner)) then continue; end if;
    v_out := v_out || jsonb_build_object(k, jsonb_build_object(
      'kudos', (select count(*) from kudos where owner = v_owner and ts = t),
      'mine', exists(select 1 from kudos where owner = v_owner and ts = t and from_id = me),
      'comments', coalesce((select jsonb_agg(jsonb_build_object('u', h.username, 'd', h.display, 't', c.body, 'at', c.created_at) order by c.created_at)
                             from (select * from comments where owner = v_owner and ts = t order by created_at desc limit 20) c
                             join handles h on h.id = c.from_id
                             where c.from_id = me or c.from_id = v_owner or public.are_friends(me, c.from_id)), '[]'::jsonb)));
  end loop;
  return json_build_object('ok', true, 'items', v_out);
end $$;

create or replace function public.kudos_toggle(p_owner text, p_ts bigint)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v_owner uuid;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  select id into v_owner from handles where username = lower(p_owner);
  if v_owner is null or v_owner = me or not public.are_friends(me, v_owner) then return json_build_object('ok', false, 'error', 'not_friends'); end if;
  if exists(select 1 from kudos where owner = v_owner and ts = p_ts and from_id = me) then
    delete from kudos where owner = v_owner and ts = p_ts and from_id = me;
    return json_build_object('ok', true, 'on', false);
  end if;
  insert into kudos (owner, ts, from_id) values (v_owner, p_ts, me);
  return json_build_object('ok', true, 'on', true);
end $$;

create or replace function public.comment_add(p_owner text, p_ts bigint, p_body text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v_owner uuid; b text := btrim(coalesce(p_body, ''));
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  if char_length(b) < 1 or char_length(b) > 200 then return json_build_object('ok', false, 'error', 'invalid'); end if;
  select id into v_owner from handles where username = lower(p_owner);
  if v_owner is null or not (v_owner = me or public.are_friends(me, v_owner)) then return json_build_object('ok', false, 'error', 'not_friends'); end if;
  if (select count(*) from comments where from_id = me and created_at > now() - interval '1 hour') >= 30 then
    return json_build_object('ok', false, 'error', 'too_many');
  end if;
  insert into comments (owner, ts, from_id, body) values (v_owner, p_ts, me, b);
  return json_build_object('ok', true);
end $$;
grant execute on function public.feed_social(text[]) to authenticated;
grant execute on function public.kudos_toggle(text, bigint) to authenticated;
grant execute on function public.comment_add(text, bigint, text) to authenticated;

-- 3) Friends list: adds the Pro tick, the daily streak and the active days for friend streaks.
create or replace function public.friends_list()
returns json language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  return json_build_object(
    'ok', true,
    'friends', coalesce((
      select json_agg(json_build_object(
        'username', h.username, 'display', h.display,
        'since', f.created_at,
        'updated', s.updated_at,
        'name',     s.summary->'name',
        'workouts', case when coalesce((s.allow->>'workouts')::boolean, true) then s.summary->'workouts' end,
        'streak',   case when coalesce((s.allow->>'workouts')::boolean, true) then s.summary->'streak' end,
        'ls',       case when coalesce((s.allow->>'workouts')::boolean, true) then s.summary->'ls' end,
        'days',     case when coalesce((s.allow->>'workouts')::boolean, true) then s.summary->'days' end,
        'pro',      (coalesce((select p.plan from profiles p where p.id = h.id), 'free') = 'paid')
                    or coalesce((select (u.raw_app_meta_data->>'pro_until')::timestamptz > now() from auth.users u where u.id = h.id), false)
                    or coalesce((s.summary->>'pro')::boolean, false),
        'meals',    case when coalesce((s.allow->>'meals')::boolean, false)   then s.summary->'meals' end,
        'weight',   case when coalesce((s.allow->>'weight')::boolean, false)  then s.summary->'weight' end,
        'cheered',  coalesce((select json_agg(c.kind) from cheers c where c.from_id = me and c.to_id = h.id
                               and c.day = (now() at time zone 'America/New_York')::date), '[]'::json)
      ) order by h.username)
      from friendships f
      join handles h on h.id = case when f.a = me then f.b else f.a end
      left join shares s on s.id = h.id
      where f.status = 'accepted' and (f.a = me or f.b = me)), '[]'::json),
    'incoming', coalesce((select json_agg(json_build_object('username', h.username, 'display', h.display, 'at', f.created_at))
      from friendships f join handles h on h.id = f.a where f.b = me and f.status = 'pending'), '[]'::json),
    'outgoing', coalesce((select json_agg(json_build_object('username', h.username, 'at', f.created_at))
      from friendships f join handles h on h.id = f.b where f.a = me and f.status = 'pending'), '[]'::json),
    'blocked', coalesce((select json_agg(json_build_object('username', h.username))
      from friendships f join handles h on h.id = f.b where f.a = me and f.status = 'blocked' and f.blocked_by = me), '[]'::json),
    'cheers', coalesce((select json_agg(json_build_object('username', h.username, 'kind', c.kind, 'at', c.created_at) order by c.created_at desc)
      from (select * from cheers where to_id = me and created_at > now() - interval '7 days' order by created_at desc limit 30) c
      join handles h on h.id = c.from_id
      where public.are_friends(me, c.from_id)), '[]'::json),
    'allow', (select allow from shares where id = me)
  );
end $$;
