// Browser-only preview used until the shared Apps Script endpoint is configured.
const previewWords = WORD_SPRINT_WORDS;
const previewKey = 'wordSprintPreviewData';
function previewWeek(){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const get=t=>Number(parts.find(p=>p.type===t).value);
 const day=new Date(Date.UTC(get('year'),get('month')-1,get('day')));
 const mon=new Date(day.getTime()-((day.getUTCDay()+6)%7)*86400000);
 const iso=d=>d.toISOString().slice(0,10);
 return {key:iso(mon),end:iso(new Date(mon.getTime()+6*86400000)),today:iso(day)};
}
function previewShuffle(items,seed){
 const a=items.slice();
 let n=seed===undefined?Math.floor(Math.random()*4294967296):[...seed].reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))>>>0,0);
 for(let i=a.length-1;i>0;i--){n=(Math.imul(n,1664525)+1013904223)>>>0;const j=n%(i+1);[a[i],a[j]]=[a[j],a[i]]}
 return a;
}
function previewApi(action,b={},token){
 const db=JSON.parse(localStorage.getItem(previewKey)||'{"students":[],"sessions":[],"results":[]}');
 const save=()=>localStorage.setItem(previewKey,JSON.stringify(db));
 const me=db.students.find(s=>s.token===token),week=previewWeek();
 if(action==='words')return {words:previewWords};
 if(action==='dashboard'){
  const best=new Map();
  db.results.filter(r=>r.week===week.key&&r.mode==='weekly').sort((a,b)=>b.correct-a.correct||a.seconds-b.seconds).forEach(r=>{if(!best.has(r.student))best.set(r.student,r)});
  const ranking=[...best.values()].map(r=>{const s=db.students.find(x=>x.id===r.student);return {name:s.name,class:s.class,score:r.correct*10,correct:r.correct,total:r.total,seconds:r.seconds,isMe:s===me}});
  return {week,me:me?{id:me.id,name:me.name,class:me.class}:null,ranking,history:me?db.results.filter(r=>r.student===me.id).slice().reverse():[],wordCount:previewWords.length};
 }
 if(action==='register'){
  const name=String(b.name||'').trim(),cls=String(b.class||'').trim();
  if(!name||!cls||name.length>20||cls.length>20)throw Error('請填寫姓名或暱稱與班級，各限 20 字。');
  const t=crypto.randomUUID();db.students.push({id:crypto.randomUUID(),name,class:cls,token:t});save();return {token:t};
 }
 if(!me)throw Error('請先建立學生身分。');
 if(action==='start'){
  const mode=b.mode==='practice'?'practice':'weekly';
  const qs=previewShuffle(previewWords,mode==='weekly'?'weekly:'+week.key:undefined).slice(0,mode==='weekly'?10:5)
   .map(([word,answer])=>({word,answer,options:previewShuffle([answer,...previewShuffle([...new Set(previewWords.map(w=>w[1]))].filter(x=>x!==answer)).slice(0,3)])}));
  const id=crypto.randomUUID();db.sessions.push({id,student:me.id,mode,week:week.key,started:Date.now(),qs});save();
  return {id,mode,questions:qs.map(q=>({word:q.word,options:q.options}))};
 }
 if(action==='finish'){
  const s=db.sessions.find(x=>x.id===b.id&&x.student===me.id);
  if(!s||s.finished||!Array.isArray(b.answers)||b.answers.length!==s.qs.length)throw Error('測驗不存在或尚未完成。');
  const review=s.qs.map((q,i)=>({word:q.word,answer:q.answer,chosen:b.answers[i],correct:q.answer===b.answers[i]}));
  const correct=review.filter(q=>q.correct).length,seconds=Math.max(1,Math.round((Date.now()-s.started)/1000));
  s.finished=true;db.results.push({student:me.id,week:s.week,mode:s.mode,correct,total:s.qs.length,seconds,created:Date.now()});save();
  return {correct,total:s.qs.length,seconds,review,mode:s.mode};
 }
 throw Error('找不到此功能。');
}
