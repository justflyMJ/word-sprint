// Run setup once from the spreadsheet-bound Apps Script editor.
const HEADERS = {
  Students: ['id','name','class','tokenHash'],
  Sessions: ['id','student','week','mode','started','questions','finished'],
  Results: ['session','student','week','mode','correct','total','seconds','created']
};
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('請從試算表開啟 Apps Script');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    Object.keys(HEADERS).forEach(k => tab_(ss,k));
    PropertiesService.getScriptProperties().setProperty('SHEET_ID',ss.getId());
  } finally { lock.releaseLock(); }
}
function tab_(ss,k) {
  const name = 'WordSprint_' + k;
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1,1,1,HEADERS[k].length).setValues([HEADERS[k]]);
    sh.setFrozenRows(1);
  } else {
    const head = sh.getRange(1,1,1,HEADERS[k].length).getValues()[0];
    if (JSON.stringify(head)!==JSON.stringify(HEADERS[k])) throw new Error('分頁欄位不符：'+name);
  }
  return sh;
}
function rows_(sh) {
  const n = sh.getLastRow();
  return n<2 ? [] : sh.getRange(2,1,n-1,sh.getLastColumn()).getValues();
}
function add_(sh,row) {
  sh.getRange(sh.getLastRow()+1,1,1,row.length).setValues([row]);
}
function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8);
}
function hex_(s) {
  return hash_(s).map(b => ('0'+(b & 255).toString(16)).slice(-2)).join('');
}
function uuid_() { return Utilities.getUuid(); }
function week_() {
  const today = Utilities.formatDate(new Date(),'Asia/Taipei','yyyy-MM-dd');
  const day = new Date(today+'T00:00:00Z');
  const mon = new Date(day.getTime()-((day.getUTCDay()+6)%7)*86400000);
  const iso = d => d.toISOString().slice(0,10);
  return {key:iso(mon),end:iso(new Date(mon.getTime()+6*86400000)),today:today};
}
function shuffle_(items,seed) {
  const a = items.slice();
  const h = hash_(seed === undefined ? uuid_() : seed);
  let n = ((h[0]&255)|((h[1]&255)<<8)|((h[2]&255)<<16)|((h[3]&255)<<24))>>>0;
  for(let i=a.length-1;i>0;i--) {
    n = (Math.imul(n,1664525)+1013904223)>>>0;
    const j=n%(i+1); const v=a[i]; a[i]=a[j]; a[j]=v;
  }
  return a;
}
function output_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function doGet() { return output_({service:'Word Sprint'}); }
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    if (!e || !e.postData || e.postData.contents.length>20000) throw new Error('請求格式錯誤。');
    const b = JSON.parse(e.postData.contents);
    lock.waitLock(20000);
    const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
    if (!id) throw new Error('請先執行 setup。');
    const ss = SpreadsheetApp.openById(id);
    const st = tab_(ss,'Students'), se = tab_(ss,'Sessions'), re = tab_(ss,'Results');
    const students = rows_(st);
    const me = typeof b.token==='string' && b.token ? students.find(r=>r[3]===hex_(b.token)) : null;
    const week = week_();
    if (b.action==='words') return output_({words:WORDS});
    if (b.action==='dashboard') {
      const results = rows_(re);
      const weekly = results.filter(r=>r[2]===week.key && r[3]==='weekly')
        .sort((a,b)=>b[4]-a[4] || a[6]-b[6] || a[7]-b[7]);
      const seen = new Set(), ranking = [];
      weekly.forEach(r=>{
        const s=students.find(x=>x[0]===r[1]);
        if(s && !seen.has(s[0])) {
          seen.add(s[0]); ranking.push({name:s[1],class:s[2],score:r[4]*10,correct:r[4],total:r[5],seconds:r[6],isMe:!!me && s[0]===me[0]});
        }
      });
      const history = me ? results.filter(r=>r[1]===me[0]).sort((a,b)=>b[7]-a[7]).slice(0,100)
        .map(r=>({week:r[2],mode:r[3],correct:r[4],total:r[5],seconds:r[6],created:r[7]})) : [];
      return output_({week,me:me?{id:me[0],name:me[1],class:me[2]}:null,ranking,history,wordCount:WORDS.length});
    }
    if (b.action==='register') {
      const name=String(b.name||'').trim(), cls=String(b.class||'').trim();
      if(!name || !cls || name.length>20 || cls.length>20 || /^[=+@-]/.test(name) || /^[=+@-]/.test(cls))
        throw new Error('請填寫有效的姓名或暱稱與班級，各限 20 字。');
      const token=uuid_()+uuid_();
      add_(st,[uuid_(),name,cls,hex_(token)]);
      return output_({token});
    }
    if (!me) throw new Error('請先建立學生身分。');
    if (b.action==='start') {
      const mode=b.mode==='practice'?'practice':'weekly';
      const selected=shuffle_(WORDS,mode==='weekly'?'weekly:'+week.key:undefined).slice(0,mode==='weekly'?10:5);
      const meanings=[...new Set(WORDS.map(w=>w[1]))];
      const qs=selected.map(([word,answer])=>({word,answer,options:shuffle_([answer,...shuffle_(meanings.filter(x=>x!==answer)).slice(0,3)])}));
      const sid=uuid_();
      add_(se,[sid,me[0],week.key,mode,Date.now(),JSON.stringify(qs),'']);
      return output_({id:sid,mode,questions:qs.map(q=>({word:q.word,options:q.options}))});
    }
    if (b.action==='finish') {
      const sessions=rows_(se), index=sessions.findIndex(r=>r[0]===b.id && r[1]===me[0]);
      if(index<0 || sessions[index][6] || rows_(re).some(r=>r[0]===b.id)) throw new Error('這次測驗已結束或不存在。');
      const s=sessions[index], qs=JSON.parse(s[5]);
      if(Date.now()-s[4]>7200000) throw new Error('測驗已逾時，請重新開始。');
      if(!Array.isArray(b.answers) || b.answers.length!==qs.length || qs.some((q,i)=>!q.options.includes(b.answers[i])))
        throw new Error('請完成所有題目。');
      const review=qs.map((q,i)=>({word:q.word,answer:q.answer,chosen:b.answers[i],correct:b.answers[i]===q.answer}));
      const correct=review.filter(q=>q.correct).length, seconds=Math.max(1,Math.round((Date.now()-s[4])/1000));
      add_(re,[s[0],me[0],s[2],s[3],correct,qs.length,seconds,Date.now()]);
      se.getRange(index+2,7).setValue(Date.now());
      return output_({correct,total:qs.length,seconds,review,mode:s[3]});
    }
    throw new Error('找不到此功能。');
  } catch(err) {
    return output_({error:err.message || '操作失敗，請稍後再試。'});
  } finally {
    if(lock.hasLock()) lock.releaseLock();
  }
}
