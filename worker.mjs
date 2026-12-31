import {assets, words} from './worker-assets.mjs';

const enc=new TextEncoder();
const uniqueWords=[...new Map(words.map(w=>[w[0],w])).values()];
let schemaReady;
const schema=[
 'CREATE TABLE IF NOT EXISTS students(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,class TEXT NOT NULL,token TEXT UNIQUE NOT NULL)',
 'CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,student INTEGER NOT NULL,week TEXT NOT NULL,mode TEXT NOT NULL,started INTEGER NOT NULL,questions TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS results(id INTEGER PRIMARY KEY AUTOINCREMENT,session TEXT UNIQUE NOT NULL,student INTEGER NOT NULL,week TEXT NOT NULL,mode TEXT NOT NULL,correct INTEGER NOT NULL,total INTEGER NOT NULL,seconds INTEGER NOT NULL,created INTEGER NOT NULL)',
 'CREATE INDEX IF NOT EXISTS results_week ON results(week,mode)',
 'CREATE INDEX IF NOT EXISTS results_student ON results(student,created)'
];
function ready(db){
 if(!schemaReady) schemaReady=db.batch(schema.map(s=>db.prepare(s))).catch(e=>{schemaReady=null;throw e});
 return schemaReady;
}
function response(status,value){return Response.json(value,{status,headers:{'Cache-Control':'no-store'}})}
function weekInfo(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const get=t=>Number(parts.find(p=>p.type===t).value);
 const day=new Date(Date.UTC(get('year'),get('month')-1,get('day')));
 const monday=new Date(day);monday.setUTCDate(day.getUTCDate()-(day.getUTCDay()+6)%7);
 const sunday=new Date(monday);sunday.setUTCDate(monday.getUTCDate()+6);
 const iso=d=>d.toISOString().slice(0,10);
 return {key:iso(monday),end:iso(sunday),today:iso(day)};
}
async function hash(s){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function shuffle(items,seed){
 const a=[...items];let n=0;
 if(seed!==undefined){const digest=await crypto.subtle.digest('SHA-256',enc.encode(seed));n=new DataView(digest).getUint32(0,true)}
 for(let i=a.length-1;i>0;i--){
  n=(Math.imul(n,1664525)+1013904223)>>>0;
  const j=seed===undefined?crypto.getRandomValues(new Uint32Array(1))[0]%(i+1):n%(i+1);
  [a[i],a[j]]=[a[j],a[i]];
 }
 return a;
}
async function readBody(req){
 const text=await req.text();if(text.length>20000)throw Error('Request too large');
 return text?JSON.parse(text):{};
}
async function api(req,env,url){
 const db=env.DB;if(!db)return response(503,{error:'資料庫尚未設定。'});
 await ready(db);
 const token=(req.headers.get('Authorization')||'').replace(/^Bearer /,'');
 const me=token?await db.prepare('SELECT id,name,class FROM students WHERE token=?').bind(await hash(token)).first():null;
 const week=weekInfo();
 if(req.method==='GET'&&url.pathname==='/api/dashboard'){
  const {results:rows}=await db.prepare("SELECT r.*,s.name,s.class FROM results r JOIN students s ON s.id=r.student WHERE r.week=? AND r.mode='weekly' ORDER BY (r.correct*1.0/r.total) DESC,r.seconds ASC,r.created ASC").bind(week.key).all();
  const seen=new Set(),ranking=[];
  for(const r of rows)if(!seen.has(r.student)){seen.add(r.student);ranking.push({name:r.name,class:r.class,score:r.correct*10,correct:r.correct,total:r.total,seconds:r.seconds,isMe:r.student===me?.id})}
  const history=me?(await db.prepare('SELECT id,week,mode,correct,total,seconds,created FROM results WHERE student=? ORDER BY created DESC LIMIT 100').bind(me.id).all()).results:[];
  return response(200,{week,me,ranking,history,wordCount:uniqueWords.length});
 }
 if(req.method==='GET'&&url.pathname==='/api/words')return response(200,{words:uniqueWords});
 if(req.method==='POST'&&url.pathname==='/api/register'){
  const b=await readBody(req),name=String(b.name||'').trim(),cls=String(b.class||'').trim();
  if(!name||name.length>20||!cls||cls.length>20)return response(400,{error:'請填寫姓名與班級，各限 20 字。'});
  const secret=[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');
  await db.prepare('INSERT INTO students(name,class,token) VALUES(?,?,?)').bind(name,cls,await hash(secret)).run();
  return response(200,{token:secret});
 }
 if(req.method==='POST'&&url.pathname==='/api/start'){
  if(!me)return response(401,{error:'請先建立學生身分。'});
  const b=await readBody(req),mode=b.mode==='practice'?'practice':'weekly';
  const selected=(await shuffle(uniqueWords,mode==='weekly'?'weekly:'+week.key:undefined)).slice(0,mode==='weekly'?10:5);
  const questions=[];
  for(const [word,answer] of selected){
   const distractors=(await shuffle([...new Set(uniqueWords.map(w=>w[1]))].filter(x=>x!==answer))).slice(0,3);
   questions.push({word,answer,options:await shuffle([answer,...distractors])});
  }
  const id=crypto.randomUUID();
  await db.prepare('INSERT INTO sessions(id,student,week,mode,started,questions) VALUES(?,?,?,?,?,?)').bind(id,me.id,week.key,mode,Date.now(),JSON.stringify(questions)).run();
  return response(200,{id,mode,questions:questions.map(({word,options})=>({word,options}))});
 }
 if(req.method==='POST'&&url.pathname==='/api/finish'){
  if(!me)return response(401,{error:'請先建立學生身分。'});
  const b=await readBody(req);
  const s=await db.prepare('SELECT * FROM sessions WHERE id=? AND student=?').bind(String(b.id),me.id).first();
  if(!s||await db.prepare('SELECT id FROM results WHERE session=?').bind(s.id).first())return response(400,{error:'這次測驗已結束或不存在。'});
  const qs=JSON.parse(s.questions);
  if(!Array.isArray(b.answers)||b.answers.length!==qs.length)return response(400,{error:'請完成所有題目。'});
  const review=qs.map((q,i)=>({word:q.word,answer:q.answer,chosen:b.answers[i],correct:b.answers[i]===q.answer}));
  const correct=review.filter(q=>q.correct).length,seconds=Math.max(1,Math.round((Date.now()-s.started)/1000));
  await db.prepare('INSERT INTO results(session,student,week,mode,correct,total,seconds,created) VALUES(?,?,?,?,?,?,?,?)').bind(s.id,me.id,s.week,s.mode,correct,qs.length,seconds,Date.now()).run();
  return response(200,{correct,total:qs.length,seconds,review,mode:s.mode});
 }
 return response(404,{error:'找不到此功能。'});
}
export default {
 async fetch(req,env){
  try{
   const url=new URL(req.url);
   if(url.pathname.startsWith('/api/'))return await api(req,env,url);
   const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
   if(!Object.hasOwn(assets,name))return new Response('Not found',{status:404});
   const type=name.endsWith('.html')?'text/html; charset=utf-8':name.endsWith('.css')?'text/css; charset=utf-8':name.endsWith('.js')?'text/javascript; charset=utf-8':'image/svg+xml';
   return new Response(assets[name],{headers:{'Content-Type':type,'X-Content-Type-Options':'nosniff'}});
  }catch(e){console.error(e);return response(400,{error:'操作失敗，請稍後再試。'})}
 }
};
