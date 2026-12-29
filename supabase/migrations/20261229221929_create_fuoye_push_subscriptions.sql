create table if not exists public.fuoye_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.fuoye_profiles(id) on delete cascade,
  endpoint text not null,
  subscription jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fuoye_push_subscriptions_user_endpoint_key unique (user_id, endpoint)
);

create index if not exists fuoye_push_subscriptions_user_id_idx
  on public.fuoye_push_subscriptions(user_id);

alter table public.fuoye_push_subscriptions enable row level security;

create policy "Users manage their own FUOYE push subscriptions"
  on public.fuoye_push_subscriptions
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.fuoye_push_subscriptions from anon;
grant select, insert, update, delete on public.fuoye_push_subscriptions to authenticated;
