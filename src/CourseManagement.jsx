import React,{useEffect,useMemo,useState} from 'react';

const levels=['100 Level','200 Level','300 Level','400 Level','500 Level','Postgraduate'];
const semesters=['First Semester','Second Semester'];

export default function CourseManagement({supabase}){
 const [courses,setCourses]=useState([]);
 const [resourceCounts,setResourceCounts]=useState({});
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [search,setSearch]=useState('');
 const [levelFilter,setLevelFilter]=useState('All levels');
 const [semesterFilter,setSemesterFilter]=useState('All semesters');
 const [editing,setEditing]=useState(null);
 const [form,setForm]=useState({course_code:'',course_title:'',level:'100 Level',semester:'First Semester',credit_units:'',department:'Microbiology'});

 const load=async()=>{
  if(!supabase)return;
  setLoading(true);setError('');
  const [{data:courseData,error:courseError},{data:resourceData,error:resourceError}]=await Promise.all([
   supabase.from('fuoye_courses').select('id,course_code,course_title,level,semester,credit_units,department,created_at').order('level').order('course_code'),
   supabase.from('fuoye_course_resources').select('course_id')
  ]);
  if(courseError||resourceError){setError(courseError?.message||resourceError?.message||'Could not load the course catalogue.');setCourses([]);setResourceCounts({});}
  else{
   setCourses(courseData||[]);
   const counts={};
   (resourceData||[]).forEach(row=>{counts[row.course_id]=(counts[row.course_id]||0)+1});
   setResourceCounts(counts);
  }
  setLoading(false);
 };
 useEffect(()=>{load()},[supabase]);

 const filtered=useMemo(()=>courses.filter(course=>
  (levelFilter==='All levels'||course.level===levelFilter)&&
  (semesterFilter==='All semesters'||course.semester===semesterFilter)&&
  [course.course_code,course.course_title,course.department].join(' ').toLowerCase().includes(search.trim().toLowerCase())
 ),[courses,levelFilter,semesterFilter,search]);

 const resetForm=()=>{setEditing(null);setForm({course_code:'',course_title:'',level:'100 Level',semester:'First Semester',credit_units:'',department:'Microbiology'});};
 const startEdit=course=>{setEditing(course.id);setForm({course_code:course.course_code||'',course_title:course.course_title||'',level:course.level||'100 Level',semester:course.semester||'First Semester',credit_units:course.credit_units??'',department:course.department||'Microbiology'});setMessage('');setError('');};
 const save=async event=>{
  event.preventDefault();setBusy(true);setError('');setMessage('');
  const payload={course_code:form.course_code.trim().toUpperCase(),course_title:form.course_title.trim(),level:form.level,semester:form.semester,credit_units:form.credit_units===''?null:Number(form.credit_units),department:form.department.trim()||'Microbiology'};
  const result=editing
   ? await supabase.from('fuoye_courses').update(payload).eq('id',editing).select('id,course_code,course_title,level,semester,credit_units,department,created_at').single()
   : await supabase.from('fuoye_courses').insert(payload).select('id,course_code,course_title,level,semester,credit_units,department,created_at').single();
  if(result.error){setError(result.error.code==='23505'?'That course code already exists.':result.error.message||'Could not save this course.');}
  else{
   setCourses(rows=>editing?rows.map(row=>row.id===editing?result.data:row).sort((a,b)=>(a.level||'').localeCompare(b.level||'')||a.course_code.localeCompare(b.course_code)):[...rows,result.data].sort((a,b)=>(a.level||'').localeCompare(b.level||'')||a.course_code.localeCompare(b.course_code)));
   setMessage(editing?'Course details updated.':'Course added to the student catalogue.');
   resetForm();
  }
  setBusy(false);
 };

 const grouped=levels.map(level=>({level,items:filtered.filter(course=>course.level===level)})).filter(group=>group.items.length);
 return <section className="panel page">
  <div className="panelhead"><div><small>DEPARTMENT ADMINISTRATION</small><h3>Course management</h3></div><b className="tag">ADMIN ONLY</b></div>
  <p className="intro">Maintain the departmental course catalogue. Changes made here are reflected in the student-facing Courses section. Existing resources remain attached to their course.</p>
  <div className="stats" style={{gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))'}}>
   <div className="stat"><small>TOTAL COURSES</small><strong>{courses.length}</strong><span>In the catalogue</span></div>
   <div className="stat"><small>LEVELS IN USE</small><strong>{new Set(courses.map(course=>course.level).filter(Boolean)).size}</strong><span>Academic levels</span></div>
   <div className="stat"><small>UPLOADED MATERIALS</small><strong>{Object.values(resourceCounts).reduce((sum,count)=>sum+count,0)}</strong><span>Drafts and published resources</span></div>
  </div>
  <form className="profile-form" onSubmit={save}>
   <h3>{editing?'Edit course details':'Add a course'}</h3>
   <div className="course-filters">
    <label>Course code<input required maxLength="24" value={form.course_code} onChange={e=>setForm(v=>({...v,course_code:e.target.value.toUpperCase()}))} placeholder="e.g. MCB 415"/></label>
    <label>Course title<input required maxLength="180" value={form.course_title} onChange={e=>setForm(v=>({...v,course_title:e.target.value}))} placeholder="Enter the official course title"/></label>
    <label>Academic level<select value={form.level} onChange={e=>setForm(v=>({...v,level:e.target.value}))}>{levels.map(level=><option key={level}>{level}</option>)}</select></label>
    <label>Credit units<input type="number" min="0" max="30" step="1" value={form.credit_units} onChange={e=>setForm(v=>({...v,credit_units:e.target.value}))} placeholder="e.g. 3"/></label>
    <label>Semester<select value={form.semester} onChange={e=>setForm(v=>({...v,semester:e.target.value}))}>{semesters.map(semester=><option key={semester}>{semester}</option>)}</select></label>
   </div>
   <label>Department<input value={form.department} onChange={e=>setForm(v=>({...v,department:e.target.value}))} required/></label>
   <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'center'}}>
    <button className="auth-submit" disabled={busy}>{busy?'Saving…':editing?'Save course changes':'Add course to catalogue'}</button>
    {editing&&<button type="button" onClick={resetForm}>Cancel edit</button>}
   </div>
  </form>
  {message&&<p className="profile-message" role="status">{message}</p>}
  {error&&<p className="profile-message" role="alert">{error}</p>}
  <div className="panelhead" style={{marginTop:28}}><div><small>COURSE DIRECTORY</small><h3>All departmental courses</h3></div><button type="button" onClick={load}>Refresh ↻</button></div>
  <div className="course-filters">
   <input className="search" placeholder="Search course code, title or department…" value={search} onChange={e=>setSearch(e.target.value)}/>
   <select value={levelFilter} onChange={e=>setLevelFilter(e.target.value)}><option>All levels</option>{levels.map(level=><option key={level}>{level}</option>)}</select>
   <select value={semesterFilter} onChange={e=>setSemesterFilter(e.target.value)}><option>All semesters</option>{semesters.map(semester=><option key={semester}>{semester}</option>)}</select>
  </div>
  {loading?<div className="course-state">Loading the course directory…</div>:error&&!courses.length?<div className="course-state course-error">{error}</div>:filtered.length===0?<div className="course-state">No courses match those filters.</div>:<div>
   <div className="course-count">{filtered.length} course{filtered.length===1?'':'s'} found</div>
   {grouped.map(group=><div key={group.level} style={{marginTop:22}}>
    <div className="staff-section-title"><b>{group.level}</b><small>{group.items.length} course{group.items.length===1?'':'s'}</small></div>
    <div className="resource-list">{group.items.map(course=><div className="resource-item" key={course.id} style={{alignItems:'center',gap:14}}>
     <div className="resource-icon">▤</div>
     <div className="resource-info" style={{minWidth:0,flex:1}}>
      <b>{course.course_code} — {course.course_title}</b>
      <small>{course.semester||'Semester not set'} · {course.credit_units===null||course.credit_units===undefined?'Units pending':`${course.credit_units} credit unit${course.credit_units===1?'':'s'}`} · {course.department||'Microbiology'}</small>
      <small>{resourceCounts[course.id]||0} uploaded resource{resourceCounts[course.id]===1?'':'s'} (including drafts)</small>
     </div>
     <button type="button" onClick={()=>startEdit(course)}>Edit</button>
    </div>)}</div>
   </div>)}
  </div>}
  <p className="fine">Courses are not deleted from this screen. This protects uploaded PDFs, student registrations, planner tasks and timetable entries linked to existing course records. Lecturer assignment will be added after its access model is designed and verified.</p>
 </section>;
}
