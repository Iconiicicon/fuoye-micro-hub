-- FUOYE Micro Hub: campus events, local updates and academic forum
create table if not exists public.fuoye_campus_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 160),
  details text not null check (char_length(details) between 5 and 5000),
  event_date timestamptz,
  venue text,
  media_path text,
  media_type text,
  status text not null default 'pending' check (status in ('pending','published','rejected')),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.fuoye_local_updates (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 160),
  category text not null default 'Campus update',
  area text not null check (char_length(area) between 2 and 100),
  details text not null check (char_length(details) between 5 and 4000),
  media_path text,
  media_type text,
  status text not null default 'pending' check (status in ('pending','published','rejected')),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.fuoye_forum_threads (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 180),
  body text not null check (char_length(body) between 5 and 6000),
  course_id uuid references public.fuoye_courses(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.fuoye_forum_replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.fuoye_forum_threads(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 3000),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists fuoye_events_status_date_idx on public.fuoye_campus_events(status,event_date);
create index if not exists fuoye_local_updates_status_date_idx on public.fuoye_local_updates(status,created_at desc);
create index if not exists fuoye_forum_threads_created_idx on public.fuoye_forum_threads(created_at desc);
create index if not exists fuoye_forum_replies_thread_idx on public.fuoye_forum_replies(thread_id,created_at);
alter table public.fuoye_campus_events enable row level security;
alter table public.fuoye_local_updates enable row level security;
alter table public.fuoye_forum_threads enable row level security;
alter table public.fuoye_forum_replies enable row level security;
grant select, insert, update, delete on public.fuoye_campus_events to authenticated;
grant select, insert, update, delete on public.fuoye_local_updates to authenticated;
grant select, insert, update, delete on public.fuoye_forum_threads to authenticated;
grant select, insert, update, delete on public.fuoye_forum_replies to authenticated;
drop policy if exists "Published campus events are visible" on public.fuoye_campus_events;\ncreate policy "Published campus events are visible" on public.fuoye_campus_events for select to authenticated using (status='published' or created_by=(select auth.uid()) or exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin'));
drop policy if exists "Signed-in users submit campus events" on public.fuoye_campus_events;\ncreate policy "Signed-in users submit campus events" on public.fuoye_campus_events for insert to authenticated with check (created_by=(select auth.uid()));
drop policy if exists "Admins moderate campus events" on public.fuoye_campus_events;\ncreate policy "Admins moderate campus events" on public.fuoye_campus_events for update to authenticated using (exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin')) with check (exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin'));
drop policy if exists "Admins delete campus events" on public.fuoye_campus_events;\ncreate policy "Admins delete campus events" on public.fuoye_campus_events for delete to authenticated using (exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin'));
drop policy if exists "Published local updates are visible" on public.fuoye_local_updates;\ncreate policy "Published local updates are visible" on public.fuoye_local_updates for select to authenticated using (status='published' or created_by=(select auth.uid()) or exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin'));
drop policy if exists "Signed-in users submit local updates" on public.fuoye_local_updates;\ncreate policy "Signed-in users submit local updates" on public.fuoye_local_updates for insert to authenticated with check (created_by=(select auth.uid()));
drop policy if exists "Admins moderate local updates" on public.fuoye_local_updates;\ncreate policy "Admins moderate local updates" on public.fuoye_local_updates for update to authenticated using (exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin')) with check (exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin'));
drop policy if exists "Admins delete local updates" on public.fuoye_local_updates;\ncreate policy "Admins delete local updates" on public.fuoye_local_updates for delete to authenticated using (exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin'));
drop policy if exists "Signed-in users read forum threads" on public.fuoye_forum_threads;\ncreate policy "Signed-in users read forum threads" on public.fuoye_forum_threads for select to authenticated using (true);
drop policy if exists "Signed-in users create forum threads" on public.fuoye_forum_threads;\ncreate policy "Signed-in users create forum threads" on public.fuoye_forum_threads for insert to authenticated with check (created_by=(select auth.uid()));
drop policy if exists "Authors and admins update forum threads" on public.fuoye_forum_threads;\ncreate policy "Authors and admins update forum threads" on public.fuoye_forum_threads for update to authenticated using (created_by=(select auth.uid()) or exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin')) with check (created_by=(select auth.uid()) or exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin'));
drop policy if exists "Authors and admins delete forum threads" on public.fuoye_forum_threads;\ncreate policy "Authors and admins delete forum threads" on public.fuoye_forum_threads for delete to authenticated using (created_by=(select auth.uid()) or exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin'));
drop policy if exists "Signed-in users read forum replies" on public.fuoye_forum_replies;\ncreate policy "Signed-in users read forum replies" on public.fuoye_forum_replies for select to authenticated using (true);
drop policy if exists "Signed-in users add forum replies" on public.fuoye_forum_replies;\ncreate policy "Signed-in users add forum replies" on public.fuoye_forum_replies for insert to authenticated with check (created_by=(select auth.uid()) and exists(select 1 from public.fuoye_forum_threads t where t.id=thread_id));
drop policy if exists "Authors and admins delete forum replies" on public.fuoye_forum_replies;\ncreate policy "Authors and admins delete forum replies" on public.fuoye_forum_replies for delete to authenticated using (created_by=(select auth.uid()) or exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin'));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('fuoye-community-media','fuoye-community-media',false,26214400,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'])
on conflict (id) do update set public=false,file_size_limit=26214400,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Published community media is readable" on storage.objects;\ncreate policy "Published community media is readable" on storage.objects for select to authenticated using (
 bucket_id='fuoye-community-media' and (
  (storage.foldername(name))[1]=(select auth.uid())::text
  or exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin')
  or exists(select 1 from public.fuoye_campus_events e where e.media_path=name and e.status='published')
  or exists(select 1 from public.fuoye_local_updates u where u.media_path=name and u.status='published')
 )
);
drop policy if exists "Signed-in users upload own community media" on storage.objects;\ncreate policy "Signed-in users upload own community media" on storage.objects for insert to authenticated with check (bucket_id='fuoye-community-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Owners and admins delete community media" on storage.objects;\ncreate policy "Owners and admins delete community media" on storage.objects for delete to authenticated using (bucket_id='fuoye-community-media' and ((storage.foldername(name))[1]=(select auth.uid())::text or exists(select 1 from public.fuoye_profiles p where p.id=(select auth.uid()) and p.role='department_admin')));
