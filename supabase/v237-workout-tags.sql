-- Manna 1.1.12: "Worked out with" (tag friends in a workout, like Strava).
-- Run this once in Supabase > SQL Editor > New query > Run, after friends.sql. Safe to run again.
--
-- What it adds:
--   * One new table, workout_tags. Each row says "this person tagged that friend in this workout".
--   * Four functions the app calls: tag_workout, tag_inbox, tag_answer, tag_sent.
--
-- How it stays private (same rules as friends.sql and share.sql):
--   * Nobody can read or write the table directly. Row level security is on and all access is revoked;
--     only the functions below touch it, and they always use the signed-in person (auth.uid()).
--   * You can only tag people who are already your accepted friends. Blocked people and strangers
--     are skipped without saying why.
--   * A tagged friend only sees a prompt. Nothing goes into their history unless they tap
--     "Add to my day". They can also dismiss it.
--   * Tags you sent but nobody answered disappear after 14 days. If you unfriend or block someone,
--     their tags stop showing for you right away.
--   * People who aren't on Manna are just names saved inside the workout. They never get an account,
--     a message or a row of their own.

create table if not exists public.workout_tags (
  id          bigserial primary key,
  from_id     uuid not null references auth.users(id) on delete cascade,
  to_id       uuid not null references auth.users(id) on delete cascade,
  ref         text not null check (char_length(ref) between 1 and 40),   -- the sender's own id for the workout
  payload     jsonb not null check (octet_length(payload::text) <= 4000), -- name, type, start time, minutes, who else was there
  status      text not null default 'pending' check (status in ('pending', 'added', 'dismissed')),
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  unique (from_id, to_id, ref),
  check (from_id <> to_id)
);
create index if not exists workout_tags_to   on public.workout_tags (to_id, status, created_at desc);
create index if not exists workout_tags_from on public.workout_tags (from_id, created_at desc);

alter table public.workout_tags enable row level security;
revoke all on public.workout_tags from anon, authenticated;

-- Tag friends in one of my workouts, or change who is tagged.
-- p_ref is the app's id for the workout. p_usernames is the full list of friends tagged now:
-- friends taken off the list lose their prompt if they haven't answered yet, and an empty list
-- withdraws every unanswered prompt for that workout. Friends who already added it keep it.
-- Returns {ok:true, tagged:n} or {ok:false, error}.
create or replace function public.tag_workout(p_ref text, p_usernames text[], p_payload jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); u text; them uuid; keep uuid[] := '{}'; n int := 0;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  p_ref := btrim(coalesce(p_ref, ''));
  if char_length(p_ref) < 1 or char_length(p_ref) > 40 then return json_build_object('ok', false, 'error', 'ref'); end if;
  if p_usernames is null then p_usernames := '{}'; end if;
  if coalesce(array_length(p_usernames, 1), 0) > 20 then return json_build_object('ok', false, 'error', 'too_many'); end if;
  if coalesce(array_length(p_usernames, 1), 0) > 0
     and (p_payload is null or jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text) > 4000) then
    return json_build_object('ok', false, 'error', 'payload');
  end if;
  -- a gentle limit so nobody can flood their friends with prompts
  if (select count(*) from workout_tags where from_id = me and created_at > now() - interval '1 day') > 100 then
    return json_build_object('ok', false, 'error', 'too_many');
  end if;
  foreach u in array p_usernames loop
    select id into them from handles where username = lower(trim(coalesce(u, '')));
    if them is null or them = me or not public.are_friends(me, them) then continue; end if;
    keep := keep || them;
    insert into workout_tags (from_id, to_id, ref, payload) values (me, them, p_ref, p_payload)
    on conflict (from_id, to_id, ref) do update
      set payload = excluded.payload
      where workout_tags.status = 'pending';
    n := n + 1;
  end loop;
  delete from workout_tags
   where from_id = me and ref = p_ref and status = 'pending' and not (to_id = any (keep));
  return json_build_object('ok', true, 'tagged', n);
end $$;

-- Prompts waiting for me: friends who tagged me in the last 14 days and I haven't answered.
create or replace function public.tag_inbox()
returns json language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  return json_build_object('ok', true, 'items', coalesce((
    select json_agg(json_build_object('id', t.id, 'payload', t.payload, 'at', t.created_at,
                                      'from', h.username, 'display', h.display) order by t.created_at desc)
    from (select * from workout_tags
           where to_id = me and status = 'pending' and created_at > now() - interval '14 days'
           order by created_at desc limit 30) t
    join handles h on h.id = t.from_id
    where public.are_friends(me, t.from_id)), '[]'::json));
end $$;

-- Answer a prompt. p_action: add | dismiss. Only the tagged person can answer.
create or replace function public.tag_answer(p_id bigint, p_action text)
returns json language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  if p_action not in ('add', 'dismiss') then return json_build_object('ok', false, 'error', 'action'); end if;
  update workout_tags
     set status = case when p_action = 'add' then 'added' else 'dismissed' end, answered_at = now()
   where id = p_id and to_id = auth.uid() and status = 'pending';
  return json_build_object('ok', true);
end $$;

-- For my own workouts: which friends added them. p_refs is a list of the app's workout ids.
-- Returns {ok:true, items:[{ref, username, status}]} for friends I'm still friends with.
create or replace function public.tag_sent(p_refs text[])
returns json language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  if coalesce(array_length(p_refs, 1), 0) > 100 then return json_build_object('ok', false, 'error', 'too_many'); end if;
  return json_build_object('ok', true, 'items', coalesce((
    select json_agg(json_build_object('ref', t.ref, 'username', h.username, 'status', t.status))
    from workout_tags t join handles h on h.id = t.to_id
    where t.from_id = me and t.ref = any (coalesce(p_refs, '{}')) and public.are_friends(me, t.to_id)), '[]'::json));
end $$;

revoke execute on function public.tag_workout(text, text[], jsonb) from public, anon;
revoke execute on function public.tag_inbox()                      from public, anon;
revoke execute on function public.tag_answer(bigint, text)         from public, anon;
revoke execute on function public.tag_sent(text[])                 from public, anon;
grant  execute on function public.tag_workout(text, text[], jsonb) to authenticated;
grant  execute on function public.tag_inbox()                      to authenticated;
grant  execute on function public.tag_answer(bigint, text)         to authenticated;
grant  execute on function public.tag_sent(text[])                 to authenticated;
