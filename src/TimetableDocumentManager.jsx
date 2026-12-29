import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabase';

const BUCKET = 'fuoye-timetable-files';
const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MIME_BY_EXTENSION = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  txt: 'text/plain',
  csv: 'text/csv',
  rtf: 'application/rtf',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation'
};
const ACCEPTED = '.' + Object.keys(MIME_BY_EXTENSION).join(',.');
const initialForm = {
  title: '', document_type: 'lecture', academic_year: '2026/2027',
  semester: 'First Semester', level: 'All Levels', description: ''
};

function extensionOf(name = '') {
  return name.split('.').pop()?.toLowerCase() || '';
}
function prettySize(bytes = 0) {
  return bytes >= 1024 * 1024 ? (bytes / (1024 * 1024)).toFixed(1) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
}
function typeLabel(type) {
  return type === 'lecture' ? 'Lecture timetable' : 'Examination timetable';
}

export default function TimetableDocumentManager({ isAdmin, session }) {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [file, setFile] = useState(null);
  const [typeFilter, setTypeFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: loadError } = await supabase
      .from('fuoye_timetable_documents')
      .select('id,title,document_type,academic_year,semester,level,description,storage_path,original_file_name,mime_type,file_size,status,created_at')
      .order('created_at', { ascending: false });
    if (loadError) {
      setError(loadError.message || 'Unable to load timetable documents.');
      setDocuments([]);
    } else {
      const rows = await Promise.all((data || []).map(async row => {
        const { data: signed, error: signedError } = await supabase.storage.from(BUCKET).createSignedUrl(row.storage_path, 3600, { download: row.original_file_name });
        return { ...row, signedUrl: signed?.signedUrl || '', signedError: signedError?.message || '' };
      }));
      setDocuments(rows);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const years = useMemo(() => [...new Set(documents.map(row => row.academic_year))].sort().reverse(), [documents]);
  const visibleDocuments = useMemo(() => documents.filter(row =>
    (typeFilter === 'all' || row.document_type === typeFilter) &&
    (yearFilter === 'all' || row.academic_year === yearFilter)
  ), [documents, typeFilter, yearFilter]);

  const chooseFile = selected => {
    const next = selected?.target?.files?.[0] || null;
    setFile(next);
    if (next && !form.title.trim()) {
      setForm(current => ({ ...current, title: next.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') }));
    }
    setError('');
  };

  const uploadDocument = async event => {
    event.preventDefault();
    if (!isAdmin || !session?.user?.id || !file) return;
    const ext = extensionOf(file.name);
    const mime = MIME_BY_EXTENSION[ext];
    if (!mime) { setError('This file format is not supported. Choose PDF, Word, Excel, PowerPoint, an image, or a text document.'); return; }
    if (file.size > MAX_FILE_SIZE) { setError('The file is too large. The maximum size is 25 MB.'); return; }
    if (!form.title.trim()) { setError('Enter a title for this timetable.'); return; }

    setBusy(true); setError(''); setMessage('');
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = 'department/' + crypto.randomUUID() + '_' + safeName;
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, {
      contentType: mime,
      cacheControl: '3600',
      upsert: false
    });
    if (uploadError) {
      setError(uploadError.message || 'The timetable file could not be uploaded.');
      setBusy(false);
      return;
    }

    const payload = {
      title: form.title.trim(),
      document_type: form.document_type,
      academic_year: form.academic_year.trim(),
      semester: form.semester,
      level: form.level === 'All Levels' ? null : form.level,
      description: form.description.trim() || null,
      storage_path: path,
      original_file_name: file.name,
      mime_type: mime,
      file_size: file.size,
      status: 'draft',
      uploaded_by: session.user.id
    };
    const { error: insertError } = await supabase.from('fuoye_timetable_documents').insert(payload);
    if (insertError) {
      await supabase.storage.from(BUCKET).remove([path]);
      setError(insertError.message || 'The uploaded file could not be saved to the timetable library.');
    } else {
      setMessage('Timetable uploaded as a draft. Publish it when you are ready for students to see it.');
      setForm(initialForm);
      setFile(null);
      setFormOpen(false);
      const picker = document.getElementById('fuoye-timetable-file');
      if (picker) picker.value = '';
      await load();
    }
    setBusy(false);
  };

  const changeStatus = async row => {
    const next = row.status === 'published' ? 'draft' : 'published';
    const action = next === 'published' ? 'publish' : 'unpublish';
    if (!window.confirm('Are you sure you want to ' + action + ' "' + row.title + '"?')) return;
    setBusy(true); setError(''); setMessage('');
    const { error: updateError } = await supabase.from('fuoye_timetable_documents')
      .update({ status: next, updated_at: new Date().toISOString() }).eq('id', row.id);
    if (updateError) setError(updateError.message || 'Unable to update this timetable.');
    else { setMessage(next === 'published' ? 'Timetable published for students.' : 'Timetable moved back to drafts.'); await load(); }
    setBusy(false);
  };

  const deleteDocument = async row => {
    if (!window.confirm('Permanently delete "' + row.title + '" and its uploaded file?')) return;
    setBusy(true); setError(''); setMessage('');
    const { error: removeError } = await supabase.storage.from(BUCKET).remove([row.storage_path]);
    if (removeError) {
      setError(removeError.message || 'The file could not be removed.');
      setBusy(false);
      return;
    }
    const { error: deleteError } = await supabase.from('fuoye_timetable_documents').delete().eq('id', row.id);
    if (deleteError) setError(deleteError.message || 'The file was removed, but its timetable record could not be deleted. Please retry.');
    else { setMessage('Timetable document deleted.'); await load(); }
    setBusy(false);
  };

  return <section className="timetable-documents">
    <div className="panelhead">
      <div><small>DEPARTMENTAL DOCUMENT LIBRARY</small><h3>Timetable documents</h3></div>
      <b className="tag">{isAdmin ? 'ADMIN UPLOAD' : 'STUDENT ACCESS'}</b>
    </div>
    <p className="intro">Upload and access official lecture and examination timetable files. Students can download documents published by the department.</p>
    {isAdmin && <div className="exam-admin-bar">
      <div><b>Manage timetable files</b><small>PDF, Word, Excel, PowerPoint, images and text documents · Maximum 25 MB each.</small></div>
      <button type="button" className="add" onClick={() => { setFormOpen(open => !open); setError(''); }}>{formOpen ? 'Close upload' : '+ Upload timetable'}</button>
    </div>}
    {isAdmin && formOpen && <form className="profile-form exam-form" onSubmit={uploadDocument}>
      <h3>Upload a timetable document</h3>
      <label>Document title<input required maxLength="180" value={form.title} onChange={e => setForm(v => ({ ...v, title: e.target.value }))} placeholder="e.g. 400 Level First Semester Lecture Timetable"/></label>
      <div className="course-filters">
        <label>Timetable type<select value={form.document_type} onChange={e => setForm(v => ({ ...v, document_type: e.target.value }))}><option value="lecture">Lecture timetable</option><option value="examination">Examination timetable</option></select></label>
        <label>Academic year<input required pattern="[0-9]{4}/[0-9]{4}" title="Use the format 2026/2027" value={form.academic_year} onChange={e => setForm(v => ({ ...v, academic_year: e.target.value }))}/></label>
        <label>Semester<select value={form.semester} onChange={e => setForm(v => ({ ...v, semester: e.target.value }))}><option>First Semester</option><option>Second Semester</option></select></label>
        <label>Level<select value={form.level} onChange={e => setForm(v => ({ ...v, level: e.target.value }))}><option>All Levels</option>{['100 Level','200 Level','300 Level','400 Level','500 Level','Postgraduate'].map(level => <option key={level}>{level}</option>)}</select></label>
      </div>
      <label>Notes <span className="optional">(optional)</span><textarea rows="2" maxLength="1200" value={form.description} onChange={e => setForm(v => ({ ...v, description: e.target.value }))} placeholder="Add any important information for students."/></label>
      <label className="timetable-file-label">Choose file<input id="fuoye-timetable-file" required type="file" accept={ACCEPTED} onChange={chooseFile}/><small>Accepted: {Object.keys(MIME_BY_EXTENSION).map(ext => ext.toUpperCase()).join(', ')} · Up to 25 MB</small></label>
      {file && <p className="timetable-file-selected"><b>{file.name}</b><span>{prettySize(file.size)}</span></p>}
      <div className="exam-form-actions"><button className="auth-submit" disabled={busy || !file}>{busy ? 'Uploading…' : 'Upload as draft'}</button><button type="button" className="add" onClick={() => { setFormOpen(false); setFile(null); setForm(initialForm); }}>Cancel</button></div>
    </form>}
    {message && <p className="profile-message" role="status">{message}</p>}
    {error && <p className="profile-message" role="alert">{error}</p>}
    <div className="course-filters exam-filters">
      <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}><option value="all">All timetable types</option><option value="lecture">Lecture timetables</option><option value="examination">Examination timetables</option></select>
      <select value={yearFilter} onChange={e => setYearFilter(e.target.value)}><option value="all">All academic years</option>{years.map(year => <option key={year}>{year}</option>)}</select>
    </div>
    <div className="exam-summary"><b>{visibleDocuments.length}</b><span> timetable document{visibleDocuments.length === 1 ? '' : 's'}</span>{isAdmin && <small>{documents.filter(d => d.status === 'draft').length} draft · {documents.filter(d => d.status === 'published').length} published</small>}</div>
    {loading ? <div className="course-state">Loading timetable documents…</div>
      : !visibleDocuments.length ? <div className="course-state"><div className="emptyicon">▤</div><b>{documents.length ? 'No documents match these filters.' : 'No timetable documents uploaded yet.'}</b><p>{isAdmin ? 'Upload the official lecture timetable document above. It will remain a draft until you publish it.' : 'The department has not uploaded a timetable document yet. Please check again later.'}</p></div>
      : <div className="resource-list">{visibleDocuments.map(row => <article className="resource-item timetable-document-card" key={row.id}>
        <div className="resource-icon">{row.document_type === 'lecture' ? '▤' : '▦'}</div>
        <div className="resource-info"><b>{row.title}</b><small>{typeLabel(row.document_type)} · {row.academic_year} · {row.semester}{row.level ? ' · ' + row.level : ' · All Levels'}</small>{row.description && <p>{row.description}</p>}<small>{row.original_file_name} · {prettySize(row.file_size)} · {new Date(row.created_at).toLocaleDateString('en-GB')}</small></div>
        <div className="timetable-document-actions">
          {isAdmin && <span className={row.status === 'published' ? 'published' : 'resource-pending'}>{row.status}</span>}
          {row.signedUrl ? <a href={row.signedUrl} target="_blank" rel="noreferrer">Download ↓</a> : <span className="resource-pending">File unavailable</span>}
          {isAdmin && <><button type="button" disabled={busy} onClick={() => changeStatus(row)}>{row.status === 'published' ? 'Unpublish' : 'Publish'}</button><button type="button" disabled={busy} onClick={() => deleteDocument(row)}>Delete</button></>}
        </div>
      </article>)}</div>}
  </section>;
}
