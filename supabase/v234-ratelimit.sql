-- Lasting rate limits (Version 234). Run once in Supabase > SQL Editor.
-- The server functions count requests here, so limits are shared by every server instance and
-- survive restarts. Keys are a hashed network address or user id, never the address itself.
-- Until this has been run, each server instance counts in memory, as before.

create table if not exists public.rate_hits (
  key   text        not null,
  win   timestamptz not null,   -- start of the counting window
  n     integer     not null default 0,
  primary key (key, win)
);
alter table public.rate_hits enable row level security;   -- no policies: server only
revoke all on public.rate_hits from anon, authenticated;

-- Counts one request and says whether it is still within the limit.
create or replace function public.rate_hit(p_key text, p_window integer, p_max integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / greatest(p_window, 1)) * greatest(p_window, 1));
  c integer;
begin
  insert into public.rate_hits (key, win, n) values (left(p_key, 80), w, 1)
  on conflict (key, win) do update set n = public.rate_hits.n + 1
  returning n into c;
  -- now and then, clear windows that ended more than two days ago
  if random() < 0.01 then
    delete from public.rate_hits where win < now() - interval '2 days';
  end if;
  return c <= p_max;
end;
$$;

revoke execute on function public.rate_hit(text, integer, integer) from public, anon, authenticated;
grant  execute on function public.rate_hit(text, integer, integer) to service_role;
