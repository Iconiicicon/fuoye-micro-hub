import React,{useMemo,useState}from'react';

const staff=[
{name:'Prof. Ruth Adefolakemi Oluwahenyinmi Gabriel-Ajobiewe',rank:'Professor · Head of Department',area:'Food and Industrial Microbiology',intro:'Her academic work centres on microbial bioprocessing of underutilised plants, food fermentation and the conversion of agricultural wastes into useful products.',hod:true},
{name:'Prof. Ayodele Oluwaseun Ajayi',rank:'Professor',area:'Medical and Public Health Microbiology',intro:'His research focuses on antimicrobial resistance, molecular epidemiology, bacterial genomics and the One Health approach to infectious disease surveillance.'},
{name:'Dr. Hafiz Awofe Akinyele',rank:'Reader / Associate Professor',area:'Industrial and Applied Microbiology',intro:'His work explores microbial enzymes, microbial physiology and the conversion of agricultural residues into biofuels, biochemicals and other useful products.'},
{name:'Dr. Stephen Kayode Ojo',rank:'Reader / Associate Professor',area:'Medical Microbiology',intro:'His research interests include antimicrobial resistance, genomic surveillance, phytotherapy and natural products.'},
{name:'Dr. Elizabeth Tomiwa Adesemoye',rank:'Academic Staff · Quality Assurance Faculty Representative',area:'Microbiology',intro:'She is listed in the university directory as the Faculty Quality Assurance representative for the Department of Microbiology.'},
{name:'Dr. Olatomiwa Olubunmi Ariyo',rank:'Lecturer I',area:'Food Microbiology and Nutraceuticals',intro:'Her research interests include edible mushrooms, functional foods, food safety, antimicrobial agents and nutraceuticals.'},
{name:'Dr. Cheryl Ifeanyichukwu Nwokeoma',rank:'Lecturer I · Postgraduate Studies Coordinator',area:'Environmental Microbiology',intro:'Her work focuses on microbial enzymes, fungi and the biodegradation of environmental wastes. She also coordinates postgraduate studies in the department.'},
{name:'Mr. Kamoru Tunde Aliu',rank:'Lecturer II',area:'Industrial and Applied Microbiology',intro:'His research interests include microbial biosynthesis, microbial genetics, enzyme technology, metabolic engineering and metabolomics.'},
{name:'Mrs. Ayoigbala Monioluwa Lawal',rank:'Lecturer II',area:'Microbiology',intro:'A member of the department’s academic staff, contributing to teaching and student learning in Microbiology.'},
{name:'Dr. Uchechukwu Chinwe Nebo',rank:'Lecturer II',area:'Environmental Microbiology',intro:'Her research explores microbial biofilms and enzymes for the bioremediation of petroleum hydrocarbon-contaminated environments.'},
{name:'Mr. Oladele John Awoniyi',rank:'Assistant Lecturer',area:'Environmental Microbiology and Molecular Biology',intro:'His research interests include microbial biotechnology, molecular biology and the bioremediation of environmental pollutants.'},
{name:'Miss Oluwanifemi Helen Ayeni',rank:'Assistant Lecturer',area:'Microbiology',intro:'A member of the department’s academic staff, supporting undergraduate teaching and learning in Microbiology.'},
{name:'Miss Ganiyat Adeola Babarinde',rank:'Assistant Lecturer',area:'Medical and Pharmaceutical Microbiology',intro:'Her research interests include antimicrobial resistance, pharmaceutical quality control and the diagnosis of infectious diseases.'},
{name:'Miss Precious Oluwadarasimi Debo-Ajagunna',rank:'Assistant Lecturer',area:'Medical Microbiology',intro:'Her work focuses on antimicrobial resistance, medicinal plant research and wound microbiology.'},
{name:'Mr. Kolapo Solomon Olawale',rank:'Assistant Lecturer',area:'Medical Microbiology · Mycology and Bacteriology',intro:'His research addresses bacterial and fungal pathogens, antimicrobial resistance, infection prevention and control.'},
{name:'Miss Cecilia Adebukola Adebayo',rank:'Graduate Assistant',area:'Medical Microbiology',intro:'A graduate assistant in the department with a first degree in Microbiology from Adekunle Ajasin University.'},
{name:'Prof. Olubukola M. Oyawoye',rank:'Professor · FUOYE',area:'Microbiology · departmental teaching appointment to confirm',intro:'FUOYE identifies Professor Olubukola M. Oyawoye as Director of the Directorate of Advancement Centre. Her inclusion here recognises the name supplied for the departmental directory; a current teaching appointment in Microbiology should be confirmed.',verification:'University role verified; current departmental teaching appointment not confirmed.'},
{name:'Dr. O. P. Odeleye',rank:'Doctorate title updated · academic rank to confirm',area:'Microbiology · specialisation to confirm',intro:'Included following the department update that Mr Odeleye has recently been awarded a doctorate. A FUOYE-affiliated Microbiology publication lists O. P. Odeleye as a co-author; the full name, award details and current rank still require confirmation.',verification:'Doctorate title supplied by department contact; full profile awaiting official confirmation.'},
{name:'Dr. F. C. Osamoka',rank:'Academic rank and appointment to confirm',area:'Microbiology · specialisation to confirm',intro:'Added to the directory follow-up list because the name was specifically identified as a departmental lecturer. A complete official staff profile has not yet been located.',verification:'Name supplied for inclusion; full name and current appointment awaiting verification.'},
{name:'Dr. Adeleye',rank:'Full name and appointment to confirm',area:'Specialisation to confirm',intro:'Added as a requested staff-directory lead. The full name and current departmental appointment have not yet been established, so no biography or academic rank beyond the title supplied is inferred.',verification:'Surname-only identification; needs disambiguation.'}
];

