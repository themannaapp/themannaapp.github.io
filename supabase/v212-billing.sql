-- Manna Pro billing (Version 212). Run once in Supabase > SQL Editor.
-- Stripe is the source of truth; this table is the server's copy, written only by the webhook (service key).
-- People can read their own row (so the app could show it), never write it.

create table if not exists public.subscriptions (
  user_id              uuid primary key references auth.users(id) on delete cascade,
  customer_id          text unique,
  subscription_id      text unique,
  status               text not null default 'none',      -- Stripe's status: active, trialing, past_due, canceled, unpaid, incomplete...
  price_id             text,
  plan                 text,                               -- 'month' or 'year'
  current_period_end   timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at           timestamptz not null default now()
);

alter table public.subscriptions enable row level security;
drop policy if exists "own subscription: read" on public.subscriptions;
create policy "own subscription: read" on public.subscriptions for select to authenticated using (auth.uid() = user_id);
-- no insert/update/delete policies: only the server (service role, which bypasses RLS) writes here

-- Stripe sends each event at least once and sometimes more: remember the ones already handled.
create table if not exists public.stripe_events (
  id         text primary key,
  type       text,
  created_at timestamptz not null default now()
);
alter table public.stripe_events enable row level security;   -- no policies: server only
