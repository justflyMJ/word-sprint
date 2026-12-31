const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const words = [...new Map(require('./words.json').map(w => [w[0], w])).values()];
const dataDir = process.env.WORD_SPRINT_DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(path.join(dataDir, 'word-sprint.sqlite'));
db.exec(`
  PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS students(id INTEGER PRIMARY KEY, name TEXT NOT NULL, class TEXT NOT NULL, token TEXT UNIQUE NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, student INTEGER, week TEXT NOT NULL, mode TEXT NOT NULL, started INTEGER NOT NULL, questions TEXT NOT NULL, finished INTEGER);
  CREATE TABLE IF NOT EXISTS results(id INTEGER PRIMARY KEY, session TEXT UNIQUE NOT NULL, student INTEGER NOT NULL, week TEXT NOT NULL, mode TEXT NOT NULL, correct INTEGER NOT NULL, total INTEGER NOT NULL, seconds INTEGER NOT NULL, created INTEGER NOT NULL);
`);
function weekInfo(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = t => Number(parts.find(p => p.type === t).value);
  const day = new Date(Date.UTC(get('year'), get('month')-1, get('day')));
  const monday = new Date(day); monday.setUTCDate(day.getUTCDate() - (day.getUTCDay()+6)%7);
  const sunday = new Date(monday); sunday.setUTCDate(monday.getUTCDate()+6);
  const iso = d => d.toISOString().slice(0,10);
  const first = new Date(Date.UTC(monday.getUTCFullYear(),0,1));
  return { key: iso(monday), end: iso(sunday), number: Math.ceil(((monday-first)/86400000+((first.getUTCDay()+6)%7)+1)/7), today: iso(day) };
}
function shuffled(items, seed) {
  const a = [...items];
  let n = seed === undefined ? 0 : crypto.createHash('sha256').update(seed).digest().readUInt32LE(0);
  for (let i=a.length-1;i>0;i--) {
    n = (Math.imul(n,1664525)+1013904223) >>> 0;
    const j = seed === undefined ? crypto.randomInt(i+1) : n % (i+1);
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}
function tokenHash(s) { return crypto.createHash('sha256').update(s).digest('hex'); }
function student(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer /,'');
  return token ? db.prepare('SELECT id,name,class FROM students WHERE token=?').get(tokenHash(token)) : null;
}
function json(res, status, body) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(body));
}
async function body(req) {
  let s=''; for await (const chunk of req) { s+=chunk; if(s.length>20000) throw Error('too large'); }
  return s ? JSON.parse(s) : {};
}
function publicQuestion(q) { return { word:q.word, options:q.options }; }
async function api(req,res,url) {
  const me=student(req), week=weekInfo();
  if(req.method==='GET' && url.pathname==='/api/dashboard') {
    const rows=db.prepare(`SELECT r.*,s.name,s.class FROM results r JOIN students s ON s.id=r.student
      WHERE r.week=? AND r.mode='weekly' ORDER BY (r.correct*1.0/r.total) DESC,r.seconds ASC,r.created ASC`).all(week.key);
    const seen=new Set(); const ranking=[];
    for(const r of rows) if(!seen.has(r.student)) {
      seen.add(r.student); ranking.push({name:r.name,class:r.class,score:r.correct*10,correct:r.correct,total:r.total,seconds:r.seconds, isMe:r.student===me?.id});
    }
    const history=me ? db.prepare('SELECT id,week,mode,correct,total,seconds,created FROM results WHERE student=? ORDER BY created DESC LIMIT 100').all(me.id) : [];
    return json(res,200,{week,me:me||null,ranking,history,wordCount:words.length});
  }
  if(req.method==='GET' && url.pathname==='/api/words') return json(res,200,{words});
  if(req.method==='POST' && url.pathname==='/api/register') {
    const b=await body(req); const name=String(b.name||'').trim(); const cls=String(b.class||'').trim();
    if(!name || name.length>20 || !cls || cls.length>20) return json(res,400,{error:'請填寫姓名與班級，各限 20 字。'});
    const token=crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO students(name,class,token) VALUES(?,?,?)').run(name,cls,tokenHash(token));
    return json(res,200,{token});
  }
  if(req.method==='POST' && url.pathname==='/api/start') {
    if(!me) return json(res,401,{error:'請先建立學生身分。'});
    const b=await body(req); const mode=b.mode==='practice'?'practice':'weekly';
    const selected=shuffled(words,mode==='weekly'?'weekly:'+week.key:undefined).slice(0,mode==='weekly'?10:5);
    const questions=selected.map(([word,answer])=>({word,answer,options:shuffled([answer,...shuffled([...new Set(words.map(w=>w[1]))].filter(x=>x!==answer)).slice(0,3)])}));
    const id=crypto.randomUUID();
    db.prepare('INSERT INTO sessions(id,student,week,mode,started,questions) VALUES(?,?,?,?,?,?)').run(id,me.id,week.key,mode,Date.now(),JSON.stringify(questions));
    return json(res,200,{id,mode,questions:questions.map(publicQuestion)});
  }
  if(req.method==='POST' && url.pathname==='/api/finish') {
    if(!me) return json(res,401,{error:'請先建立學生身分。'});
    const b=await body(req); const s=db.prepare('SELECT * FROM sessions WHERE id=? AND student=?').get(String(b.id),me.id);
    if(!s || s.finished) return json(res,400,{error:'這次測驗已結束或不存在。'});
    const qs=JSON.parse(s.questions);
    if(!Array.isArray(b.answers) || b.answers.length!==qs.length) return json(res,400,{error:'請完成所有題目。'});
    const review=qs.map((q,i)=>({word:q.word,answer:q.answer,chosen:b.answers[i],correct:b.answers[i]===q.answer}));
    const correct=review.filter(q=>q.correct).length, seconds=Math.max(1,Math.round((Date.now()-s.started)/1000));
    db.exec('BEGIN IMMEDIATE');
    try {
      const updated=db.prepare('UPDATE sessions SET finished=? WHERE id=? AND finished IS NULL').run(Date.now(),s.id);
      if(!updated.changes) throw Error('already finished');
      db.prepare('INSERT INTO results(session,student,week,mode,correct,total,seconds,created) VALUES(?,?,?,?,?,?,?,?)').run(s.id,me.id,s.week,s.mode,correct,qs.length,seconds,Date.now());
      db.exec('COMMIT');
    } catch(e) { db.exec('ROLLBACK'); throw e; }
    return json(res,200,{correct,total:qs.length,seconds,review,mode:s.mode});
  }
  return json(res,404,{error:'找不到此功能。'});
}
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    if(url.pathname.startsWith('/api/')) return await api(req,res,url);
    const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(!/^[a-zA-Z0-9_.-]+$/.test(name)) {res.writeHead(404);return res.end();}
    const file=path.join(__dirname,'public',name);
    if(!fs.existsSync(file) || !fs.statSync(file).isFile()) {res.writeHead(404);return res.end();}
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff'});
    fs.createReadStream(file).pipe(res);
  } catch(e) { console.error(e); if(!res.headersSent) json(res,400,{error:'操作失敗，請稍後再試。'}); else res.end(); }
});
server.listen(Number(process.env.PORT||3000),process.env.HOST||'0.0.0.0',()=>console.log('Word Sprint: http://localhost:'+server.address().port));
