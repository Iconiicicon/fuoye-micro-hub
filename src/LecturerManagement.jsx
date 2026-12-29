import React,{useEffect,useState} from 'react';

export default function LecturerManagement({supabase}){
 const [people,setPeople]=useState([]);
 const [courses,setCourses]=useState([]);
 const [assignments,setAssignments]=useState([]);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [search,setSearch]=useState('');
 const [selected,setSelected]=useState({});

 const load=async()=>{
  setLoading(true);setError('');
  const [p,c,a]=await Promise.all([
   supabase.from('fuoye_profiles').select('id,full_name,email,role,department,created_at').in('role',['student','lecturer']).order('full_name'),
   supabase.from('fuoye_courses').select('id,course_code,course_title,level,semester').order('level').order('course_code'),
   supabase.from('fuoye_course_lecturers').select('id,course_id,lecturer_id,created_at')
  ]);
  const issue=p.error||c.error||a.error;
  if(issue){setError(issue.message||'Could not load lecturer management data.');}
  else{setPeople(p.data||[]);setCourses(c.data||[]);setAssignments(a.data||[]);}
  setLoading(false);
 };
 useEffect(()=>{load()},[supabase]);

 const changeRole=async(person,role)=>{
  if(role==='lecturer'&&!window.confirm('Promote '+person.full_name+' to lecturer? They will gain staff upload access only for courses assigned to them.'))return;
  if(role==='student'&&!window.confirm('Remove lecturer access from '+person.full_name+'? Their course assignments will also be removed.'))return;
  setBusy(true);setError('');setMessage('');
  const {error:rpcError}=await supabase.rpc('admin_set_fuoye_user_role',{target_user_id:person.id,new_role:role});
  if(rpcError){setError(rpcError.message||'Could not update this account role.');setBusy(false);return;}
  if(role==='student'){
   const {error:removeError}=await supabase.from('fuoye_course_lecturers').delete().eq('lecturer_id',person.id);
   if(removeError){setError('Role changed, but assignments could not be cleared: '+removeError.message);await load();setBusy(false);return;}
   setAssignments(rows=>rows.filter(row=>row.lecturer_id!==person.id));
  }
  setPeople(rows=>rows.map(row=>row.id===person.id?{...row,role}:row));
  setMessage(person.full_name+' is now '+role+'.');
  setBusy(false);
 };

 const assign=async person=>{
  const courseId=selected[person.id];
  if(!courseId)return;
  if(assignments.some(row=>row.lecturer_id===person.id&&row.course_id===courseId)){setError('This lecturer is already assigned to that course.');return;}
  setBusy(true);setError('');setMessage('');
  const {data,error:insertError}=await supabase.from('fuoye_course_lecturers').insert({lecturer_id:person.id,course_id:courseId}).select('id,course_id,lecturer_id,created_at').single();
  if(insertError)setError(insertError.message||'Could not assign this course.');
  else{setAssignments(rows=>[...rows,data]);setMessage('Course assigned to '+person.full_name+'.');setSelected(v=>({...v,[person.id]:''}));}
  setBusy(false);
 };
 const unassign=async assignment=>{
  const {error:deleteError}=await supabase.from('fuoye_course_lecturers').delete().eq('id',assignment.id);
  if(deleteError)setError(deleteError.message||'Could not remove this assignment.');
  else{setAssignments(rows=>rows.filter(row=>row.id!==assignment.id));setMessage('Course assignment removed.');}
 };
 const visible=people.filter(person=>[person.full_name,person.email,person.role].join(' ').toLowerCase().includes(search.toLowerCase()));
 const lecturers=people.filter(person=>person.role==='lecturer');
 const students=people.filter(person=>person.role==='student');
 return <section className="panel page">
  <div className="panelhead"><div><small>DEPARTMENT ADMINISTRATION</small><h3>Lecturer management</h3></div><b className="tag">ADMIN ONLY</b></div>
  <p className="intro">Manage staff access and assign lecturers to the courses they teach. A staff member must first create an account in FUOYE Micro Hub using their own email address; then promote that account here.</p>
  <div className="stats" style={{gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))'}}>
   <div className="stat"><small>LECTURERS</small><strong>{lecturers.length}</strong><span>Staff accounts</span></div>
   <div className="stat"><small>STUDENT ACCOUNTS</small><strong>{students.length}</strong><span>Eligible for promotion</span></div>
   <div className="stat"><small>COURSE ASSIGNMENTS</small><strong>{assignments.length}</strong><span>Active teaching links</span></div>
  </div>
  <div className="staff-section-title" style={{marginTop:24}}><b>How to onboard a lecturer</b><small>1. Ask the lecturer to create a normal account on the hub. 2. Find their account below. 3. Promote them to Lecturer. 4. Assign their courses.</small></div>
  <input className="search" placeholder="Search by staff name or email…" value={search} onChange={e=>setSearch(e.target.value)} style={{width:'100%',margin:'16px 0'}}/>
  {message&&<p className="profile-message" role="status">{message}</p>}
  {error&&<p className="profile-message" role="alert">{error}</p>}
  {loading?<div className="course-state">Loading staff directory…</div>:visible.length===0?<div className="course-state">No matching accounts found.</div>:<div className="resource-list">
   {visible.map(person=>{
    const own=assignments.filter(row=>row.lecturer_id===person.id);
    return <div key={person.id} className="resource-item" style={{display:'block',padding:16,marginBottom:12}}>
     <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',alignItems:'center'}}>
      <div className="resource-info"><b>{person.full_name}</b><small>{person.email}</small><small>{person.department||'Microbiology'} · {person.role==='lecturer'?'Lecturer':'Student account'}</small></div>
      <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}}>
       {person.role==='student'?<button type="button" disabled={busy} onClick={()=>changeRole(person,'lecturer')}>Promote to lecturer</button>:<button type="button" disabled={busy} onClick={()=>changeRole(person,'student')}>Remove lecturer access</button>}
      </div>
     </div>
     {person.role==='lecturer'&&<div style={{marginTop:14}}>
      <b>Assigned courses ({own.length})</b>
      {own.length>0?<div style={{display:'flex',gap:8,flexWrap:'wrap',margin:'8px 0'}}>{own.map(item=>{const course=courses.find(c=>c.id===item.course_id);return <span key={item.id} className="tag" style={{display:'inline-flex',gap:8,alignItems:'center',padding:'7px 10px'}}>{course?course.course_code+' — '+course.course_title:'Course'} <button type="button" disabled={busy} onClick={()=>unassign(item)} aria-label="Remove course assignment">×</button></span>})}</div>:<small className="fine">No courses assigned yet.</small>}
      <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:10}}>
       <select aria-label={'Select course for '+person.full_name} value={selected[person.id]||''} onChange={e=>setSelected(v=>({...v,[person.id]:e.target.value}))} style={{flex:'1 1 240px'}}>
        <option value="">Choose a course to assign</option>
        {courses.filter(course=>!own.some(row=>row.course_id===course.id)).map(course=><option key={course.id} value={course.id}>{course.course_code} — {course.course_title}</option>)}
       </select>
       <button type="button" disabled={busy||!selected[person.id]} onClick={()=>assign(person)}>Assign course</button>
      </div>
     </div>}
    </div>
   })}
  </div>}
  <p className="fine">Department administrator accounts are protected and cannot be changed here. Removing lecturer access also removes their course assignments; previously uploaded resources remain stored and published student materials are not deleted.</p>
 </section>;
}
