import React,{useCallback,useEffect,useState}from'react';
import { supabase } from './lib/supabase';

const blankForm={full_name:'',position_title:'',role_label:'',bio:'',photo_url:'',email:'',display_order:0};
export default function DepartmentLeadership({profile}){
 const isAdmin=profile?.role==='department_admin';
 const [people,setPeople]=useState([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [editor,setEditor]=useState(false);
 const [editing,setEditing]=useState(null);
 const [form,setForm]=useState(blankForm);
 const [saving,setSaving]=useState(false);

 const loadPeople=useCallback(async()=>{
  if(!supabase){setError('The leadership directory is not connected right now.');setLoading(false);return;}
  setLoading(true);setError('');
  const {data,error:loadError}=await supabase.from('fuoye_department_leadership').select('*').order('display_order',{ascending:true}).order('created_at',{ascending:true});
  if(loadError)setError(loadError.message||'Unable to load leadership profiles.');
  else setPeople(data||[]);
  setLoading(false);
 },[]);
 useEffect(()=>{loadPeople()},[loadPeople]);

 const startNew=()=>{setEditing(null);setForm({...blankForm,display_order:people.length+1});setMessage('');setEditor(true)};
 const startEdit=person=>{setEditing(person);setForm({full_name:person.full_name||'',position_title:person.position_title||'',role_label:person.role_label||'',bio:person.bio||'',photo_url:person.photo_url||'',email:person.email||'',display_order:person.display_order??0});setMessage('');setEditor(true)};
 const closeEditor=()=>{setEditor(false);setEditing(null);setForm(blankForm)};
 const save=async event=>{
  event.preventDefault();if(!isAdmin||!supabase)return;
  setSaving(true);setMessage('');
  const payload={...form,display_order:Number(form.display_order)||0,full_name:form.full_name.trim(),position_title:form.position_title.trim(),role_label:form.role_label.trim()||null,bio:form.bio.trim()||null,photo_url:form.photo_url.trim()||null,email:form.email.trim()||null,updated_at:new Date().toISOString()};
  const result=editing
   ? await supabase.from('fuoye_department_leadership').update(payload).eq('id',editing.id)
   : await supabase.from('fuoye_department_leadership').insert(payload);
  if(result.error){setMessage(result.error.message||'Could not save this profile.');setSaving(false);return;}
  await loadPeople();setSaving(false);setEditor(false);setEditing(null);setForm(blankForm);setMessage('Profile saved successfully.');
 };
 const toggleActive=async person=>{
  if(!isAdmin||!supabase)return;
  setMessage('');
  const {error:saveError}=await supabase.from('fuoye_department_leadership').update({is_active:!person.is_active,updated_at:new Date().toISOString()}).eq('id',person.id);
  if(saveError)setMessage(saveError.message||'Could not update this profile.');
  else{setMessage(person.is_active?'Profile archived.':'Profile restored.');await loadPeople();}
 };

 const visiblePeople=people.filter(person=>person.is_active);
 return <section className="panel page leadership-page">
  <div className="panelhead"><div><small>PEOPLE · DEPARTMENT OF MICROBIOLOGY</small><h3>Department Leadership</h3></div><b className="tag">LEADERSHIP</b></div>
  <div className="leadership-intro"><div><span>DEPARTMENTAL LEADERSHIP</span><h2>Guiding the science. Supporting the community.</h2><p>Meet the people entrusted with departmental leadership and coordination. Official names, positions, biographies and photographs can be updated by the Department Administrator.</p></div><div className="leadership-mark" aria-hidden="true"><b>FUOYE</b><span>MICROBIOLOGY</span><i>✳</i></div></div>
  {isAdmin&&<div className="leadership-adminbar"><div><b>Profile management</b><span>Changes are saved to the shared departmental database and appear for all signed-in users.</span></div><button type="button" onClick={startNew}>＋ Add leadership profile</button></div>}
  {message&&!editor&&<p className="leadership-message" role="status">{message}</p>}
  {error&&<div className="leadership-empty"><b>Unable to load profiles</b><p>{error}</p><button type="button" onClick={loadPeople}>Try again</button></div>}
  {loading?<div className="leadership-empty">Loading departmental leadership…</div>:!error&&visiblePeople.length===0?<div className="leadership-empty"><span>✳</span><b>Leadership profiles are being prepared.</b><p>Official leadership details will appear here once added by the Department Administrator.</p>{isAdmin&&<button type="button" onClick={startNew}>Add the first profile</button>}</div>:!error&&<div className="leadership-grid">{visiblePeople.map(person=><article className="leadership-card" key={person.id}>
   <div className="leadership-photo">{person.photo_url?<img src={person.photo_url} alt={person.full_name+' — official profile'} loading="lazy" referrerPolicy="no-referrer" onError={event=>{event.currentTarget.style.display='none';event.currentTarget.parentElement.classList.add('photo-missing')}}/>:<div className="leadership-photo-placeholder"><span>✳</span><small>OFFICIAL PHOTO</small><em>TO BE ADDED</em></div>}</div>
   <div className="leadership-card-copy"><small>{person.role_label||'DEPARTMENT LEADERSHIP'}</small><h4>{person.full_name}</h4><b>{person.position_title}</b>{person.bio&&<p>{person.bio}</p>}{person.email&&<a href={'mailto:'+person.email}>{person.email}</a>}
    {isAdmin&&<div className="leadership-card-actions"><button type="button" onClick={()=>startEdit(person)}>Edit profile</button><button type="button" className="archive" onClick={()=>toggleActive(person)}>Archive</button></div>}
   </div>
  </article>)}</div>}
  {isAdmin&&people.some(person=>!person.is_active)&&<div className="leadership-archived"><b>Archived profiles</b>{people.filter(person=>!person.is_active).map(person=><div key={person.id}><span>{person.full_name} · {person.position_title}</span><button type="button" onClick={()=>toggleActive(person)}>Restore</button><button type="button" onClick={()=>startEdit(person)}>Edit</button></div>)}</div>}
  {editor&&<div className="leadership-editor-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)closeEditor()}}><form className="leadership-editor" onSubmit={save}>
   <div className="leadership-editor-head"><div><small>DEPARTMENT ADMINISTRATION</small><h3>{editing?'Edit leadership profile':'Add leadership profile'}</h3></div><button type="button" aria-label="Close editor" onClick={closeEditor}>×</button></div>
   <label>Full name<input required maxLength="140" value={form.full_name} onChange={event=>setForm({...form,full_name:event.target.value})} placeholder="Enter the official full name"/></label>
   <label>Position / title<input required maxLength="140" value={form.position_title} onChange={event=>setForm({...form,position_title:event.target.value})} placeholder="e.g. Head of Department"/></label>
   <label>Leadership label<input maxLength="80" value={form.role_label} onChange={event=>setForm({...form,role_label:event.target.value})} placeholder="e.g. DEPARTMENT LEADERSHIP"/></label>
   <label>Short biography<textarea rows="4" maxLength="900" value={form.bio} onChange={event=>setForm({...form,bio:event.target.value})} placeholder="Add an approved departmental biography or responsibilities."/></label>
   <label>Official photograph URL<input type="url" value={form.photo_url} onChange={event=>setForm({...form,photo_url:event.target.value})} placeholder="https://…"/></label>
   <p className="leadership-form-note">Use an official image URL that the department is authorised to publish. The HOD photograph can be added later.</p>
   <label>Department email<input type="email" value={form.email} onChange={event=>setForm({...form,email:event.target.value})} placeholder="name@fuoye.edu.ng"/></label>
   <label>Display order<input type="number" min="0" step="1" value={form.display_order} onChange={event=>setForm({...form,display_order:event.target.value})}/></label>
   {message&&<p className="leadership-message" role="alert">{message}</p>}
   <div className="leadership-editor-actions"><button type="button" className="secondary" onClick={closeEditor}>Cancel</button><button type="submit" disabled={saving}>{saving?'Saving…':'Save profile'}</button></div>
  </form></div>}
  <p className="leadership-footnote">Profiles are published by the department administrator. Photographs and biographical details should be supplied or approved by the relevant staff member or the University.</p>
 </section>;
}
