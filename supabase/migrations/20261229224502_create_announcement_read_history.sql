create table if not exists public.fuoye_announcement_reads (
  announcement_id uuid not null references public.fuoye_announcements(id) on delete cascade,
  user_id uuid not null references public.fuoye_profiles(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);

create index if not exists fuoye_announcement_reads_user_id_idx
  on public.fuoye_announcement_reads (user_id, read_at desc);

alter table public.fuoye_announcement_reads enable row level security;

drop policy if exists "Users can read their own announcement receipts" on public.fuoye_announcement_reads;
create policy "Users can read their own announcement receipts"
  on public.fuoye_announcement_reads for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own announcement receipts" on public.fuoye_announcement_reads;
create policy "Users can create their own announcement receipts"
  on public.fuoye_announcement_reads for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own announcement receipts" on public.fuoye_announcement_reads;
create policy "Users can update their own announcement receipts"
  on public.fuoye_announcement_reads for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own announcement receipts" on public.fuoye_announcement_reads;
create policy "Users can delete their own announcement receipts"
  on public.fuoye_announcement_reads for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.fuoye_announcement_reads from anon, public;
grant select, insert, update, delete on public.fuoye_announcement_reads to authenticated;