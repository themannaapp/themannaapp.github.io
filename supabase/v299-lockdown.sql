-- Manna 1.1.72: a second lock on the database. Run once in Supabase > SQL Editor. Safe to run again.
-- Row-level security already blocks these tables. This also takes away the default permissions
-- the public keys were given, so one missed setting can never open them. The app doesn't use them directly.

revoke all on table public.food_usage, public.push_runs, public.push_subs, public.stripe_events,
  public.kudos, public.comments, public.subscriptions from anon, authenticated;
grant select on table public.subscriptions to authenticated;   -- each person can still read only their own row

-- New tables start closed: whoever adds one has to open it on purpose.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- One account's backup can't fill the database (the largest today is about 0.3 MB).
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_data_size') then
    alter table public.profiles add constraint profiles_data_size check (octet_length(data::text) <= 8000000);
  end if;
end $$;

-- Run on the live database on Dec 26, 2026. To undo it, run this:
-- alter table public.profiles drop constraint if exists profiles_data_size;
-- alter default privileges in schema public grant all on tables to anon, authenticated;
-- alter default privileges in schema public grant all on sequences to anon, authenticated;
-- grant all on table public.food_usage, public.push_runs, public.push_subs, public.stripe_events,
--   public.kudos, public.comments, public.subscriptions to anon, authenticated;
