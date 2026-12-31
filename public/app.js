const icons={
home:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
bolt:'<path d="M13 2L4 14h7l-1 8 10-13h-7z"/>',
trophy:'<path d="M8 3h8v6a4 4 0 0 1-8 0zM8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4M12 13v5m-5 3h10m-8-3h6"/>',
book:'<path d="M12 6c-3-3-7-3-10-2v14c4-1 7 0 10 3 3-3 6-4 10-3V4c-3-1-7-1-10 2zm0 0v15"/>',
history:'<path d="M3 12a9 9 0 1 0 3-7L3 8m0-5v5h5m4-2v6l4 2"/>',
calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>'
};
const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+(icons[n]||'')+'</svg>';
const navItems=[['home','挑戰總覽','home'],['weekly','每週挑戰','bolt'],['ranking','排行榜','trophy'],['words','單字庫','book'],['history','我的紀錄','history']];
const colors=[['#e9dfff','#6641ba'],['#ffe4ce','#9c572d'],['#d8f1e6','#247450'],['#dceaff','#3566a5'],['#fce0e9','#a74769']];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let token=localStorage.getItem('wordSprintToken')||'',data=null,page='home',quiz=null,pending=null,allWords=null;
const $=s=>document.querySelector(s);
async function api(path,body){
 const scriptUrl=window.WORD_SPRINT_CONFIG?.scriptUrl;
 if(scriptUrl){
  const r=await fetch(scriptUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:path,token,...(body||{})})});
  const result=await r.json();if(result.error)throw Error(result.error);return result;
 }
 if(location.hostname.endsWith('github.io'))return previewApi(path,body||{},token);
 const r=await fetch('/api/'+path,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 const result=await r.json();if(!r.ok)throw Error(result.error||'連線失敗');return result;
}
function toast(msg){const el=$('#toast');el.textContent=msg;el.style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.style.display='none',3000)}
function avatar(name,i=0){const [bg,fg]=colors[i%colors.length];return '<span class="avatar" style="background:'+bg+';color:'+fg+'">'+esc([...name][0]||'學')+'</span>'}
function dateText(s){const [y,m,d]=s.split('-');return Number(m)+'/'+Number(d)}
function renderShell(){
 if(location.hostname.endsWith('github.io')&&!window.WORD_SPRINT_CONFIG?.scriptUrl&&!$('#preview-notice')){
  const notice=document.createElement('div');notice.id='preview-notice';notice.textContent='本機試用模式 · 成績僅保存在此瀏覽器，尚未同步至 Google 試算表。';
  notice.style.cssText='background:#fff1cb;color:#694a13;padding:10px 18px;font-size:14px;text-align:center';
  document.querySelector('main').prepend(notice);
 }
 $('#nav').innerHTML=navItems.map(([id,label,ic])=>'<button class="nav-item '+(page===id?'active':'')+'" data-page="'+id+'">'+icon(ic)+label+'</button>').join('');
 $('#crumb').textContent=navItems.find(n=>n[0]===page)?.[1]||'挑戰測驗';
 const me=data?.me;
 $('#profile').innerHTML=avatar(me?.name||'學',0)+'<span>'+esc(me?.name||'學生登入')+'</span><span class="chev">⌄</span>';
}
async function refresh(){data=await api('dashboard');if(token&&!data.me){token='';localStorage.removeItem('wordSprintToken')}renderShell()}
function section(title,ic,link=''){return '<div class="section-heading"><div class="section-title"><span class="symbol">'+icon(ic)+'</span><h2>'+title+'</h2></div>'+link+'</div>'}
const samples=[['林子晴','七年一班',100],['陳宇軒','八年二班',90],['王品妤','七年三班',90],['張承恩','八年一班',80],['李昀蓁','七年二班',70]];
function rankCard(limit=100){
 const demo=!data.ranking.length;
 const rows=demo?samples.map(([name,cls,score])=>({name,class:cls,score})):data.ranking;
 return '<div class="card">'+(demo?'<div class="sample-banner">示範排行榜 · 尚無本週成績</div>':'')+'<div class="rank-header"><span>名次</span><span>學生 / 班級</span><span>分數</span></div>'+
 rows.slice(0,limit).map((r,i)=>'<div class="rank-row"><span class="rank-num '+(['first','second','third'][i]||'')+'">'+String(i+1).padStart(2,'0')+'</span><div class="student-cell">'+avatar(r.name,i)+'<div><b>'+esc(r.name)+(r.isMe?' · 我':'')+'</b><small>'+esc(r.class)+'</small></div></div><div class="score">'+r.score+'<small>分</small></div></div>').join('')+'</div>'+
 (demo?'<p class="demo-note">目前顯示示範資料，完成本週挑戰後將顯示實際排名。</p>':'');
}
function hero(){return '<section class="hero"><div class="hero-copy"><span class="week-tag">本週開放中</span><h2>每週單字挑戰</h2><p>挑戰 10 道英文單字題，累積分數登上排行榜！</p><button class="primary" data-start="weekly">開始挑戰 '+icon('arrow')+'</button><span class="hero-meta">10 題 · 最高 100 分</span></div><img class="hero-art" src="./trophy.svg" alt=""></section>'}
function home(){
 const w=data.week,done=data.history.filter(r=>r.week===w.key&&r.mode==='weekly');
 return '<div class="intro"><div><div class="eyebrow">LEARNING DASHBOARD</div><h1>挑戰總覽</h1><p>準備好迎接這週的單字挑戰了嗎？</p></div><div class="date-chip">'+icon('calendar')+dateText(w.key)+' – '+dateText(w.end)+'</div></div>'+
 hero()+'<div class="dashboard-grid"><section>'+section('本週排行榜','trophy','<button class="text-link" data-page="ranking">查看全部 →</button>')+rankCard(5)+'</section>'+
 '<section>'+section('單字練習','book')+'<div class="card practice-card"><div class="practice-art" aria-hidden="true"><span class="flash back">B</span><span class="flash front">A</span></div><h3>自由練習</h3><p>每次 5 題，練習常見單字，為每週挑戰暖身。</p><button class="secondary" data-start="practice">開始練習 '+icon('arrow')+'</button></div>'+
 '<div class="progress-card"><b>✦　我的本週進度</b><p>'+(done.length?'已完成 '+done.length+' 次挑戰，最高 '+Math.max(...done.map(r=>r.correct*10))+' 分。':'尚未完成本週挑戰，開始挑戰來記錄成績吧。')+'</p></div></section></div>';
}
function header(title,desc,kicker){return '<div class="page-header"><div class="eyebrow">'+kicker+'</div><h1 class="page-title">'+title+'</h1><p class="subtext">'+desc+'</p></div>'}
async function render(){
 renderShell();const c=$('#content');
 if(page==='home')c.innerHTML=home();
 if(page==='weekly')c.innerHTML=header('每週挑戰','每週一更新題目，完成後可挑戰更高分。','WEEKLY CHALLENGE')+hero()+'<div class="progress-card"><b>挑戰規則</b><p>每次 10 題，每題 10 分。排行榜以本週最佳成績排序，同分時以作答時間較短者優先。</p></div>';
 if(page==='ranking')c.innerHTML=header('本週排行榜',dateText(data.week.key)+' – '+dateText(data.week.end)+' · 依最佳成績與作答時間排序','LEADERBOARD')+rankCard();
 if(page==='history'){
  const rows=data.history;
  c.innerHTML=header('我的紀錄','查看每一次練習與挑戰的成績。','MY ACTIVITY')+
  (!data.me?'<div class="card empty">請先建立學生身分以查看紀錄。<div class="actions" style="justify-content:center"><button class="primary" data-profile>學生登入</button></div></div>':
  !rows.length?'<div class="card empty">目前還沒有測驗紀錄。</div>':'<div class="card">'+rows.map(r=>'<div class="rank-row"><span class="rank-num first">'+(r.mode==='weekly'?'週':'練')+'</span><div class="student-cell"><div><b>'+(r.mode==='weekly'?'每週挑戰':'自由練習')+'</b><small>'+esc(new Date(r.created).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}))+' · '+r.seconds+' 秒</small></div></div><div class="score">'+r.correct+'/'+r.total+'</div></div>').join('')+'</div>');
 }
 if(page==='words'){
  if(!allWords){c.innerHTML='<div class="loading">正在載入單字庫…</div>';try{allWords=(await api('words')).words}catch(e){toast(e.message);return}if(page!=='words')return}
  c.innerHTML=header('單字庫','精選基礎英語字彙，可搜尋英文或中文。','WORD LIBRARY')+'<div class="toolbar"><input class="search" id="search" placeholder="搜尋單字或中文" aria-label="搜尋單字"><span class="subtext" id="count"></span></div><div class="word-grid" id="word-grid"></div><p class="demo-note">參考 <a href="https://www.ycps.hc.edu.tw/uploads/1750914105906VJJkfmZS.pdf" target="_blank" rel="noopener" style="text-decoration:underline">教育部國中小基本英語字彙 1200 字</a>，本站為精選題庫。</p>';
  const filter=()=>{const q=$('#search').value.trim().toLowerCase();const list=allWords.filter(w=>w.join(' ').toLowerCase().includes(q));$('#count').textContent=list.length+' 個單字';$('#word-grid').innerHTML=list.map(([en,zh])=>'<div class="word-card"><b>'+esc(en)+'</b><small>'+esc(zh)+'</small></div>').join('')};
  $('#search').addEventListener('input',filter);filter();
 }
}
function go(p){page=navItems.some(n=>n[0]===p)?p:'home';quiz=null;location.hash=page;render().catch(e=>toast(e.message));window.scrollTo(0,0)}
function openProfile(){
 const d=$('#dialog');
 d.innerHTML=data?.me?'<h2>學生身分</h2><p>'+esc(data.me.name)+' · '+esc(data.me.class)+'</p><p>身分保存在這個瀏覽器。更換裝置時，可使用下方復原碼登入。請妥善保管。</p><input readonly id="recovery" value="'+esc(token)+'" aria-label="身分復原碼"><div class="actions"><button class="secondary" data-signout>登出</button><button class="primary" data-close>完成</button></div>':
 '<h2>建立學生身分</h2><p>輸入姓名與班級，開始記錄挑戰成績。</p><form id="register"><label for="student-name">姓名或暱稱</label><input id="student-name" maxlength="20" required placeholder="例如：林子晴"><label for="student-class">班級</label><input id="student-class" maxlength="20" required placeholder="例如：七年一班"><div class="actions"><button type="button" class="secondary" data-close>取消</button><button class="primary" type="submit">建立身分</button></div></form><button class="text-link" data-recover style="margin-top:12px">使用復原碼登入</button>';
 d.showModal();
}
async function start(mode){
 if(!data.me){pending=mode;openProfile();return}
 try{quiz=await api('start',{mode});quiz.index=0;quiz.answers=[];page='quiz';renderShell();renderQuiz();window.scrollTo(0,0)}catch(e){toast(e.message)}
}
function renderQuiz(){
 const q=quiz.questions[quiz.index],n=quiz.index;
 $('#content').innerHTML='<div class="quiz">'+header(quiz.mode==='weekly'?'每週挑戰':'自由練習','選出英文單字對應的中文意思。','WORD QUIZ')+
 '<div class="card panel"><div class="quiz-top"><span>第 '+(n+1)+' / '+quiz.questions.length+' 題</span><span>選擇一個答案</span></div><div class="bar"><span style="width:'+((n+1)/quiz.questions.length*100)+'%"></span></div><div class="question-word">'+esc(q.word)+'</div><div class="options">'+q.options.map((o,i)=>'<button class="option" data-option="'+i+'">'+String.fromCharCode(65+i)+'.　'+esc(o)+'</button>').join('')+'</div><div class="actions"><button class="secondary" data-abandon>結束測驗</button><button class="primary" id="next" disabled>'+(n+1===quiz.questions.length?'送出成績':'下一題')+' '+icon('arrow')+'</button></div></div></div>';
 $('#next').style.opacity='.55';
}
async function next(){
 if(quiz.choice===undefined)return;
 quiz.answers.push(quiz.questions[quiz.index].options[quiz.choice]);
 if(quiz.index+1<quiz.questions.length){quiz.index++;delete quiz.choice;renderQuiz();return}
 $('#next').disabled=true;
 try{
  const result=await api('finish',{id:quiz.id,answers:quiz.answers});quiz=null;page='result';await refresh();
  $('#crumb').textContent='測驗結果';
  $('#content').innerHTML='<div class="quiz">'+header('測驗結果','成績已儲存。','QUIZ RESULTS')+'<div class="card panel"><div class="eyebrow">YOUR SCORE</div><div class="question-word">'+Math.round(result.correct/result.total*100)+' 分</div><p class="subtext">答對 '+result.correct+' / '+result.total+' 題 · 用時 '+result.seconds+' 秒</p><h3>答案回顧</h3>'+result.review.map(r=>'<div class="review-row"><b>'+esc(r.word)+'</b>　'+esc(r.answer)+'　<span class="'+(r.correct?'good':'bad')+'">'+(r.correct?'✓ 正確':'✕ 你的答案 '+esc(r.chosen))+'</span></div>').join('')+'<div class="actions"><button class="secondary" data-page="history">我的紀錄</button><button class="primary" data-page="home">回到總覽</button></div></div></div>';
 }catch(e){toast(e.message);if(quiz){quiz.answers.pop();$('#next').disabled=false}}
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.page){if(page==='quiz'){toast('請先結束目前測驗。');return}go(b.dataset.page)}
 else if(b.dataset.start)await start(b.dataset.start);
 else if(b.id==='profile'||b.hasAttribute('data-profile')){if(page==='quiz'){toast('請先結束目前測驗。');return}pending=null;openProfile()}
 else if(b.hasAttribute('data-close')){$('#dialog').close();pending=null}
 else if(b.hasAttribute('data-signout')){token='';localStorage.removeItem('wordSprintToken');$('#dialog').close();await refresh();go('home')}
 else if(b.hasAttribute('data-recover')){
  $('#dialog').innerHTML='<h2>復原學生身分</h2><p>輸入之前儲存的復原碼。</p><form id="recover"><label for="code">復原碼</label><input id="code" required><div class="actions"><button type="button" class="secondary" data-close>取消</button><button class="primary">登入</button></div></form>';
 }
 else if(b.dataset.option!==undefined&&quiz){
  quiz.choice=Number(b.dataset.option);document.querySelectorAll('.option').forEach(x=>x.classList.toggle('selected',x===b));$('#next').disabled=false;$('#next').style.opacity='1';
 }
 else if(b.id==='next'&&quiz)await next();
 else if(b.hasAttribute('data-abandon')){$('#dialog').innerHTML='<h2>結束測驗？</h2><p>這次未完成的答案將不會儲存。</p><div class="actions"><button class="secondary" data-close>繼續作答</button><button class="primary" data-confirm-abandon>結束測驗</button></div>';$('#dialog').showModal()}
 else if(b.hasAttribute('data-confirm-abandon')){$('#dialog').close();go('home')}
});
document.addEventListener('submit',async e=>{
 if(!['register','recover'].includes(e.target.id))return;e.preventDefault();
 try{
  if(e.target.id==='register'){const r=await api('register',{name:$('#student-name').value,class:$('#student-class').value});token=r.token}
  else{const candidate=$('#code').value.trim(),old=token;token=candidate;try{const check=await api('dashboard');if(!check.me)throw Error('復原碼無效。')}catch(err){token=old;throw err}}
  localStorage.setItem('wordSprintToken',token);await refresh();$('#dialog').close();const mode=pending;pending=null;
  if(mode)await start(mode);else{await render();toast('學生身分已登入')}
 }catch(err){toast(err.message)}
});
$('#dialog').addEventListener('cancel',()=>{pending=null});
window.addEventListener('hashchange',()=>{const p=location.hash.slice(1);if(page!=='quiz'&&p!==page&&navItems.some(n=>n[0]===p)){page=p;render().catch(e=>toast(e.message))}});
(async()=>{try{await refresh();const p=location.hash.slice(1);page=navItems.some(n=>n[0]===p)?p:'home';await render()}catch(e){
 console.error('Word Sprint startup:',e);
 $('#content').innerHTML='<div class="card empty">網站資料載入失敗。請重新載入最新版。<div class="actions" style="justify-content:center"><button class="primary" id="reload-site">重新載入</button></div></div>';
 $('#reload-site').onclick=()=>{const url=new URL(location.href);url.searchParams.set('refresh',Date.now());location.replace(url.href)};
}})();
