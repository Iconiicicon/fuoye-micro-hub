import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {supabase} from './lib/supabase';
import './academic-calendar.css';

const TYPES=['Lecture','Practical','Examination','Seminar','Meeting','Deadline','Holiday','Other'];
const emptyForm={title:'',description:'',event_type:'Other',starts_at:'',ends_at:'',all_day:false,venue:'',audience:'All students',is_published:false};
const pad=n=>String(n).padStart(2,'0');
const localInputValue=value=>{if(!value)return '';const d=new Date(value);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`};
const dayKey=value=>{const d=new Date(value);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
const monthLabel=d=>d.toLocaleDateString('en-GB',{month:'long',year:'numeric'});
const fmtTime=value=>new Date(value).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
const fmtDate=value=>new Date(value).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const typeClass=value=>(value||'other').toLowerCase().replace(/[^a-z]+/g,'-');

export default function AcademicCalendar({profile,session}){
 const isAdmin=profile?.role==='department_admin';
 const [events,setEvents]=useState([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [month,setMonth]=useState(()=>new Date(2027,0,1));
 const [selectedDay,setSelectedDay]=useState('2027-01-01');
 const [filter,setFilter]=useState('All');
 const [editor,setEditor]=useState(null);
 const [form,setForm]=useState(emptyForm);
 const [busy,setBusy]=useState(false);

 const load=useCallback(async()=>{
  if(!supabase||!session?.user){setLoading(false);return}
  setLoading(true);setError('');
  const [custom,exams,timetable]=await Promise.all([
   supabase.from('fuoye_academic_calendar_events').select('id,title,description,event_type,starts_at,ends_at,all_day,venue,audience,is_published,created_at').order('starts_at',{ascending:true}),
   supabase.from('fuoye_exam_timetable').select('id,course_id,exam_date,start_time,end_time,venue,level,academic_year,semester,notes,status,fuoye_courses(course_code,course_title)').eq('status','published').order('exam_date',{ascending:true}),
   supabase.from('fuoye_timetable_entries').select('id,title,venue,starts_at,ends_at,level,course_id,fuoye_courses(course_code,course_title)').order('starts_at',{ascending:true})
  ]);
  if(custom.error){setError(custom.error.message||'Could not load the academic calendar.');setEvents([]);setLoading(false);return}
  const customRows=(custom.data||[]).map(x=>({...x,source:'calendar',kind:x.event_type}));
  const examRows=(exams.error?[]:(exams.data||[])).map(x=>({...x,source:'exam',kind:'Examination',title:x.fuoye_courses?.course_code?`${x.fuoye_courses.course_code} examination`:'Examination',description:x.notes||`${x.semester} · ${x.academic_year}`,starts_at:`${x.exam_date}T${x.start_time||'00:00:00'}`,ends_at:x.end_time?`${x.exam_date}T${x.end_time}`:null,all_day:false,audience:x.level||'All students'}));
  const timetableRows=(timetable.error?[]:(timetable.data||[])).map(x=>({...x,source:'timetable',kind:'Lecture',title:x.fuoye_courses?.course_code?`${x.fuoye_courses.course_code} · ${x.title}`:x.title,description:x.fuoye_courses?.course_title||'',starts_at:x.starts_at,ends_at:x.ends_at,all_day:false,audience:x.level||'All students'}));
  setEvents([...customRows,...examRows,...timetableRows].filter(x=>x.starts_at).sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at)));
  if(exams.error||timetable.error)setMessage('Some timetable feeds could not be loaded. Published calendar events remain available.');
  setLoading(false);
 },[session?.user?.id]);

 useEffect(()=>{load()},[load]);
 const visible=useMemo(()=>events.filter(e=>(isAdmin||e.source!=='calendar'||e.is_published)&&(filter==='All'||e.kind===filter)),[events,isAdmin,filter]);
 const monthStart=new Date(month.getFullYear(),month.getMonth(),1);
 const offset=(monthStart.getDay()+6)%7;
 const gridStart=new Date(monthStart);gridStart.setDate(1-offset);
 const days=Array.from({length:42},(_,i)=>{const d=new Date(gridStart);d.setDate(gridStart.getDate()+i);return d});
 const selectedEvents=visible.filter(e=>dayKey(e.starts_at)===selectedDay);
 const upcoming=visible.filter(e=>new Date(e.starts_at)>=new Date(new Date().setHours(0,0,0,0))).slice(0,6);
 const openNew=()=>{setEditor({mode:'new'});setForm({...emptyForm,starts_at:localInputValue(new Date(Date.now()+3600000))});setMessage('')};
 const openEdit=event=>{setEditor({mode:'edit',id:event.id});setForm({title:event.title,description:event.description||'',event_type:event.event_type||event.kind||'Other',starts_at:localInputValue(event.starts_at),ends_at:localInputValue(event.ends_at),all_day:!!event.all_day,venue:event.venue||'',audience:event.audience||'All students',is_published:!!event.is_published});setMessage('')};
 const save=async e=>{e.preventDefault();if(!isAdmin||!form.starts_at)return;setBusy(true);setError('');setMessage('');
  const payload={title:form.title.trim(),description:form.description.trim()||null,event_type:form.event_type,starts_at:new Date(form.starts_at).toISOString(),ends_at:form.ends_at?new Date(form.ends_at).toISOString():null,all_day:form.all_day,venue:form.venue.trim()||null,audience:form.audience,is_published:form.is_published,updated_at:new Date().toISOString()};
  if(!payload.title){setError('Enter an event title.');setBusy(false);return}
  if(payload.ends_at&&new Date(payload.ends_at)<new Date(payload.starts_at)){setError('The end date/time cannot be earlier than the start.');setBusy(false);return}
  const result=editor.mode==='edit'?await supabase.from('fuoye_academic_calendar_events').update(payload).eq('id',editor.id).select('id,title,description,event_type,starts_at,ends_at,all_day,venue,audience,is_published,created_at').single():await supabase.from('fuoye_academic_calendar_events').insert({...payload,created_by:session.user.id}).select('id,title,description,event_type,starts_at,ends_at,all_day,venue,audience,is_published,created_at').single();
  if(result.error)setError(result.error.message||'Could not save this event.');
  else{setEvents(rows=>editor.mode==='edit'?rows.map(x=>x.id===editor.id?{...result.data,source:'calendar',kind:result.data.event_type}:x):[...rows,{...result.data,source:'calendar',kind:result.data.event_type}].sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at)));setSelectedDay(dayKey(result.data.starts_at));setMonth(new Date(new Date(result.data.starts_at).getFullYear(),new Date(result.data.starts_at).getMonth(),1));setEditor(null);setMessage(editor.mode==='edit'?'Calendar event updated.':'Calendar event saved.')}
  setBusy(false);
 };
 const remove=async event=>{if(!isAdmin||!window.confirm('Delete this calendar event?'))return;setBusy(true);const {error}=await supabase.from('fuoye_academic_calendar_events').delete().eq('id',event.id);if(error)setError(error.message||'Could not delete this event.');else{setEvents(rows=>rows.filter(x=>!(x.source==='calendar'&&x.id===event.id)));setMessage('Calendar event deleted.')}setBusy(false)};
 const togglePublish=async event=>{setBusy(true);const {data,error}=await supabase.from('fuoye_academic_calendar_events').update({is_published:!event.is_published,updated_at:new Date().toISOString()}).eq('id',event.id).select('id,is_published').single();if(error)setError(error.message||'Could not update publication status.');else{setEvents(rows=>rows.map(x=>x.source==='calendar'&&x.id===event.id?{...x,is_published:data.is_published}:x));setMessage(data.is_published?'Event published for students.':'Event moved to draft.')}setBusy(false)};
 const changeMonth=delta=>{const next=new Date(month.getFullYear(),month.getMonth()+delta,1);setMonth(next);setSelectedDay(dayKey(next))};
 const renderEvent=e=><article className="ac-event" key={e.source+'-'+e.id}><span className={'ac-event-dot '+typeClass(e.kind)}></span><div className="ac-event-main"><div className="ac-event-top"><b>{e.title}</b><span className={'ac-source-tag '+(e.source==='calendar'?'official':e.source==='exam'?'exam':'timetable')}>{e.source==='calendar'?'DEPARTMENT':e.source==='exam'?'EXAM TIMETABLE':'TIMETABLE'}</span></div><small>{e.all_day?'All day':fmtTime(e.starts_at)}{e.ends_at?' – '+fmtTime(e.ends_at):''}{e.venue?' · '+e.venue:''}</small>{e.description&&<p>{e.description}</p>}<small className="ac-audience">{e.audience||'All students'}</small></div>{isAdmin&&e.source==='calendar'&&<div className="ac-event-actions"><button type="button" disabled={busy} onClick={()=>openEdit(e)}>Edit</button><button type="button" disabled={busy} onClick={()=>togglePublish(e)}>{e.is_published?'Unpublish':'Publish'}</button><button type="button" disabled={busy} onClick={()=>remove(e)}>Delete</button></div>}</article>;

 return <section className="panel page ac-page">
  <div className="panelhead"><div><small>DEPARTMENT DATES & ACADEMIC SCHEDULE</small><h3>Academic calendar</h3></div><b className="tag">LIVE DEPARTMENTAL DATES</b></div>
  <p className="intro">A shared view of published departmental events, examination dates and timetable entries. Dates appear here when authorised staff publish them; no academic dates are assumed or invented.</p>
  <div className="ac-toolbar"><div className="ac-month-controls"><button type="button" onClick={()=>changeMonth(-1)} aria-label="Previous month">‹</button><b>{monthLabel(month)}</b><button type="button" onClick={()=>changeMonth(1)} aria-label="Next month">›</button><button type="button" className="ac-today" onClick={()=>{setMonth(new Date(2027,0,1));setSelectedDay("2027-01-01")}}>2027</button><button type="button" className="ac-today" onClick={()=>{const now=new Date();setMonth(new Date(now.getFullYear(),now.getMonth(),1));setSelectedDay(dayKey(now))}}>Today</button></div><div className="ac-toolbar-actions"><select value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filter calendar events"><option>All</option>{TYPES.map(t=><option key={t}>{t}</option>)}</select>{isAdmin&&<button type="button" className="ac-add" onClick={openNew}>＋ Add event</button>}</div></div>
  {message&&<p className="ac-message" role="status">{message}</p>}{error&&<p className="ac-error" role="alert">{error}</p>}
  <div className="ac-layout"><div className="ac-calendar-card"><div className="ac-weekdays">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=><span key={x}>{x}</span>)}</div><div className="ac-days">{days.map((d,i)=>{const key=dayKey(d),items=visible.filter(e=>dayKey(e.starts_at)===key);return <button type="button" key={key} className={'ac-day '+(d.getMonth()!==month.getMonth()?'outside ':'')+(key===selectedDay?'selected ':'')+(key===dayKey(new Date())?'today':'')} onClick={()=>setSelectedDay(key)}><span>{d.getDate()}</span><i>{items.length>0&&<><em></em>{items.length>1&&<em></em>}{items.length>2&&<em></em>}</>}</i></button>})}</div><div className="ac-legend"><span><i className="lecture"></i>Academic timetable</span><span><i className="examination"></i>Examinations</span><span><i className="other"></i>Department events</span></div></div>
   <aside className="ac-side"><div className="ac-selected-head"><small>SELECTED DATE</small><b>{new Date(selectedDay+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</b></div>{loading?<p className="ac-empty">Loading calendar…</p>:selectedEvents.length?<div className="ac-event-list">{selectedEvents.map(renderEvent)}</div>:<div className="ac-empty"><span>◷</span><b>No events on this date</b><p>Choose another date or check the upcoming schedule.</p></div>}</aside>
  </div>
  <div className="ac-upcoming"><div className="panelhead"><div><small>WHAT'S COMING UP</small><h3>Upcoming dates</h3></div><span className="ac-count">{upcoming.length} listed</span></div>{loading?<p className="ac-empty">Loading upcoming dates…</p>:upcoming.length?<div className="ac-upcoming-grid">{upcoming.map(e=><button type="button" key={e.source+'-'+e.id} className="ac-upcoming-item" onClick={()=>{setSelectedDay(dayKey(e.starts_at));const d=new Date(e.starts_at);setMonth(new Date(d.getFullYear(),d.getMonth(),1))}}><span>{new Date(e.starts_at).toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}</span><div><b>{e.title}</b><small>{e.kind} · {e.venue||e.audience||'Department'}</small></div><i>↗</i></button>)}</div>:<div className="ac-empty"><b>No upcoming dates have been published.</b><p>The calendar will populate as the department publishes its schedule.</p></div>}</div>
  {editor&&<div className="ac-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setEditor(null)}}><form className="ac-editor" onSubmit={save}><div className="ac-editor-head"><div><small>DEPARTMENT ADMINISTRATOR</small><h3>{editor.mode==='edit'?'Edit calendar event':'Add calendar event'}</h3></div><button type="button" onClick={()=>setEditor(null)} aria-label="Close" disabled={busy}>×</button></div><label>Event title<input required maxLength="160" value={form.title} onChange={e=>setForm(v=>({...v,title:e.target.value}))} placeholder="e.g. Departmental seminar"/></label><div className="ac-form-grid"><label>Event type<select value={form.event_type} onChange={e=>setForm(v=>({...v,event_type:e.target.value}))}>{TYPES.map(t=><option key={t}>{t}</option>)}</select></label><label>Audience<select value={form.audience} onChange={e=>setForm(v=>({...v,audience:e.target.value}))}>{['All students','100 Level','200 Level','300 Level','400 Level','Postgraduate','Staff only'].map(x=><option key={x}>{x}</option>)}</select></label></div><label>Start date & time<input type="datetime-local" required value={form.starts_at} onChange={e=>setForm(v=>({...v,starts_at:e.target.value}))}/></label><label>End date & time <span>(optional)</span><input type="datetime-local" value={form.ends_at} onChange={e=>setForm(v=>({...v,ends_at:e.target.value}))}/></label><label>Venue <span>(optional)</span><input maxLength="180" value={form.venue} onChange={e=>setForm(v=>({...v,venue:e.target.value}))} placeholder="e.g. Departmental lecture theatre"/></label><label>Details <span>(optional)</span><textarea rows="3" maxLength="5000" value={form.description} onChange={e=>setForm(v=>({...v,description:e.target.value}))} placeholder="Additional information for students"/></label><label className="ac-check"><input type="checkbox" checked={form.all_day} onChange={e=>setForm(v=>({...v,all_day:e.target.checked}))}/> All-day event</label><label className="ac-check"><input type="checkbox" checked={form.is_published} onChange={e=>setForm(v=>({...v,is_published:e.target.checked}))}/> Publish immediately for students</label><div className="ac-editor-actions"><button type="button" className="secondary" onClick={()=>setEditor(null)} disabled={busy}>Cancel</button><button type="submit" disabled={busy}>{busy?'Saving…':'Save event'}</button></div></form></div>}
 </section>
}
