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
