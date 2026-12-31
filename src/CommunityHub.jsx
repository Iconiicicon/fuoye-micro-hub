import React, { useCallback, useEffect, useMemo, useState } from 'react';

const MEDIA_LIMIT = 25 * 1024 * 1024;
const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'];

function mediaUrl(supabase, path) {
  if (!path) return '';
  return path;
}

function CommunityHub({ supabase, session, profile, isAdmin, section = 'Campus Events', onNavigate }) {
  const [events, setEvents] = useState([]);
  const [updates, setUpdates] = useState([]);
  const [threads, setThreads] = useState([]);
  const [courses, setCourses] = useState([]);
  const [replies, setReplies] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [eventForm, setEventForm] = useState({ title: '', details: '', event_date: '', venue: '' });
  const [updateForm, setUpdateForm] = useState({ title: '', category: 'Campus update', area: '', details: '' });
  const [threadForm, setThreadForm] = useState({ title: '', body: '', course_id: '' });
  const [replyDrafts, setReplyDrafts] = useState({});
  const [mediaFile, setMediaFile] = useState(null);
  const [expandedThread, setExpandedThread] = useState(null);
  const [forumSearch, setForumSearch] = useState('');
  const [forumCourseFilter, setForumCourseFilter] = useState('all');
  const [coursePickerSearch, setCoursePickerSearch] = useState('');

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true); setError('');
    const [eventResult, updateResult, threadResult, courseResult] = await Promise.all([
      supabase.from('fuoye_campus_events').select('*').order('event_date', { ascending: true, nullsFirst: false }).limit(60),
      supabase.from('fuoye_local_updates').select('*').order('created_at', { ascending: false }).limit(60),
      supabase.from('fuoye_forum_threads').select('*').order('created_at', { ascending: false }).limit(60),
      supabase.from('fuoye_courses').select('id,course_code,course_title').order('course_code')
    ]);
    const failed = eventResult.error || updateResult.error || threadResult.error || courseResult.error;
    if (failed) setError(failed.message || 'Unable to load the community space.');
    const signRows = async (rows) => Promise.all((rows || []).map(async item => {
      if (!item.media_path) return item;
      const { data } = await supabase.storage.from('fuoye-community-media').createSignedUrl(item.media_path, 3600);
      return { ...item, media_url: data?.signedUrl || null };
    }));
    const [eventRows, updateRows] = await Promise.all([signRows(eventResult.data), signRows(updateResult.data)]);
    setEvents(eventRows); setUpdates(updateRows);
    setThreads(threadResult.data || []); setCourses(courseResult.data || []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => { load(); }, [load]);

  const uploadMedia = async (file) => {
    if (!file) return { path: null, type: null };
    if (!MEDIA_TYPES.includes(file.type)) throw new Error('Choose a JPG, PNG, WEBP, GIF, MP4 or WEBM file.');
    if (file.size > MEDIA_LIMIT) throw new Error('Media must be 25 MB or smaller.');
    const clean = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = session.user.id + '/' + crypto.randomUUID() + '-' + clean;
    const { error: uploadError } = await supabase.storage.from('fuoye-community-media').upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    return { path, type: file.type };
  };

  const submitEvent = async (e) => {
    e.preventDefault(); setBusy(true); setError(''); setMessage('');
    let uploadedPath = null;
    try {
      const media = await uploadMedia(mediaFile); uploadedPath = media.path;
      const { error: insertError } = await supabase.from('fuoye_campus_events').insert({
        title: eventForm.title.trim(), details: eventForm.details.trim(),
        event_date: eventForm.event_date ? new Date(eventForm.event_date).toISOString() : null,
        venue: eventForm.venue.trim() || null, media_path: media.path, media_type: media.type,
        created_by: session.user.id, status: 'pending'
      });
      if (insertError) throw insertError;
      setEventForm({ title: '', details: '', event_date: '', venue: '' }); setMediaFile(null);
      setMessage('Event submitted. It will appear to everyone after administrator approval.');
      await load();
    } catch (err) {
      if (uploadedPath) await supabase.storage.from('fuoye-community-media').remove([uploadedPath]);
      setError(err.message || 'Could not submit this event.');
    } finally { setBusy(false); }
  };

  const submitUpdate = async (e) => {
    e.preventDefault(); setBusy(true); setError(''); setMessage('');
    let uploadedPath = null;
    try {
      const media = await uploadMedia(mediaFile); uploadedPath = media.path;
      const { error: insertError } = await supabase.from('fuoye_local_updates').insert({
        title: updateForm.title.trim(), category: updateForm.category, area: updateForm.area.trim(),
        details: updateForm.details.trim(), media_path: media.path, media_type: media.type,
        created_by: session.user.id, status: 'pending'
      });
      if (insertError) throw insertError;
      setUpdateForm({ title: '', category: 'Campus update', area: '', details: '' }); setMediaFile(null);
      setMessage('Your update has been submitted for review. Please avoid sharing private addresses or sensitive personal information.');
      await load();
    } catch (err) {
      if (uploadedPath) await supabase.storage.from('fuoye-community-media').remove([uploadedPath]);
      setError(err.message || 'Could not submit this update.');
    } finally { setBusy(false); }
  };

  const submitThread = async (e) => {
    e.preventDefault(); setBusy(true); setError(''); setMessage('');
    const { error: insertError } = await supabase.from('fuoye_forum_threads').insert({
      title: threadForm.title.trim(), body: threadForm.body.trim(),
      course_id: threadForm.course_id || null, created_by: session.user.id
    });
    if (insertError) setError(insertError.message || 'Could not publish your discussion.');
    else { setThreadForm({ title: '', body: '', course_id: '' }); setMessage('Your discussion has been published.'); await load(); }
    setBusy(false);
  };

  const loadReplies = async (threadId) => {
    setExpandedThread(threadId);
    if (replies[threadId]) return;
    const { data, error: replyError } = await supabase.from('fuoye_forum_replies').select('*').eq('thread_id', threadId).order('created_at');
    if (replyError) setError(replyError.message);
    else setReplies(current => ({ ...current, [threadId]: data || [] }));
  };

  const submitReply = async (threadId) => {
    const body = (replyDrafts[threadId] || '').trim();
    if (!body) return;
    setBusy(true); setError('');
    const { data, error: replyError } = await supabase.from('fuoye_forum_replies')
      .insert({ thread_id: threadId, body, created_by: session.user.id }).select('*').single();
    if (replyError) setError(replyError.message || 'Could not add your reply.');
    else { setReplies(current => ({ ...current, [threadId]: [...(current[threadId] || []), data] })); setReplyDrafts(current => ({ ...current, [threadId]: '' })); }
    setBusy(false);
  };

  const moderate = async (table, id, status) => {
    setBusy(true); setError('');
    const { error: moderationError } = await supabase.from(table).update({ status }).eq('id', id);
    if (moderationError) setError(moderationError.message || 'Could not update this submission.');
    else { setMessage(status === 'published' ? 'Published successfully.' : 'Submission moved to rejected.'); await load(); }
    setBusy(false);
  };

  const courseMap = useMemo(() => new Map(courses.map(course => [course.id, course])), [courses]);
  const visibleEvents = events.filter(item => item.status === 'published' || item.created_by === session.user.id || isAdmin);
  const visibleUpdates = updates.filter(item => item.status === 'published' || item.created_by === session.user.id || isAdmin);
  const displayName = profile?.full_name || session.user.email || 'FUOYE member';
  const visibleForumThreads = useMemo(() => threads.filter(thread => {
    const course = courseMap.get(thread.course_id);
    const matchesCourse = forumCourseFilter === 'all' || (forumCourseFilter === 'general' ? !thread.course_id : thread.course_id === forumCourseFilter);
    const haystack = [thread.title, thread.body, course?.course_code, course?.course_title].filter(Boolean).join(' ').toLowerCase();
    return matchesCourse && haystack.includes(forumSearch.trim().toLowerCase());
  }), [threads, courseMap, forumCourseFilter, forumSearch]);
  const filteredCourseOptions = courses.filter(course => `${course.course_code} ${course.course_title}`.toLowerCase().includes(coursePickerSearch.trim().toLowerCase()));

  const renderMedia = (item) => item.media_path ? (
    item.media_type?.startsWith('video/') ?
      <video className="community-media" src={item.media_url || ''} controls preload="metadata" /> :
      <img className="community-media" src={mediaUrl(supabase, item.media_path)} alt="Community submission" loading="lazy" />
  ) : null;

  return <section className="panel page community-hub">
    <div className="panelhead"><div><small>FUOYE MICROBIOLOGY · CONNECT & LEARN</small><h3>{section}</h3></div><b className="tag">COMMUNITY SPACE</b></div>
    <p className="intro">A shared space for departmental activities, useful campus updates and course-based conversations. Be respectful, accurate and considerate of other students.</p>
    <div className="community-tabs" role="tablist" aria-label="Community sections">
      {['Campus Events', "What's Happening", 'Academic Forum'].map((tab, index) => <button type="button" key={tab} className={section === tab ? 'active' : ''} onClick={() => onNavigate?.(tab)}>{['▦','⌖','◎'][index]} {tab}</button>)}
    </div>
    {message && <p className="community-message" role="status">{message}</p>}
    {error && <p className="community-error" role="alert">{error}</p>}
    {loading ? <div className="course-state">Loading the community…</div> : <>
      {section === 'Campus Events' && <>
        <div className="community-intro-card"><div><small>DEPARTMENT LIFE</small><h4>What’s happening in Microbiology?</h4><p>Share seminars, departmental programmes, student activities and other events with the community.</p></div><span>✳</span></div>
        <form className="community-form" onSubmit={submitEvent}>
          <h4>Submit an event</h4><div className="community-form-grid">
            <label>Event title<input required maxLength="160" value={eventForm.title} onChange={e => setEventForm(v => ({ ...v, title: e.target.value }))} placeholder="e.g. Microbiology departmental seminar" /></label>
            <label>Event date & time<input type="datetime-local" value={eventForm.event_date} onChange={e => setEventForm(v => ({ ...v, event_date: e.target.value }))} /></label>
            <label>Venue<input maxLength="160" value={eventForm.venue} onChange={e => setEventForm(v => ({ ...v, venue: e.target.value }))} placeholder="e.g. Departmental lecture theatre" /></label>
            <label className="community-wide">Details<textarea required rows="3" maxLength="5000" value={eventForm.details} onChange={e => setEventForm(v => ({ ...v, details: e.target.value }))} placeholder="What should students know about this event?" /></label>
            <label className="community-wide">Photo or short video<input type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" onChange={e => setMediaFile(e.target.files?.[0] || null)} /><small>JPG, PNG, WEBP, GIF, MP4 or WEBM · Maximum 25 MB</small></label>
          </div><button className="auth-submit" disabled={busy}>{busy ? 'Submitting…' : 'Submit event for approval →'}</button>
        </form>
        <div className="community-section-heading"><div><small>EVENT BOARD</small><h4>Upcoming & shared events</h4></div><span>{visibleEvents.filter(item => item.status === 'published').length} published</span></div>
        {visibleEvents.length ? <div className="community-card-grid">{visibleEvents.map(item => <article className="community-card" key={item.id}>{renderMedia(item)}<div className="community-card-body"><div className="community-card-meta"><span>{item.status === 'published' ? 'PUBLISHED' : item.status.toUpperCase()}</span>{item.event_date && <time>{new Date(item.event_date).toLocaleString()}</time>}</div><h4>{item.title}</h4><p>{item.details}</p>{item.venue && <small>⌖ {item.venue}</small>}{isAdmin && item.status !== 'published' && <div className="community-actions"><button disabled={busy} onClick={() => moderate('fuoye_campus_events', item.id, 'published')}>Approve & publish</button><button disabled={busy} onClick={() => moderate('fuoye_campus_events', item.id, 'rejected')}>Reject</button></div>}</div></article>)}</div> : <div className="course-state">No events have been shared yet. Submit the first departmental event above.</div>}
      </>}
      {section === "What's Happening" && <>
        <div className="community-intro-card"><div><small>STUDENT-POWERED CAMPUS UPDATES</small><h4>Share what students should know.</h4><p>Report useful campus information, facilities updates, safety concerns or local happenings. Use a general area only; do not publish private addresses.</p></div><span>⌖</span></div>
        <form className="community-form" onSubmit={submitUpdate}>
          <h4>Share a local update</h4><div className="community-form-grid">
            <label>Update title<input required maxLength="160" value={updateForm.title} onChange={e => setUpdateForm(v => ({ ...v, title: e.target.value }))} placeholder="e.g. Water supply update near campus" /></label>
            <label>Category<select value={updateForm.category} onChange={e => setUpdateForm(v => ({ ...v, category: e.target.value }))}>{['Campus update','Facilities','Transport','Safety notice','Student opportunity','Other'].map(value => <option key={value}>{value}</option>)}</select></label>
            <label>General area<input required maxLength="100" value={updateForm.area} onChange={e => setUpdateForm(v => ({ ...v, area: e.target.value }))} placeholder="e.g. Oye town / campus gate" /></label>
            <label className="community-wide">Details<textarea required rows="3" maxLength="4000" value={updateForm.details} onChange={e => setUpdateForm(v => ({ ...v, details: e.target.value }))} placeholder="Describe what is happening and when it was observed…" /></label>
            <label className="community-wide">Photo or short video<input type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" onChange={e => setMediaFile(e.target.files?.[0] || null)} /><small>JPG, PNG, WEBP, GIF, MP4 or WEBM · Maximum 25 MB</small></label>
          </div><button className="auth-submit" disabled={busy}>{busy ? 'Submitting…' : 'Submit update for review →'}</button>
        </form>
        <div className="community-section-heading"><div><small>COMMUNITY FEED</small><h4>Recent local updates</h4></div><span>{visibleUpdates.filter(item => item.status === 'published').length} published</span></div>
        {visibleUpdates.length ? <div className="community-feed">{visibleUpdates.map(item => <article className="community-feed-item" key={item.id}>{renderMedia(item)}<div className="community-card-body"><div className="community-card-meta"><span>{item.category} · {item.status.toUpperCase()}</span><time>{new Date(item.created_at).toLocaleString()}</time></div><h4>{item.title}</h4><small>⌖ {item.area}</small><p>{item.details}</p>{isAdmin && item.status !== 'published' && <div className="community-actions"><button disabled={busy} onClick={() => moderate('fuoye_local_updates', item.id, 'published')}>Approve & publish</button><button disabled={busy} onClick={() => moderate('fuoye_local_updates', item.id, 'rejected')}>Reject</button></div>}</div></article>)}</div> : <div className="course-state">No local updates have been shared yet. Add a helpful update for other students.</div>}
      </>}
      {section === 'Academic Forum' && <>
        <div className="community-intro-card"><div><small>LEARN TOGETHER</small><h4>Ask. Explain. Understand.</h4><p>Start a course discussion, ask for clarification or share a tutorial. Keep posts constructive and academically focused.</p></div><span>◎</span></div>
        <form className="community-form" onSubmit={submitThread}>
          <h4>Start a discussion</h4><label>Discussion title<input required maxLength="180" value={threadForm.title} onChange={e => setThreadForm(v => ({ ...v, title: e.target.value }))} placeholder="e.g. Can someone explain bacterial growth phases?" /></label>
          <label>Find a course<input type="search" value={coursePickerSearch} onChange={e => setCoursePickerSearch(e.target.value)} placeholder="Search course code or title…" /></label>
          <label>Related course<select value={threadForm.course_id} onChange={e => setThreadForm(v => ({ ...v, course_id: e.target.value }))}><option value="">General microbiology discussion</option>{filteredCourseOptions.map(course => <option key={course.id} value={course.id}>{course.course_code} — {course.course_title}</option>)}</select><small>{filteredCourseOptions.length} matching courses</small></label>
          <label>Question or tutorial<textarea required rows="4" maxLength="6000" value={threadForm.body} onChange={e => setThreadForm(v => ({ ...v, body: e.target.value }))} placeholder="Write your question, explanation or tutorial here…" /></label>
          <button className="auth-submit" disabled={busy}>{busy ? 'Publishing…' : 'Publish discussion →'}</button>
        </form>
        <div className="forum-toolbar"><label className="forum-search"><span>⌕</span><input type="search" value={forumSearch} onChange={e => setForumSearch(e.target.value)} placeholder="Search discussions, topics or course codes…" aria-label="Search discussions" /></label><select value={forumCourseFilter} onChange={e => setForumCourseFilter(e.target.value)} aria-label="Filter discussions by course"><option value="all">All courses</option><option value="general">General discussions</option>{courses.map(course => <option key={course.id} value={course.id}>{course.course_code}</option>)}</select></div>
        <div className="community-section-heading"><div><small>STUDENT DISCUSSIONS</small><h4>Recent conversations</h4></div><span>{visibleForumThreads.length} of {threads.length} discussions</span></div>
        {visibleForumThreads.length ? <div className="community-feed">{visibleForumThreads.map(thread => <article className="forum-thread" key={thread.id}><div className="community-card-body"><div className="community-card-meta"><span>{courseMap.get(thread.course_id)?.course_code || 'GENERAL DISCUSSION'}</span><time>{new Date(thread.created_at).toLocaleString()}</time></div><h4>{thread.title}</h4><p>{thread.body}</p><button className="forum-replies-toggle" onClick={() => expandedThread === thread.id ? setExpandedThread(null) : loadReplies(thread.id)}>{expandedThread === thread.id ? 'Hide replies' : 'View / add replies'}</button>{expandedThread === thread.id && <div className="forum-replies">{(replies[thread.id] || []).map(reply => <div className="forum-reply" key={reply.id}><p>{reply.body}</p><small>{new Date(reply.created_at).toLocaleString()}</small></div>)}<div className="forum-reply-form"><textarea rows="2" value={replyDrafts[thread.id] || ''} onChange={e => setReplyDrafts(v => ({ ...v, [thread.id]: e.target.value }))} placeholder="Write a helpful reply…"/><button disabled={busy || !(replyDrafts[thread.id] || '').trim()} onClick={() => submitReply(thread.id)}>Reply</button></div></div>}</div></article>)}</div> : <div className="course-state">{threads.length ? 'No discussions match your search or course filter. Try clearing the filters.' : 'No discussions yet. Start the first course conversation.'}</div>}
      </>}
    </>}
    <p className="fine">Community submissions are moderated. Do not share private contact details, exact residential addresses, unverified accusations or emergency reports in place of contacting the appropriate authorities.</p>
  </section>;
}

export default CommunityHub;
