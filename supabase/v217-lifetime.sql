-- Manna Pro Lifetime (Version 217). Run once in Supabase > SQL Editor, after v212-billing.sql.
-- Lifetime Pro is a one-time payment, saved on the person's subscriptions row in its own columns.
alter table public.subscriptions add column if not exists lifetime     boolean not null default false;
alter table public.subscriptions add column if not exists lifetime_at  timestamptz;
alter table public.subscriptions add column if not exists lifetime_pi  text;   -- Stripe payment id, so a refund can end it
create index if not exists subscriptions_lifetime_pi on public.subscriptions (lifetime_pi);
