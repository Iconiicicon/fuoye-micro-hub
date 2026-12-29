import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabase';
import TimetableDocumentManager from './TimetableDocumentManager.jsx';

const emptyForm = { course_id: '', exam_date: '', start_time: '09:00', end_time: '12:00', venue: '', level: 'All Levels', academic_year: '2026/2027', semester: 'First Semester', notes: '' };
const levels = ['100 Level', '200 Level', '300 Level', '400 Level', '500 Level', 'Postgraduate'];

function formatDate(value) {
  if (!value) return 'Date to be confirmed';
  return new Date(value + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}
function formatTime(value) {
  if (!value) return '';
  return new Date('1970-01-01T' + value).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' });
}

export default function ExamTimetable({ profile, session }) {
  const isAdmin = profile?.role === 'department_admin';
  const [rows, setRows] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState('All Levels');
  const [semesterFilter, setSemesterFilter] = useState('All Semesters');
  const [yearFilter, setYearFilter] = useState('All Years');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const [examResult, courseResult] = await Promise.all([
      supabase.from('fuoye_exam_timetable')
        .select('id,course_id,exam_date,start_time,end_time,venue,level,academic_year,semester,notes,status,created_at,course:fuoye_courses(course_code,course_title)')
        .order('exam_date', { ascending: true })
        .order('start_time', { ascending: true }),
      isAdmin ? supabase.from('fuoye_courses').select('id,course_code,course_title,level,semester').order('course_code') : Promise.resolve({ data: [], error: null })
    ]);
    if (examResult.error) setError(examResult.error.message || 'Unable to load the examination timetable.');
    else setRows(examResult.data || []);
    if (courseResult.error) setError(courseResult.error.message || 'Unable to load the course catalogue.');
    else setCourses(courseResult.data || []);
    setLoading(false);
  }, [isAdmin]);

  useEffect(() => { load(); }, [load]);

  const filteredRows = useMemo(() => rows.filter(row => {
    const course = row.course || {};
    const haystack = [course.course_code, course.course_title, row.venue, row.notes, row.academic_year].join(' ').toLowerCase();
    return (levelFilter === 'All Levels' || row.level === levelFilter)
      && (semesterFilter === 'All Semesters' || row.semester === semesterFilter)
      && (yearFilter === 'All Years' || row.academic_year === yearFilter)
      && haystack.includes(search.trim().toLowerCase());
  }), [rows, levelFilter, semesterFilter, yearFilter, search]);

  const years = [...new Set(rows.map(row => row.academic_year))].sort().reverse();

  const beginEdit = row => {
    setEditingId(row.id);
    setForm({
      course_id: row.course_id,
      exam_date: row.exam_date,
      start_time: row.start_time?.slice(0, 5) || '09:00',
      end_time: row.end_time?.slice(0, 5) || '12:00',
      venue: row.venue || '',
      level: row.level || 'All Levels',
      academic_year: row.academic_year,
      semester: row.semester,
      notes: row.notes || ''
    });
    setFormOpen(true);
    setMessage('');
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setFormOpen(false);
  };

  const saveExam = async event => {
    event.preventDefault();
    if (!isAdmin || !session?.user?.id) return;
    setBusy(true); setError(''); setMessage('');
    const payload = {
      course_id: form.course_id,
      exam_date: form.exam_date,
      start_time: form.start_time,
      end_time: form.end_time,
      venue: form.venue.trim() || null,
      level: form.level === 'All Levels' ? null : form.level,
      academic_year: form.academic_year.trim(),
      semester: form.semester,
      notes: form.notes.trim() || null
    };
    const result = editingId
      ? await supabase.from('fuoye_exam_timetable').update(payload).eq('id', editingId)
      : await supabase.from('fuoye_exam_timetable').insert({ ...payload, created_by: session.user.id });
    if (result.error) setError(result.error.message || 'The examination could not be saved.');
    else { setMessage(editingId ? 'Examination details updated.' : 'Examination added as a draft. Publish it when it is ready for students.'); resetForm(); await load(); }
    setBusy(false);
  };

  const changeStatus = async row => {
    const next = row.status === 'published' ? 'draft' : 'published';
    const action = next === 'published' ? 'publish' : 'unpublish';
    if (!window.confirm(`Are you sure you want to ${action} this examination?`)) return;
    setBusy(true); setError(''); setMessage('');
    const { error: updateError } = await supabase.from('fuoye_exam_timetable').update({ status: next, updated_at: new Date().toISOString() }).eq('id', row.id);
    if (updateError) setError(updateError.message || 'Unable to update publication status.');
    else { setMessage(next === 'published' ? 'Examination published for students.' : 'Examination moved back to drafts.'); await load(); }
    setBusy(false);
  };

  const deleteExam = async row => {
    const course = row.course?.course_code || 'this examination';
    if (!window.confirm(`Permanently delete the timetable entry for ${course}?`)) return;
    setBusy(true); setError(''); setMessage('');
    const { error: deleteError } = await supabase.from('fuoye_exam_timetable').delete().eq('id', row.id);
    if (deleteError) setError(deleteError.message || 'Unable to delete this examination.');
    else { setMessage('Examination entry deleted.'); await load(); }
    setBusy(false);
  };

  return <section className="panel page exam-timetable">
    <div className="panelhead">
      <div><small>OFFICIAL EXAMINATION SCHEDULE</small><h3>Examination timetable</h3></div>
      <b className="tag">{isAdmin ? 'ADMIN CONTROL' : 'STUDENT VIEW'}</b>
    </div>
    <p className="intro">Access official lecture timetable documents and check examination dates, times, venues and course details. Only schedules published by the department appear to students.</p>
    <TimetableDocumentManager isAdmin={isAdmin} session={session}/>
    {isAdmin && <div className="exam-admin-bar"><div><b>Timetable management</b><small>New entries are saved as drafts until you publish them.</small></div><button type="button" className="add" onClick={() => { if (formOpen) resetForm(); else { setEditingId(null); setForm(emptyForm); setFormOpen(true); } }}>{formOpen ? 'Close form' : '+ Add examination'}</button></div>}
    {isAdmin && formOpen && <form className="profile-form exam-form" onSubmit={saveExam}>
      <h3>{editingId ? 'Edit examination' : 'Add an examination'}</h3>
      <label>Course<select required value={form.course_id} onChange={e => setForm(v => ({ ...v, course_id: e.target.value }))}><option value="">Select a course</option>{courses.map(course => <option key={course.id} value={course.id}>{course.course_code} — {course.course_title}</option>)}</select></label>
      <div className="course-filters">
        <label>Examination date<input required type="date" value={form.exam_date} onChange={e => setForm(v => ({ ...v, exam_date: e.target.value }))}/></label>
        <label>Start time<input required type="time" value={form.start_time} onChange={e => setForm(v => ({ ...v, start_time: e.target.value }))}/></label>
        <label>End time<input required type="time" min={form.start_time} value={form.end_time} onChange={e => setForm(v => ({ ...v, end_time: e.target.value }))}/></label>
      </div>
      <div className="course-filters">
        <label>Venue<input maxLength="180" value={form.venue} onChange={e => setForm(v => ({ ...v, venue: e.target.value }))} placeholder="e.g. New Lecture Theatre"/></label>
        <label>Level<select value={form.level} onChange={e => setForm(v => ({ ...v, level: e.target.value }))}><option>All Levels</option>{levels.map(level => <option key={level}>{level}</option>)}</select></label>
        <label>Academic year<input required pattern="[0-9]{4}/[0-9]{4}" title="Use the format 2026/2027" value={form.academic_year} onChange={e => setForm(v => ({ ...v, academic_year: e.target.value }))}/></label>
        <label>Semester<select value={form.semester} onChange={e => setForm(v => ({ ...v, semester: e.target.value }))}><option>First Semester</option><option>Second Semester</option></select></label>
      </div>
      <label>Additional instructions <span className="optional">(optional)</span><textarea rows="3" maxLength="1200" value={form.notes} onChange={e => setForm(v => ({ ...v, notes: e.target.value }))} placeholder="Bring your student ID, permitted materials, or other official instructions."/></label>
      <div className="exam-form-actions"><button className="auth-submit" disabled={busy || !courses.length}>{busy ? 'Saving…' : editingId ? 'Save changes' : 'Save as draft'}</button><button type="button" className="add" onClick={resetForm}>Cancel</button></div>
      {!courses.length && <small className="fine">No courses are available. Add courses in Course Management first.</small>}
    </form>}
    {message && <p className="profile-message" role="status">{message}</p>}
    {error && <p className="profile-message" role="alert">{error}</p>}
    <div className="course-filters exam-filters">
      <input className="search" placeholder="Search course, venue or instruction…" value={search} onChange={e => setSearch(e.target.value)}/>
      <select value={yearFilter} onChange={e => setYearFilter(e.target.value)}><option>All Years</option>{years.map(year => <option key={year}>{year}</option>)}</select>
      <select value={levelFilter} onChange={e => setLevelFilter(e.target.value)}><option>All Levels</option>{levels.map(level => <option key={level}>{level}</option>)}</select>
      <select value={semesterFilter} onChange={e => setSemesterFilter(e.target.value)}><option>All Semesters</option><option>First Semester</option><option>Second Semester</option></select>
    </div>
    <div className="exam-summary"><b>{filteredRows.length}</b><span> examination{filteredRows.length === 1 ? '' : 's'} {isAdmin ? 'in the timetable' : 'published'}</span>{isAdmin && <small>{rows.filter(row => row.status === 'draft').length} draft · {rows.filter(row => row.status === 'published').length} published</small>}</div>
    {loading ? <div className="course-state">Loading examination timetable…</div>
      : !filteredRows.length ? <div className="course-state"><div className="emptyicon">▦</div><b>{rows.length ? 'No examinations match these filters.' : 'No examination timetable published yet.'}</b><p>{isAdmin ? 'Add the official examination details above. Check the dates and venues before publishing.' : 'The department has not published an examination schedule yet. Please check again later.'}</p></div>
      : <div className="exam-list">{filteredRows.map(row => <article className="exam-card" key={row.id}>
        <div className="exam-date"><b>{new Date(row.exam_date + 'T00:00:00').getDate()}</b><span>{new Date(row.exam_date + 'T00:00:00').toLocaleDateString('en-GB', { month: 'short' })}</span></div>
        <div className="exam-details"><div className="exam-title-row"><b>{row.course?.course_code || 'Course'} — {row.course?.course_title || 'Course details unavailable'}</b>{isAdmin && <span className={row.status === 'published' ? 'published' : 'resource-pending'}>{row.status}</span>}</div>
          <div className="exam-meta"><span>◷ {formatTime(row.start_time)} – {formatTime(row.end_time)}</span><span>▦ {formatDate(row.exam_date)}</span><span>⌖ {row.venue || 'Venue to be announced'}</span></div>
          <small>{row.level || 'All Levels'} · {row.semester} · {row.academic_year}</small>
          {row.notes && <p>{row.notes}</p>}
          {isAdmin && <div className="exam-actions"><button type="button" disabled={busy} onClick={() => beginEdit(row)}>Edit</button><button type="button" disabled={busy} onClick={() => changeStatus(row)}>{row.status === 'published' ? 'Unpublish' : 'Publish'}</button><button type="button" disabled={busy} onClick={() => deleteExam(row)}>Delete</button></div>}
        </div>
      </article>)}</div>}
    <p className="fine">Use the latest published departmental notice as the final authority if a schedule is revised. The hub displays the timetable but does not independently verify examination arrangements.</p>
  </section>;
}
