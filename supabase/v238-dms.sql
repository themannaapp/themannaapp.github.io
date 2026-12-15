-- Manna 1.1.33: direct messages between friends.
-- Run this once in Supabase > SQL Editor > New query > Run, after friends.sql. Safe to run again.
--
-- What it adds:
--   * One new table, dms. Each row is one message from one person to one friend.
--   * Four functions the app calls: dm_send, dm_list, dm_threads, dm_delete.
--
-- How it stays private (same rules as friends.sql and v237-workout-tags.sql):
--   * Nobody can read or write the table directly. Row level security is on and all access is revoked;
--     only the functions below touch it, and they always use the signed-in person (auth.uid()).
--   * You can only message people who are your accepted friends. If you unfriend or block someone,
--     you can't message each other and the conversation stops showing.
--   * You can delete your own messages. Up to 30 messages a minute, so it can't be used to flood someone.

create table if not exists public.dms (
  id         bigserial primary key,
  from_id    uuid not null references auth.users(id) on delete cascade,
  to_id      uuid not null references auth.users(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  read_at    timestamptz,
  check (from_id <> to_id)
);
create index if not exists dms_pair on public.dms (least(from_id, to_id), greatest(from_id, to_id), id desc);
create index if not exists dms_to   on public.dms (to_id, read_at, created_at desc);
create index if not exists dms_from on public.dms (from_id, created_at desc);

alter table public.dms enable row level security;
revoke all on public.dms from anon, authenticated;

-- Send a message to a friend by username.
create or replace function public.dm_send(p_to text, p_body text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid; b text := btrim(coalesce(p_body, '')); r public.dms;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  if char_length(b) < 1 then return json_build_object('ok', false, 'error', 'empty'); end if;
  if char_length(b) > 1000 then return json_build_object('ok', false, 'error', 'long'); end if;
  select id into them from handles where username = lower(regexp_replace(coalesce(p_to, ''), '^@', ''));
  if them is null or them = me or not public.are_friends(me, them) then return json_build_object('ok', false, 'error', 'friend'); end if;
  if (select count(*) from dms where from_id = me and created_at > now() - interval '1 minute') >= 30 then
    return json_build_object('ok', false, 'error', 'slow'); end if;
  insert into dms (from_id, to_id, body) values (me, them, b) returning * into r;
  return json_build_object('ok', true, 'id', r.id, 'at', r.created_at);
end $$;

-- The conversation with one friend, newest 60 (or 60 before p_before), oldest first. Marks their messages read.
create or replace function public.dm_list(p_with text, p_before bigint default null)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid; res json;
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  select id into them from handles where username = lower(regexp_replace(coalesce(p_with, ''), '^@', ''));
  if them is null or not public.are_friends(me, them) then return json_build_object('ok', false, 'error', 'friend'); end if;
  select coalesce(json_agg(json_build_object('id', d.id, 'mine', d.from_id = me, 'body', d.body, 'at', d.created_at, 'read', d.read_at is not null) order by d.id), '[]'::json)
    into res
    from (select * from dms
           where least(from_id, to_id) = least(me, them) and greatest(from_id, to_id) = greatest(me, them)
             and (p_before is null or id < p_before)
           order by id desc limit 60) d;
  update dms set read_at = now() where from_id = them and to_id = me and read_at is null;
  return json_build_object('ok', true, 'items', res);
end $$;

-- One line per friend you've messaged: their last message and how many you haven't read.
create or replace function public.dm_threads()
returns json language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  return json_build_object('ok', true, 'items', coalesce((
    select json_agg(json_build_object('username', h.username, 'display', h.display, 'body', l.body, 'mine', l.from_id = me,
                                      'at', l.created_at, 'unread', l.unread) order by l.created_at desc)
    from (select distinct on (other) other, body, from_id, created_at,
                 (select count(*) from dms u where u.from_id = x.other and u.to_id = me and u.read_at is null) as unread
            from (select case when from_id = me then to_id else from_id end as other, body, from_id, created_at, id
                    from dms where from_id = me or to_id = me) x
           order by other, id desc) l
    join handles h on h.id = l.other
    where public.are_friends(me, l.other)), '[]'::json));
end $$;

-- Delete one of your own messages.
create or replace function public.dm_delete(p_id bigint)
returns json language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'signin'); end if;
  delete from dms where id = p_id and from_id = auth.uid();
  return json_build_object('ok', true);
end $$;

revoke execute on function public.dm_send(text, text)       from public, anon;
revoke execute on function public.dm_list(text, bigint)     from public, anon;
revoke execute on function public.dm_threads()              from public, anon;
revoke execute on function public.dm_delete(bigint)         from public, anon;
grant  execute on function public.dm_send(text, text)       to authenticated;
grant  execute on function public.dm_list(text, bigint)     to authenticated;
grant  execute on function public.dm_threads()              to authenticated;
grant  execute on function public.dm_delete(bigint)         to authenticated;
