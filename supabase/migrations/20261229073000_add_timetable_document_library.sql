
-- Multi-format departmental lecture and examination timetable documents.
create table if not exists public.fuoye_timetable_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 3 and 180),
  document_type text not null check (document_type in ('lecture', 'examination')),
  academic_year text not null check (academic_year ~ '^[0-9]{4}/[0-9]{4}$'),
  semester text not null check (semester in ('First Semester', 'Second Semester')),
  level text,
  description text check (description is null or char_length(description) <= 1200),
  storage_path text not null unique,
  original_file_name text not null,
  mime_type text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 26214400),
  status text not null default 'draft' check (status in ('draft', 'published')),
  uploaded_by uuid not null references public.fuoye_profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists fuoye_timetable_documents_publication_idx
  on public.fuoye_timetable_documents (document_type, status, academic_year, semester);
alter table public.fuoye_timetable_documents enable row level security;
grant select, insert, update, delete on public.fuoye_timetable_documents to authenticated;
drop policy if exists "Published timetable documents are readable" on public.fuoye_timetable_documents;
create policy "Published timetable documents are readable" on public.fuoye_timetable_documents for select to authenticated
using (status = 'published' or (select private.is_fuoye_admin()));
drop policy if exists "Department admins upload timetable documents" on public.fuoye_timetable_documents;
create policy "Department admins upload timetable documents" on public.fuoye_timetable_documents for insert to authenticated
with check ((select private.is_fuoye_admin()) and uploaded_by = (select auth.uid()));
drop policy if exists "Department admins update timetable documents" on public.fuoye_timetable_documents;
create policy "Department admins update timetable documents" on public.fuoye_timetable_documents for update to authenticated
using ((select private.is_fuoye_admin())) with check ((select private.is_fuoye_admin()));
drop policy if exists "Department admins delete timetable documents" on public.fuoye_timetable_documents;
create policy "Department admins delete timetable documents" on public.fuoye_timetable_documents for delete to authenticated
using ((select private.is_fuoye_admin()));
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fuoye-timetable-files','fuoye-timetable-files',false,26214400,array[
'application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation',
'image/jpeg','image/png','image/webp','image/gif','text/plain','text/csv','application/rtf',
'application/vnd.oasis.opendocument.text','application/vnd.oasis.opendocument.spreadsheet',
'application/vnd.oasis.opendocument.presentation'])
on conflict (id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Department admins upload timetable files" on storage.objects;
create policy "Department admins upload timetable files" on storage.objects for insert to authenticated
with check (bucket_id='fuoye-timetable-files' and (select private.is_fuoye_admin()));
drop policy if exists "Published timetable files are readable" on storage.objects;
create policy "Published timetable files are readable" on storage.objects for select to authenticated
using (bucket_id='fuoye-timetable-files' and ((select private.is_fuoye_admin()) or exists (
select 1 from public.fuoye_timetable_documents d where d.storage_path=objects.name and d.status='published')));
drop policy if exists "Department admins delete timetable files" on storage.objects;
create policy "Department admins delete timetable files" on storage.objects for delete to authenticated
using (bucket_id='fuoye-timetable-files' and (select private.is_fuoye_admin()));
