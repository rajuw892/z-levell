-- Subscriptions (launch): recurring plans via Dodo.
--
-- plan (existing column) is the feature tier; these columns track the
-- billing relationship so webhook lifecycle events can find the user and
-- the UI can show the renewal date. Credits are granted through the
-- existing credit_transactions ledger on subscription.active/renewed
-- (labels 'subscription:activate:<plan>' / 'subscription:renew:<plan>').

alter table public.profiles add column if not exists dodo_subscription_id text;
alter table public.profiles add column if not exists plan_renews_at timestamptz;

create index if not exists profiles_dodo_subscription_idx
  on public.profiles (dodo_subscription_id)
  where dodo_subscription_id is not null;
