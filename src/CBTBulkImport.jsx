import React,{useState}from'react';
import * as pdfjsLib from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).toString();

const shuffle = a => [...a].sort(()=>Math.random()-.5);
function pageTextFromItems(items){
 const lines=[];
 let line='',lastY=null;
 for(const item of items){
  const value=(item.str||'').trim();
  if(!value)continue;
  const y=item.transform?.[5]??null;
  if(lastY!==null&&y!==null&&Math.abs(y-lastY)>2){
   if(line.trim())lines.push(line.trim());
   line='';
  }
  line+=(line?' ':'')+value;
  if(item.hasEOL){if(line.trim())lines.push(line.trim());line='';}
  lastY=y;
 }
 if(line.trim())lines.push(line.trim());
 return lines.join('\n');
}
const normalise = s => s.replace(/\r/g,'\n').replace(/[\t ]+/g,' ').replace(/\n{3,}/g,'\n\n').trim();
function parseQuestions(raw){
 const text=normalise(raw).replace(/([^\n])\s+([A-D])[.)]\s+/g,'$1\n$2) ');
 const starts=[...text.matchAll(/(?:^|\n)\s*(\d{1,3})[.)]\s+/g)];
 const out=[];
 for(let i=0;i<starts.length;i++){
  const start=starts[i].index+(starts[i][0].startsWith('\n')?1:0);
  const end=i+1<starts.length?starts[i+1].index:text.length;
  const block=text.slice(start,end).trim();
  const optMatches=[...block.matchAll(/(?:^|\n)\s*([A-D])[.)]\s*/g)];
  if(optMatches.length<2)continue;
  const qStart=block.search(/\s*[A-D][.)]\s*/);
  const question=block.slice(0,qStart).replace(/^\d{1,3}[.)]\s*/,'').trim();
  const options={};
  optMatches.forEach((m,j)=>{const a=m[1];const p=m.index+m[0].length;const e=j+1<optMatches.length?optMatches[j+1].index:block.length;options[a]=block.slice(p,e).trim().replace(/\s+/g,' ')});
  if(question&&Object.keys(options).length>=2)out.push({question,options:{A:options.A||'',B:options.B||'',C:options.C||'',D:options.D||''},correct:'',explanation:''});
 }
 return out;
}
export default function CBTBulkImport({supabase,session,courses,onImported}){
 const[file,setFile]=useState(null),[courseId,setCourseId]=useState(courses.find(c=>c.course_code==='MCB 401')?.id||courses[0]?.id||''),[busy,setBusy]=useState(false),[stage,setStage]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[items,setItems]=useState([]),[sourceText,setSourceText]=useState('');
 const update=(i,k,v)=>setItems(rows=>rows.map((q,n)=>n===i?{...q,[k]:v}:q));
 const extract=async()=>{
  if(!file||!courseId)return;setBusy(true);setError('');setNotice('');setItems([]);
  try{
   let text='';
   if(file.type==='application/pdf'||file.name.toLowerCase().endsWith('.pdf')){
    setStage('Reading PDF text…');
    const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;
    const pages=[];
    for(let p=1;p<=pdf.numPages;p++){
     setStage('Reading PDF page '+p+' of '+pdf.numPages+'…');
     const page=await pdf.getPage(p);const tc=await page.getTextContent();
     pages.push(pageTextFromItems(tc.items));
    }
    text=pages.join('\n');
    if(text.replace(/\s/g,'').length<80){
     setStage('Scanned PDF detected. Preparing OCR…');
     const worker=await createWorker('eng');
     try{
      const ocr=[];
      for(let p=1;p<=pdf.numPages;p++){
       setStage('Scanning PDF page '+p+' of '+pdf.numPages+'…');
       const page=await pdf.getPage(p),viewport=page.getViewport({scale:1.7});
       const canvas=document.createElement('canvas');canvas.width=viewport.width;canvas.height=viewport.height;
       await page.render({canvas,canvasContext:canvas.getContext('2d')}).promise;
       const result=await worker.recognize(canvas);ocr.push(result.data.text);canvas.width=canvas.height=0;
      }
      text=ocr.join('\n');
     }finally{await worker.terminate()}
    }
   }else{
    setStage('Reading image with OCR…');
    const worker=await createWorker('eng');
    try{const result=await worker.recognize(file);text=result.data.text}finally{await worker.terminate()}
   }
   setSourceText(text);
   const parsed=shuffle(parseQuestions(text));
   if(!parsed.length)throw new Error('No multiple-choice questions were detected. Try a clearer scan or a document with numbered questions and A–D options.');
   setItems(parsed);setNotice(parsed.length+' question(s) extracted. Review every question and set the correct answer before importing.');
  }catch(e){setError(e?.message||'Could not read this file.')}finally{setBusy(false);setStage('')}
 };
 const readyCount=items.filter(q=>q.correct&&q.question.trim()&&['A','B','C','D'].every(k=>Boolean(q.options[k]?.trim()))).length;
 const saveAll=async()=>{
  const ready=items.filter(q=>q.question.trim()&&['A','B','C','D'].every(k=>q.options[k]?.trim())&&q.correct);
  if(!ready.length){setError('Complete all four options and select the correct answer for at least one question.');return}
  setBusy(true);setError('');setNotice('');
  const rows=ready.map(q=>({course_id:courseId,question_text:q.question.trim(),options:['A','B','C','D'].map(k=>({value:k,label:q.options[k].trim()})),correct_option:q.correct,explanation:q.explanation.trim()||null,source_type:'admin',status:'published',created_by:session.user.id}));
  const {data,error}=await supabase.from('fuoye_cbt_questions').insert(rows).select('id');
  if(error)setError(error.message);else{setNotice((data?.length??rows.length)+' question(s) published to the course question bank.');setItems([]);setFile(null);onImported?.()}
  setBusy(false);
 };
 return <div className="cbt-form-wrap cbt-bulk-import">
  <div className="cbt-section-heading"><div><small>ADMIN · BULK QUESTION IMPORT</small><h4>Import a past-question paper</h4></div><span>PDF / IMAGE → CBT</span></div>
  <p className="cbt-muted">Upload a PDF or clear page images. The browser extracts text from digital PDFs and uses OCR for scanned PDFs or images, then separates numbered multiple-choice questions for your review.</p>
  <div className="cbt-import-controls">
   <label>Course<select value={courseId} onChange={e=>setCourseId(e.target.value)}>{courses.map(c=><option key={c.id} value={c.id}>{c.course_code} — {c.course_title}</option>)}</select></label>
   <label>Past-question file<input type="file" accept=".pdf,image/png,image/jpeg,image/webp" onChange={e=>{setFile(e.target.files?.[0]||null);setItems([]);setError('')}}/><small>PDF, JPG, PNG or WEBP · one document/image at a time</small></label>
   {file&&<div className="cbt-import-file"><b>{file.name}</b><span>{(file.size/1024/1024).toFixed(2)} MB</span></div>}
   <button className="cbt-primary" disabled={!file||busy} onClick={extract}>{busy?(stage||'Processing…'):'Extract questions from file →'}</button>
  </div>
  {error&&<div className="cbt-alert error">{error}</div>}{notice&&<div className="cbt-alert">{notice}</div>}
  {items.length>0&&<div className="cbt-import-review"><div className="cbt-section-heading"><div><small>REVIEW BEFORE PUBLISHING</small><h4>{items.length} extracted questions</h4></div><span>CHECK ANSWERS</span></div>
   <p className="cbt-muted">Extraction can misread scans or split questions incorrectly. Edit the text and options below. Select the verified correct answer for every question; nothing is published until you import.</p>
   {items.map((q,i)=><article className="cbt-import-question" key={i}><div className="cbt-import-qhead"><b>Question {i+1}</b><button type="button" onClick={()=>setItems(rows=>rows.filter((_,n)=>n!==i))}>Remove</button></div>
    <label>Question<textarea rows={2} value={q.question} onChange={e=>update(i,'question',e.target.value)}/></label>
    <div className="cbt-import-options">{['A','B','C','D'].map(k=><label key={k}>Option {k}<input value={q.options[k]} onChange={e=>update(i,'options',{...q.options,[k]:e.target.value})}/></label>)}</div>
    <div className="cbt-import-options"><label>Verified correct answer<select value={q.correct} onChange={e=>update(i,'correct',e.target.value)}><option value="">Select answer</option>{['A','B','C','D'].map(k=><option key={k} value={k}>Option {k}</option>)}</select></label><label>Explanation (optional)<input value={q.explanation} onChange={e=>update(i,'explanation',e.target.value)} placeholder="Why is this correct?"/></label></div>
   </article>)}
   <button className="cbt-primary" disabled={busy||!items.length} onClick={saveAll}>{busy ? 'Publishing…' : `Publish reviewed questions (${readyCount})`}</button>
  </div>}
  {sourceText&&<details className="cbt-raw-text"><summary>View extracted source text</summary><pre>{sourceText}</pre></details>}
 </div>
}
