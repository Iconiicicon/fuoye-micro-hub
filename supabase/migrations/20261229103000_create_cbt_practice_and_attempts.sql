create table if not exists public.fuoye_cbt_questions (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.fuoye_courses(id) on delete cascade,
 question_text text not null check (char_length(trim(question_text)) between 8 and 2000),
 options jsonb not null check (jsonb_typeof(options)='array' and jsonb_array_length(options)=4),
 correct_option text not null check (correct_option in ('A','B','C','D')),
 explanation text,
 topic text,
 source_type text not null default 'admin' check (source_type in ('admin','student')),
 status text not null default 'pending' check (status in ('pending','published','rejected')),
 created_by uuid not null references auth.users(id) on delete cascade,
 reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz,
 created_at timestamptz not null default now()
);
create index if not exists fuoye_cbt_questions_course_status_idx on public.fuoye_cbt_questions(course_id,status);
create table if not exists public.fuoye_cbt_attempts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 course_id uuid not null references public.fuoye_courses(id) on delete restrict,
 mode text not null check (mode in ('practice','timed')),
 duration_seconds integer not null default 0 check (duration_seconds >= 0),
 question_count integer not null check (question_count > 0),
 correct_count integer not null default 0,
 wrong_count integer not null default 0,
 unanswered_count integer not null default 0,
 score numeric(5,2) not null default 0,
 answers jsonb not null default '{}'::jsonb,
 submitted_at timestamptz not null default now(),
 created_at timestamptz not null default now()
);
create index if not exists fuoye_cbt_attempts_user_created_idx on public.fuoye_cbt_attempts(user_id,created_at desc);
alter table public.fuoye_cbt_questions enable row level security;
alter table public.fuoye_cbt_attempts enable row level security;
revoke all on public.fuoye_cbt_questions from anon;
revoke all on public.fuoye_cbt_attempts from anon;
grant select,insert,update,delete on public.fuoye_cbt_questions to authenticated;
grant select,insert on public.fuoye_cbt_attempts to authenticated;
drop policy if exists "CBT staff manage questions" on public.fuoye_cbt_questions;
create policy "CBT staff manage questions" on public.fuoye_cbt_questions for all to authenticated using (exists(select 1 from public.fuoye_profiles p where p.id=auth.uid() and p.role='department_admin')) with check (exists(select 1 from public.fuoye_profiles p where p.id=auth.uid() and p.role='department_admin'));
drop policy if exists "Students contribute CBT questions" on public.fuoye_cbt_questions;
create policy "Students contribute CBT questions" on public.fuoye_cbt_questions for insert to authenticated with check (created_by=auth.uid() and source_type='student' and status='pending');
drop policy if exists "Contributors view own pending questions" on public.fuoye_cbt_questions;
create policy "Contributors view own pending questions" on public.fuoye_cbt_questions for select to authenticated using (created_by=auth.uid() and status='pending');
drop policy if exists "Students view own CBT attempts" on public.fuoye_cbt_attempts;
create policy "Students view own CBT attempts" on public.fuoye_cbt_attempts for select to authenticated using (user_id=auth.uid());
drop policy if exists "Admins view all CBT attempts" on public.fuoye_cbt_attempts;
create policy "Admins view all CBT attempts" on public.fuoye_cbt_attempts for select to authenticated using (exists(select 1 from public.fuoye_profiles p where p.id=auth.uid() and p.role='department_admin'));
create or replace function public.fuoye_cbt_get_questions(p_course_id uuid,p_limit integer default 10)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'question_text',q.question_text,'options',q.options,'topic',q.topic) order by q.rn),'[]'::jsonb) into result
 from (select id,question_text,options,topic,row_number() over(order by random()) rn from public.fuoye_cbt_questions where course_id=p_course_id and status='published' order by random() limit greatest(1,least(coalesce(p_limit,10),50))) q;
 return result;
end $$;
create or replace function public.fuoye_cbt_submit_attempt(p_course_id uuid,p_mode text,p_duration_seconds integer,p_answers jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); total integer; correct integer:=0; wrong integer:=0; unanswered integer:=0; score_value numeric(5,2); item record; chosen text; review jsonb:='[]'::jsonb; attempt_id uuid;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 if p_mode not in ('practice','timed') then raise exception 'Invalid examination mode'; end if;
 if jsonb_typeof(coalesce(p_answers,'{}'::jsonb)) <> 'object' then raise exception 'Invalid answers'; end if;
 for item in select q.id,q.question_text,q.options,q.correct_option,q.explanation from public.fuoye_cbt_questions q where q.course_id=p_course_id and q.status='published' and q.id::text in (select jsonb_object_keys(coalesce(p_answers,'{}'::jsonb))) loop
  chosen:=p_answers->>item.id::text;
  if chosen is null or chosen='' then unanswered:=unanswered+1; elsif chosen=item.correct_option then correct:=correct+1; else wrong:=wrong+1; end if;
  review:=review||jsonb_build_array(jsonb_build_object('id',item.id,'question_text',item.question_text,'options',item.options,'selected',chosen,'correct_option',item.correct_option,'explanation',item.explanation,'is_correct',chosen=item.correct_option));
 end loop;
 select count(*) into total from public.fuoye_cbt_questions q where q.course_id=p_course_id and q.status='published' and q.id::text in (select jsonb_object_keys(coalesce(p_answers,'{}'::jsonb)));
 unanswered:=unanswered+greatest(0,total-correct-wrong-unanswered);
 score_value:=case when total>0 then round(correct::numeric/total*100,2) else 0 end;
 if total=0 then raise exception 'No valid questions were submitted'; end if;
 insert into public.fuoye_cbt_attempts(user_id,course_id,mode,duration_seconds,question_count,correct_count,wrong_count,unanswered_count,score,answers) values(uid,p_course_id,p_mode,greatest(0,coalesce(p_duration_seconds,0)),total,correct,wrong,unanswered,score_value,coalesce(p_answers,'{}'::jsonb)) returning id into attempt_id;
 return jsonb_build_object('attempt_id',attempt_id,'question_count',total,'correct_count',correct,'wrong_count',wrong,'unanswered_count',unanswered,'score',score_value,'review',review);
end $$;
revoke all on function public.fuoye_cbt_get_questions(uuid,integer) from public,anon;
grant execute on function public.fuoye_cbt_get_questions(uuid,integer) to authenticated;
revoke all on function public.fuoye_cbt_submit_attempt(uuid,text,integer,jsonb) from public,anon;
grant execute on function public.fuoye_cbt_submit_attempt(uuid,text,integer,jsonb) to authenticated;
