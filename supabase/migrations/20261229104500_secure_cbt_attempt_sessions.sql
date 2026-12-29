create schema if not exists private;
revoke all on schema private from public,anon;
grant usage on schema private to authenticated;
create table if not exists public.fuoye_cbt_sessions (id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,course_id uuid not null references public.fuoye_courses(id) on delete restrict,mode text not null check(mode in ('practice','timed')),question_ids uuid[] not null,started_at timestamptz not null default now(),expires_at timestamptz not null default (now()+interval '4 hours'),submitted_at timestamptz);
alter table public.fuoye_cbt_sessions enable row level security;
revoke all on public.fuoye_cbt_sessions from anon,authenticated;
create or replace function private.fuoye_cbt_get_questions_impl(p_course_id uuid,p_mode text,p_limit integer default 10) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare qids uuid[]; qs jsonb; sid uuid; uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Authentication required'; end if;
 if p_mode not in ('practice','timed') then raise exception 'Invalid examination mode'; end if;
 select array_agg(s.id),coalesce(jsonb_agg(jsonb_build_object('id',s.id,'question_text',s.question_text,'options',s.options,'topic',s.topic) order by s.rn),'[]'::jsonb) into qids,qs
 from (select q.id,q.question_text,q.options,q.topic,row_number() over(order by random()) rn from public.fuoye_cbt_questions q where q.course_id=p_course_id and q.status='published' order by random() limit greatest(1,least(coalesce(p_limit,10),50))) s;
 if coalesce(array_length(qids,1),0)=0 then return jsonb_build_object('session_id',null,'questions','[]'::jsonb); end if;
 insert into public.fuoye_cbt_sessions(user_id,course_id,mode,question_ids) values(uid,p_course_id,p_mode,qids) returning id into sid;
 return jsonb_build_object('session_id',sid,'questions',qs);
end $$;
create or replace function private.fuoye_cbt_submit_attempt_impl(p_session_id uuid,p_duration_seconds integer,p_answers jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); sess public.fuoye_cbt_sessions%rowtype; total integer:=0; correct integer:=0; wrong integer:=0; unanswered integer:=0; score_value numeric(5,2); item record; chosen text; review jsonb:='[]'::jsonb; attempt_id uuid;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 if jsonb_typeof(coalesce(p_answers,'{}'::jsonb)) <> 'object' then raise exception 'Invalid answers'; end if;
 select * into sess from public.fuoye_cbt_sessions where id=p_session_id and user_id=uid for update;
 if not found then raise exception 'Practice session not found'; end if;
 if sess.submitted_at is not null then raise exception 'This session has already been submitted'; end if;
 if sess.expires_at < now() then raise exception 'This practice session has expired'; end if;
 for item in select q.id,q.question_text,q.options,q.correct_option,q.explanation from public.fuoye_cbt_questions q where q.id=any(sess.question_ids) and q.status='published' loop
  total:=total+1; chosen:=p_answers->>item.id::text;
  if chosen is null or chosen='' then unanswered:=unanswered+1; elsif chosen=item.correct_option then correct:=correct+1; else wrong:=wrong+1; end if;
  review:=review||jsonb_build_array(jsonb_build_object('id',item.id,'question_text',item.question_text,'options',item.options,'selected',chosen,'correct_option',item.correct_option,'explanation',item.explanation,'is_correct',chosen=item.correct_option));
 end loop;
 if total=0 then raise exception 'No valid questions in this session'; end if;
 score_value:=round(correct::numeric/total*100,2);
 insert into public.fuoye_cbt_attempts(user_id,course_id,mode,duration_seconds,question_count,correct_count,wrong_count,unanswered_count,score,answers) values(uid,sess.course_id,sess.mode,greatest(0,coalesce(p_duration_seconds,0)),total,correct,wrong,unanswered,score_value,coalesce(p_answers,'{}'::jsonb)) returning id into attempt_id;
 update public.fuoye_cbt_sessions set submitted_at=now() where id=sess.id;
 return jsonb_build_object('attempt_id',attempt_id,'question_count',total,'correct_count',correct,'wrong_count',wrong,'unanswered_count',unanswered,'score',score_value,'review',review);
end $$;
revoke all on function private.fuoye_cbt_get_questions_impl(uuid,text,integer) from public,anon;
revoke all on function private.fuoye_cbt_submit_attempt_impl(uuid,integer,jsonb) from public,anon;
grant execute on function private.fuoye_cbt_get_questions_impl(uuid,text,integer) to authenticated;
grant execute on function private.fuoye_cbt_submit_attempt_impl(uuid,integer,jsonb) to authenticated;
drop function if exists public.fuoye_cbt_get_questions(uuid,integer);
drop function if exists public.fuoye_cbt_submit_attempt(uuid,text,integer,jsonb);
create function public.fuoye_cbt_get_questions(p_course_id uuid,p_mode text,p_limit integer default 10) returns jsonb language sql security invoker set search_path='' as $$ select private.fuoye_cbt_get_questions_impl(p_course_id,p_mode,p_limit) $$;
create function public.fuoye_cbt_submit_attempt(p_session_id uuid,p_duration_seconds integer,p_answers jsonb) returns jsonb language sql security invoker set search_path='' as $$ select private.fuoye_cbt_submit_attempt_impl(p_session_id,p_duration_seconds,p_answers) $$;
revoke all on function public.fuoye_cbt_get_questions(uuid,text,integer) from public,anon;
revoke all on function public.fuoye_cbt_submit_attempt(uuid,integer,jsonb) from public,anon;
grant execute on function public.fuoye_cbt_get_questions(uuid,text,integer) to authenticated;
grant execute on function public.fuoye_cbt_submit_attempt(uuid,integer,jsonb) to authenticated;
