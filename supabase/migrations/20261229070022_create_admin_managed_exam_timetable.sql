create table public.fuoye_exam_timetable (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.fuoye_courses(id) on delete restrict,
  exam_date date not null,
  start_time time without time zone not null,
  end_time time without time zone not null,
  venue text,
  level text,
  academic_year text not null,
  semester text not null check (semester in ('First Semester','Second Semester')),
  notes text,
  status text not null default 'draft' check (status in ('draft','published')),
  created_by uuid not null default auth.uid() references public.fuoye_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fuoye_exam_timetable_time_order check (end_time > start_time),
  constraint fuoye_exam_timetable_academic_year_format check (academic_year ~ '^[0-9]{4}/[0-9]{4}$'),
  constraint fuoye_exam_timetable_venue_length check (venue is null or char_length(venue) <= 180),
  constraint fuoye_exam_timetable_notes_length check (notes is null or char_length(notes) <= 1200)
);
create index fuoye_exam_timetable_date_idx on public.fuoye_exam_timetable (exam_date, start_time);
create index fuoye_exam_timetable_course_idx on public.fuoye_exam_timetable (course_id);
alter table public.fuoye_exam_timetable enable row level security;
grant select on public.fuoye_exam_timetable to anon, authenticated;
grant insert, update, delete on public.fuoye_exam_timetable to authenticated;
create policy "Published FUOYE examinations are readable"
 on public.fuoye_exam_timetable for select to anon, authenticated
 using (status = 'published' or (select private.is_fuoye_admin()));
create policy "Department admins manage examination timetable"
 on public.fuoye_exam_timetable for all to authenticated
 using ((select private.is_fuoye_admin()))
 with check ((select private.is_fuoye_admin()));
