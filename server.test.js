const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const words=new Map(require('./words.json'));
test('weekly challenge, persistence and ranking',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'word-sprint-test-'));
 const child=spawn(process.execPath,[path.join(__dirname,'server.js')],{env:{...process.env,PORT:'0',HOST:'127.0.0.1',WORD_SPRINT_DATA_DIR:dir},stdio:['ignore','pipe','pipe']});
 try{
  const base=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Server startup timeout')),10000);
   child.stdout.on('data',b=>{const m=String(b).match(/http:\/\/localhost:(\d+)/);if(m){clearTimeout(timer);resolve('http://127.0.0.1:'+m[1])}});
   child.on('exit',code=>{clearTimeout(timer);reject(Error('Server exited '+code))});
  });
  async function call(route,body,token){
   const res=await fetch(base+'/api/'+route,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(5000)});
   return {status:res.status,...await res.json()};
  }
  assert.equal((await call('start',{mode:'weekly'})).status,401);
  const {token}=await call('register',{name:'測試學生',class:'七年一班'});
  assert.ok(token);
  const challenge=await call('start',{mode:'weekly'},token);
  assert.equal(challenge.questions.length,10);
  assert.ok(challenge.questions.every(q=>!('answer' in q)&&q.options.length===4));
  const answers=challenge.questions.map(q=>words.get(q.word));
  const result=await call('finish',{id:challenge.id,answers},token);
  assert.equal(result.correct,10);
  assert.equal((await call('finish',{id:challenge.id,answers},token)).status,400);
  const dashboard=await call('dashboard',undefined,token);
  assert.equal(dashboard.ranking[0].score,100);
  assert.equal(dashboard.history.length,1);
  assert.equal(dashboard.me.name,'測試學生');
  const practice=await call('start',{mode:'practice'},token);
  assert.equal(practice.questions.length,5);
  await call('finish',{id:practice.id,answers:practice.questions.map(q=>words.get(q.word))},token);
  const updated=await call('dashboard',undefined,token);
  assert.equal(updated.history.length,2);
  assert.equal(updated.ranking.length,1);
  assert.equal((await fetch(base+'/')).status,200);
 }finally{
  child.kill();
  await new Promise(resolve=>child.exitCode!==null?resolve():child.once('exit',resolve));
  fs.rmSync(dir,{recursive:true,force:true});
 }
});
