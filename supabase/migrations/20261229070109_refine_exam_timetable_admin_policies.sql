drop policy if exists "Department admins manage examination timetable" on public.fuoye_exam_timetable;
create policy "Department admins insert examination timetable"
 on public.fuoye_exam_timetable for insert to authenticated
 with check ((select private.is_fuoye_admin()));
create policy "Department admins update examination timetable"
 on public.fuoye_exam_timetable for update to authenticated
 using ((select private.is_fuoye_admin()))
 with check ((select private.is_fuoye_admin()));
create policy "Department admins delete examination timetable"
 on public.fuoye_exam_timetable for delete to authenticated
 using ((select private.is_fuoye_admin()));
create index if not exists fuoye_exam_timetable_created_by_idx
 on public.fuoye_exam_timetable (created_by);