export default function DepartmentDirectory(){
 const [query,setQuery]=useState('');
 const [filter,setFilter]=useState('All staff');
 const filtered=useMemo(()=>staff.filter(person=>{
  const text=[person.name,person.rank,person.area,person.intro].join(' ').toLowerCase();
  const matches=text.includes(query.toLowerCase());
  const level=filter==='All staff'||(filter==='Professors'&&person.rank.toLowerCase().includes('professor'))||(filter==='Lecturers'&&/lecturer|graduate assistant/i.test(person.rank))||(filter==='Other roles'&&!/professor|lecturer|graduate assistant/i.test(person.rank));
  return matches&&level;
 }),[query,filter]);
 return <section className="panel page department-directory">
  <div className="panelhead"><div><small>PEOPLE OF THE DEPARTMENT</small><h3>Academic Staff Directory</h3></div><b className="tag">{staff.length} PROFILES</b></div>
  <p className="intro">Meet the academic staff of the Department of Microbiology, Federal University Oye-Ekiti. Names, positions and short academic introductions are presented without photographs.</p>
  <div className="directory-tools"><input aria-label="Search academic staff" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search by name, position or specialisation…"/><select aria-label="Filter staff" value={filter} onChange={e=>setFilter(e.target.value)}><option>All staff</option><option>Professors</option><option>Lecturers</option><option>Other roles</option></select></div>
  <div className="directory-grid">{filtered.map((person,index)=><article className={'staff-profile '+(person.hod?'hod-profile':'')} key={person.name}>
   <div className="staff-profile-top"><span className="staff-number">{String(index+1).padStart(2,'0')}</span>{person.hod&&<span className="hod-label">HEAD OF DEPARTMENT</span>}</div>
   <h4>{person.name}</h4><strong>{person.rank}</strong><span className="staff-area">{person.area}</span><p>{person.intro}</p>{person.verification&&<small className="fine" style={{display:'block',marginTop:10,borderTop:'1px solid #e7ece9',paddingTop:9}}>PROFILE CHECK: {person.verification}</small>}
  </article>)}</div>
  {filtered.length===0&&<div className="course-state">No staff profiles match your search.</div>}
  <p className="fine">Verified profiles and provisional name leads are deliberately distinguished. Provisional entries are included so the department can complete them; they must not be treated as confirmed staff appointments. Staff names and listed positions are based on FUOYE’s public academic staff directory. The HOD designation for Prof. Gabriel-Ajobiewe reflects the department update supplied for this hub. Some short introductions are summaries of published university profiles; where no detailed biography was available, the description is limited to her or his departmental role. Please notify the department administrator if a staff title or profile needs correction.</p>
  <div className="directory-sources"><a className="directory-source" href="https://fuoye.edu.ng/rt-department/department-of-microbiology/" target="_blank" rel="noreferrer">Department of Microbiology · FUOYE ↗</a><a className="directory-source" href="https://staff.fuoye.edu.ng/staff/department/microbiology" target="_blank" rel="noreferrer">FUOYE official staff directory ↗</a><a className="directory-source" href="https://staff.fuoye.edu.ng/public/staff_directory.php" target="_blank" rel="noreferrer">University-wide staff directory ↗</a></div>
 </section>
}
