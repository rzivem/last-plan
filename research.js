import {replay,emptyAnalysis,appendScore,finishGame,summary,exportStudy} from './research-core.js?v=1';
import {readyBook,stopEngine,releaseEngine,evaluate} from './research-engine.js?v=1';
import {openingCatalog} from './openings.js?v=3';
import {GROUPS} from './weaknesses.js?v=1.1';
import {sample,newStudy} from './research-sample.js?v=1';
const $=id=>document.getElementById(id),status=s=>$('status').textContent=s;
const result=req=>new Promise((ok,no)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error);});
let db,run,games=[],busy=false,halt=false,controller,lock,last=0,budget;
const active=()=>!halt;
function check(){if(halt)throw Error('Пауза');}
function save(game){
  return new Promise((ok,no)=>{
    const tx=db.transaction(['runs','games'],'readwrite');
    tx.oncomplete=ok;tx.onabort=()=>no(tx.error||Error('Ошибка сохранения'));
    tx.objectStore('runs').put(run);
    if(game)tx.objectStore('games').put({study:run.id,id:game.id,data:game});
  });
}
function controls(){
  $('history').disabled=$('start').disabled=busy;
  $('toggle').disabled=busy?halt:!run||games.length>=run.options.count;
  $('toggle').textContent=busy?'Пауза':$('toggle').disabled?'Готово':'Продолжить';
  $('download').disabled=!games.length;
}
function draw(){
  const o=run.options,n=games.length,s=summary(games);
  $('panel').hidden=false;
  $('info').textContent=o.label+' · '+n+' / '+o.count;
  $('counts').textContent='Игроков '+s.players+' · Архивов '+run.archives+' · Позиции '+(games.reduce((t,g)=>t+g.moves.length+1,0)+(run.work?.a.whiteCp.length||0));
  $('bar').max=o.count;$('bar').value=n;
  const box=$('stats');box.replaceChildren();
  function line(name,value){
    const row=document.createElement('div'),b=document.createElement('b');
    row.className='line';b.textContent=value;row.append(name,b);box.append(row);
  }
  if(n){
    line('Средняя точность',s.accuracy.toFixed(1)+'%');
    line('Ошибки обеих сторон',s.weaknesses.errors);
    if(s.weaknesses.totalWeight){
      const title=document.createElement('small');title.textContent='Доля общего веса ошибок';box.append(title);
      for(const [k,v] of Object.entries(s.weaknesses.groups).sort((a,b)=>b[1].weight-a[1].weight))
        if(v.weight)line(GROUPS[k],v.sharePercent.toFixed(1)+'%');
    }
  }
  controls();
}
function option(r){
  return new Option(new Date(r.started).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' · '+r.options.label,r.id);
}
async function select(){
  busy=true;controls();
  try{
    const id=$('history').value,tx=db.transaction(['runs','games']);
    const [r,rows]=await Promise.all([result(tx.objectStore('runs').get(id)),result(tx.objectStore('games').index('study').getAll(id))]);
    run=r;games=rows.map(row=>row.data);draw();
    status(games.length===run.options.count?'Исследование завершено.':'Пауза. Можно продолжить с сохранённого места.');
  }finally{busy=false;controls();}
}
async function request(path,label){
  check();
  if(budget--<=0)throw Error('Пауза после 100 запросов. Продолжи поиск или создай исследование с более широким фильтром.');
  if(run.retry>Date.now())throw Error('Лимит Chess.com. Продолжи после '+new Date(run.retry).toLocaleTimeString());
  status(label+' · запрос '+(run.requests+1));
  await new Promise(r=>setTimeout(r,Math.max(0,last+850-Date.now())));
  check();last=Date.now();run.requests++;
  controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),20000);
  try{
    const r=await fetch('https://api.chess.com/pub/'+path,{signal:controller.signal,credentials:'omit'});
    if(r.status===404||r.status===410)return {};
    if(r.status===429)run.retry=Date.now()+Math.max(60,Number(r.headers.get('Retry-After'))||60)*1000;
    if(!r.ok)throw Error('Chess.com · HTTP '+r.status+'. Попробуй продолжить позже.');
    return await r.json();
  }catch(e){
    if(e.name==='AbortError'||e instanceof TypeError)throw Error('Нет ответа от Chess.com. Проверь соединение и продолжи поиск.');
    throw e;
  }finally{clearTimeout(timer);controller=null;}
}
function pause(){
  if(!busy||!run)return;
  halt=true;controller?.abort();stopEngine();controls();status('Сохраняю…');
}
async function start(fresh){
  if(busy)return;
  busy=true;halt=false;budget=100;controls();
  $('error').textContent='';
  if(fresh){
    run=newStudy(fresh);games=[];$('history').prepend(option(run));$('history').value=run.id;
  }
  draw();status('Загружаю дебютную базу…');
  let message;
  try{
    await save();
    try{lock=await navigator.wakeLock?.request('screen');}catch{}
    const [catalog]=await Promise.all([openingCatalog(),readyBook()]);
    if(!catalog)throw Error('Не загрузился справочник дебютов.');
    while(games.length<run.options.count){
      check();
      if(!run.work){
        await sample(run,games,request,save);check();
        run.work={g:run.pending.shift(),a:emptyAnalysis()};await save();draw();
      }
      const {g,a}=run.work,fens=replay(g),title=g.players.map(p=>p.name).join(' — ');
      for(let i=a.whiteCp.length;i<fens.length;i++){
        check();status(title+' · Stockfish · '+(i+1)+' / '+fens.length);
        const r=await evaluate(fens[i],run.options.limits);check();
        appendScore(a,r,i);
        $('bar').value=games.length+a.whiteCp.length/fens.length;
        if(i%5===4)await save();
      }
      status(title+' · Проверяю ситуации и слабости…');
      const game=await finishGame(g,a,fens,catalog,active);check();
      if(!game)throw Error('Разбор не завершён.');
      const work=run.work;run.work=null;
      try{await save(game);}catch(e){run.work=work;throw e;}
      games.push(game);draw();
    }
    message='Исследование завершено.';
  }catch(e){message=halt?'Пауза. Можно продолжить.':e.message;}
  finally{
    releaseEngine();lock?.release().catch(()=>{});lock=null;
    try{await save();}catch{message='Не удалось сохранить прогресс. Скачай готовые партии до закрытия вкладки.';}
    busy=false;draw();status(message);
  }
}
$('form').onsubmit=e=>{
  e.preventDefault();
  const [lo,hi]=$('band').value.split('–').map(Number),[mode,clock='']=$('clock').value.split(':');
  const [d,t]=$('depth').value.split(',').map(Number);
  const names=[...new Set($('names').value.toLowerCase().split(/[\s,;]+/).filter(Boolean))];
  if(names.some(n=>!(/^[a-z0-9_-]{2,50}$/.test(n)))){$('error').textContent='Проверь ники Chess.com.';return;}
  start({lo,hi,mode,clock,names,limits:{d,t},count:+$('count').value,cap:+$('cap').value,label:$('band').value+' · '+$('clock').selectedOptions[0].text});
  window.scrollTo(0,0);
};
$('toggle').onclick=()=>busy?pause():start();
$('history').onchange=select;
$('download').onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(exportStudy(run,games))],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='last-plan-'+run.started+'-'+games.length+'.json';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.addEventListener('pagehide',pause);
try{
  const req=indexedDB.open('last-plan-research',1);
  req.onupgradeneeded=()=>{
    req.result.createObjectStore('runs',{keyPath:'id'});
    req.result.createObjectStore('games',{keyPath:['study','id']}).createIndex('study','study');
  };
  db=await result(req);
  const runs=await result(db.transaction('runs').objectStore('runs').getAll());
  for(const r of runs.sort((a,b)=>b.started-a.started))$('history').append(option(r));
  if(runs.length)await select();
  $('start').disabled=false;$('error').textContent='';
}catch(e){$('error').textContent='Хранилище браузера недоступно. '+e.message;}
