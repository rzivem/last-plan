import {exam,practice,readLevel,series} from './training/level.js?v=1';
import {Chess} from './vendor/chess.js';
import {selection,families} from './training/catalog.js?v=2';
import {trainer} from './training/trainer.js?v=2';
import {CAUSES} from './weaknesses.js?v=8';

const phaseNames={open:'Дебют',mid:'Миттельшпиль',end:'Эндшпиль'};
const themes={fork:'Вилка',pin:'Связка',skewer:'Сквозной удар',discoveredAttack:'Вскрытое нападение',doubleCheck:'Двойной шах',
 mate:'Матовая атака',mateIn1:'Мат в один',mateIn2:'Мат в два',mateIn3:'Мат в три',mateIn4:'Мат в четыре',mateIn5:'Мат в пять',
 hangingPiece:'Незащищённая фигура',trappedPiece:'Ловушка',sacrifice:'Жертва',deflection:'Отвлечение',attraction:'Завлечение',
 clearance:'Освобождение линии',intermezzo:'Промежуточный ход',interference:'Перекрытие',quietMove:'Тихий ход',defensiveMove:'Защита',
 promotion:'Превращение',underPromotion:'Превращение в другую фигуру',advancedPawn:'Проходная пешка',capturingDefender:'Устранение защитника',xRayAttack:'Рентген',exposedKing:'Открытый король',
  kingsideAttack:'Атака на королевском фланге',queensideAttack:'Атака на ферзевом фланге',zugzwang:'Цугцванг',
  attackingF2F7:'Удар по f2 / f7',enPassant:'Взятие на проходе',
 backRankMate:'Мат по последней горизонтали',smotheredMate:'Спёртый мат',equality:'Удержание равенства',combination:'Комбинация',
 development:'Развитие',center:'Центр',gambit:'Гамбит',openFile:'Открытая линия',trade:'Размен',kingActivity:'Активность короля',
 breakthrough:'Пешечный прорыв','16.2':'Рокировка','12.5':'Подрыв центра','11.1':'Развитие','12.3':'Поддержка центра','12.1':'Занятие центра',
 '11.10':'Фианкетто','12.4':'Давление на центр','11.8':'Развитие с темпом','12.2':'Централизация','14.5':'Большая диагональ',
 '16.1':'Форточка','15.2':'Полуоткрытая линия','14.11':'Открытая линия','11.6':'Связь ладей','14.12':'Вторжение ладьи',
 '19.4':'Продвижение проходной','19.12':'Ладья позади проходной','15.3':'Сдвоение ладей','19.1':'Активность короля','19.10':'Оппозиция','14.3':'Форпост'};
const fmt=ms=>{const s=Math.floor(Math.max(0,ms)/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
export function filtersFor(mode,group='all',level='all',phase='all',multi=false){
 if(mode==='exam')return {source:'lichess',kind:'tactic',level:'all',group:'all',phase:'all'};
 const filters={group,level:level==='all'?'all':Number(level),phase,multi};
 if(mode==='personal')filters.source='personal';
 else if(mode==='tactic')Object.assign(filters,{source:['lichess','book','reverse'],kind:'tactic'});
 else if(mode==='strategy')Object.assign(filters,{source:['personal','game','book'],kind:'strategy'});
 else if(mode==='reverse')filters.source='reverse';
 else filters.source=['personal','game','book','lichess','reverse'];
 return filters;
}
export function readStats(storage,key){
 try{const x=JSON.parse(storage.getItem(key)||'{}');
  return Object.fromEntries(['total','correct','time'].map(k=>[k,Number.isFinite(x[k])&&x[k]>=0?x[k]:0]));
 }catch{return {total:0,correct:0,time:0}}
}
export function recordStats(stats,status,ms){
 return {total:stats.total+1,correct:stats.correct+Number(status==='best'||status==='alternative'),
 time:stats.time+((status==='best'||status==='alternative')?Math.max(0,ms):0)};
}
export function createTrainer({$,show,Chessground,evaluate,cancel,back,getHide=()=>true,setHide=()=>{},select=selection,
 storage=globalThis.localStorage,doc=globalThis.document,win=globalThis.window}){
 let board,run,pool=[],revision=0,controller,snapshot,username='',active=false,timer,stats,key,recorded=false,solution,step=0;
 const mode=$('puzzleMode'),group=$('puzzleGroup'),level=$('puzzleLevel'),phase=$('puzzlePhase'),multi=$('puzzleMulti'),hide=$('puzzleHide');
 const feedback=$('puzzleFeedback'),promotion=$('puzzlePromotion');
 const buttons=(retry,reveal,next)=>{$('puzzleRetry').disabled=!retry;$('puzzleShow').disabled=!reveal;$('puzzleNext').disabled=!next};
 function message(text='',state='idle'){feedback.textContent=text;feedback.className='puzzle-'+state}
 function time(){ $('puzzleTime').textContent=fmt(run?.elapsed()||0)}
 function statsView(){
  const nodes=[['correct',stats.correct],['total',stats.total],['time',stats.correct?fmt(stats.time/stats.correct):'—']];
  $('puzzleStatsValues').replaceChildren(...nodes.map(([k,v])=>{
   const el=doc.createElement('div'),b=doc.createElement('b'),small=doc.createElement('small');b.textContent=v;
   small.textContent={correct:'Решено сразу',total:'Задач начато',time:'Среднее время'}[k];el.append(b,small);return el;
  }));
 }
 let assessment,rank,rankKey,chosen=0;
 function rankView(){
  $('rankValue').textContent=rank.rating?'Твой уровень · '+rank.rating+' из 10':'Уровень пока не определён';
  $('rankSeries').textContent=assessment?'':rank.ids.length?' · Серия '+rank.ids.length+' из '+series+' на ур. '+rank.level:
   chosen&&chosen>=rank.rating&&rank.rating<10?' · Для роста нужно '+series+' подряд':'';
 }
 function examTask(){
  run=trainer([assessment.current],{evaluate,hide:true});
  recorded=false;prompt();
 }
 function record(status){
  if(recorded||!run?.current)return;
  recorded=true;
  if(assessment){
   assessment.answer(status);
   if(assessment.done)rank={rating:assessment.rating,level:0,ids:[]};
   progress();
  }else rank=practice(rank,run.current,status,chosen);
  try{storage.setItem(rankKey,JSON.stringify(rank))}catch{}
  rankView();
  stats=recordStats(stats,status,run.elapsed());
  try{storage.setItem(key,JSON.stringify(stats))}catch{}
  statsView();
 }
 function resetVisual(){
  revision++;cancel();promotion.hidden=true;solution=null;$('puzzleSolution').hidden=true;
  message();board?.cancelMove();board?.setAutoShapes([]);time();
 }
 function progress(){
  if(assessment){
   const a=assessment;
   $('puzzleBar').hidden=true;
   $('puzzleCount').textContent=a.done?'Тест завершён · Твой уровень '+a.rating+' из 10':
    'Уровень '+run.current.level+' · Задача '+((a.number+3-(recorded?1:0))%4+1)+' из 4 · Ошибки '+a.errors+' из 3';
   if(a.done)$('puzzleNext').textContent='Пройти ещё раз';
   return;
  }
  $('puzzleCount').textContent=pool.length?'Решено в цикле '+run.solved+' из '+pool.length:'';
  $('puzzleBar').hidden=!pool.length;$('puzzleBar').max=pool.length||1;$('puzzleBar').value=run?.solved||0;
 }
 function meta(){
  const v=run?.view(),t=run?.current;
  const labels=v?.group?[families[v.group],phaseNames[v.phase],v.level?'Уровень '+v.level:'Из твоей партии',
   ...new Set([...(v.cause?[CAUSES[v.cause]?.[1]]:[]),...(v.tags||[]).map(k=>themes[k]).filter(Boolean)])].filter(Boolean):[];
  $('puzzleMeta').hidden=!labels.length;$('puzzleMeta').textContent=labels.join(' · ');
  $('puzzlePrompt').textContent=v? v.prompt+(v.group?' · '+(t.defense?'Найди защиту':t.kind==='strategy'?'Найди план':'Найди лучший ход'):''):'Нет подходящих задач';
 }
 function renderBoard(fen,enabled,lastMove){
  const v=run.view(),c=new Chess(fen),dests=new Map();
  if(enabled)for(const m of c.moves({verbose:true})){
   if(!dests.has(m.from))dests.set(m.from,[]);
   if(!dests.get(m.from).includes(m.to))dests.get(m.from).push(m.to);
  }
  const turn=c.turn()==='w'?'white':'black',id=revision;
  const config={draggable:{showGhost:false},fen:c.fen(),orientation:v.color,turnColor:turn,check:c.inCheck()?turn:false,
   lastMove:lastMove?[lastMove.slice(0,2),lastMove.slice(2,4)]:undefined,premovable:{enabled:false},
   movable:{color:enabled?v.color:undefined,free:false,dests,events:{after:(from,to)=>{
    if(!active||id!==revision||!enabled||run.view().busy||run.view().done)return;
    const moves=c.moves({verbose:true}).filter(m=>m.from===from&&m.to===to);
    if(moves.length===1)return submit(moves[0].lan);
    if(!moves.length)return draw();
    promotion.replaceChildren();promotion.hidden=false;buttons(false,false,false);
    renderBoard(c.fen(),false);message('Выбери фигуру для превращения.','pending');
    for(const m of moves){
     const b=doc.createElement('button');b.className='opt';b.textContent=({q:'Ферзь',r:'Ладья',b:'Слон',n:'Конь'})[m.promotion];
     b.onclick=()=>{if(id===revision)submit(m.lan)};promotion.append(b);
    }
   }}}};
  if(!board)board=Chessground($('puzzleBoard'),config);else board.set(config);
 }
 function draw(){
  const v=run?.view();if(!v)return;
  renderBoard(v.fen,!v.done&&!v.busy,v.history.at(-1));
 }
 function prompt(){
  progress();time();meta();const t=run.current;
  $('puzzleBoardWrap').hidden=$('puzzleBoard').hidden=!t;
  $('puzzleNext').textContent='Пропустить';
  if(!t){buttons(false,false,false);message('Измени режим или фильтры. Для личных задач нужны разобранные партии.');return}
  buttons(false,true,true);draw();run.setHidden(!!doc.hidden);run.ready();time();
 }
 async function rebuild(){
  const id=++revision;controller?.abort();controller=new AbortController();
  if(run?.current){run.setHidden(true);run.retry()}
  cancel();run=null;pool=[];solution=null;promotion.hidden=$('puzzleSolution').hidden=true;
  $('puzzleBoardWrap').hidden=$('puzzleBoard').hidden=true;$('puzzleMeta').hidden=true;
  $('puzzleCount').textContent='';$('puzzleBar').hidden=true;buttons(false,false,false);time();
  assessment=null;
  const testing=mode.value==='exam';
  $('puzzleFilters').hidden=testing;$('examInfo').hidden=!testing;
  if(mode.value==='personal')level.value='all';
  level.disabled=mode.value==='personal';
  chosen=testing?0:Number(level.value)||0;rankView();
  const f=filtersFor(mode.value,group.value,level.value,phase.value,multi.checked);
  $('puzzleFilterSummary').textContent=[f.group!=='all'?families[f.group]:'',f.level!=='all'?'Ур. '+f.level:'',f.phase!=='all'?phaseNames[f.phase]:'',f.multi?'Многоходовые':''].filter(Boolean).join(' · ');
  $('puzzlePrompt').textContent='Подбираю задачи…';message();
  try{
   const data=await select({snapshot,username,filters:f,signal:controller.signal});
   if(id!==revision||!active)return;
   pool=data.pool;
   if(testing){assessment=exam(pool);examTask();return}
   run=trainer(pool,{evaluate,priorities:data.priorities,hide:hide.checked});
   recorded=false;prompt();
  }catch(e){
   if(id!==revision||!active)return;
   $('puzzlePrompt').textContent='Не удалось загрузить задачи';message('Проверь соединение и нажми «Повторить».','wrong');
   $('puzzleNext').textContent='Повторить';buttons(false,false,true);
  }
 }
 async function submit(u){
  const id=++revision,current=run;promotion.hidden=true;
  renderBoard(current.view().fen,false);buttons(false,false,false);message('Проверяю ход…','pending');
  const answer=await current.submit(u);
  if(id!==revision||!active||run!==current)return;
  if(answer.status==='continue'){
   draw();message(answer.san+' · '+answer.answer+' · Продолжай','correct');buttons(!assessment,true,true);time();return;
  }
  if(['illegal','unverified','inactive'].includes(answer.status)){
   message(answer.status==='unverified'?'Нет достоверной оценки. Повтори ход.':'Повтори ход.','pending');
   draw();buttons(!assessment,true,true);return;
  }
  if(answer.status==='stale')return;
  record(answer.status);progress();meta();draw();time();
  const label={best:'Задача решена',alternative:'Задача решена другим способом',wrong:'Задача не решена. Попробуй ещё раз.'}[answer.status];
  message([answer.san,label,answer.note].filter(Boolean).join(' · '),answer.status==='wrong'?'wrong':'correct');
  $('puzzleNext').textContent=assessment?.done?'Пройти ещё раз':'Следующая задача';buttons(!assessment,true,true);
 }
 function showLine(){
  const r=solution?.routes[Number($('puzzleRoute').value)||0];if(!r)return;
  const c=new Chess(solution.fen);for(const u of r.moves.slice(0,step))c.move(u);
  renderBoard(c.fen(),false,r.moves[step-1]);
  $('puzzleLine').textContent=r.san.join(' ');
  const parts=[r.note];
  if(solution.played){
   try{const orig=new Chess(solution.fen),san=[orig.move(solution.played).san];
    for(const u of solution.punishment)san.push(orig.move(u).san);
    parts.push('Ошибка и её возможное опровержение — '+san.join(' '));
   }catch{}
  }
  $('puzzleNote').textContent=parts.filter(Boolean).join(' · ');
  $('puzzlePrev').disabled=step===0;$('puzzleForward').disabled=step>=r.moves.length;
 }
 for(const [k,v] of Object.entries({all:'Все группы',...families}))group.add(new Option(v,k));
 for(let k=1;k<=10;k++)level.add(new Option('Уровень '+k,String(k)));
 for(const node of [mode,group,level,phase,multi])node.onchange=rebuild;
 hide.onchange=()=>{setHide(hide.checked);run?.setHideTags(hide.checked);if(run)meta()};
 $('puzzleRetry').onclick=()=>{if(assessment||!run?.current)return;record(run.view().result?.status||'retry');resetVisual();run.retry();prompt();buttons(true,true,true)};
 $('puzzleNext').onclick=()=>{if(!run||assessment?.done)return rebuild();
  record(run.view()?.result?.status||'skipped');
  if(assessment?.done){run.reveal();draw();time();buttons(false,true,true);message('Тест завершён. Твой уровень — '+assessment.rating+' из 10.','solution');return}
  resetVisual();if(assessment)return examTask();
  run.next();recorded=false;prompt()};
 $('puzzleShow').onclick=()=>{
  if(!run?.current)return;revision++;cancel();promotion.hidden=true;solution=run.reveal();record(run.view().result?.status||'revealed');meta();time();
  $('puzzleSolution').hidden=false;const route=$('puzzleRoute');route.replaceChildren();
  solution.routes.forEach((r,i)=>route.add(new Option('Вариант '+(i+1)+' · '+r.san[0],String(i))));
  route.value='0';step=0;showLine();message('Решение','solution');buttons(!assessment,false,true);$('puzzleNext').textContent=assessment?.done?'Пройти ещё раз':'Следующая задача';
 };
 $('puzzleRoute').onchange=()=>{step=0;showLine()};
 $('puzzlePrev').onclick=()=>{if(step>0)step--;showLine()};
 $('puzzleForward').onclick=()=>{const r=solution?.routes[Number($('puzzleRoute').value)||0];if(r&&step<r.moves.length)step++;showLine()};
 function visibility(){run?.setHidden(!!doc.hidden);time()}
 function close(){
  if(!active)return;active=false;controller?.abort();revision++;clearInterval(timer);doc.removeEventListener('visibilitychange',visibility);
  if(run?.current){run.setHidden(true);run.retry()}
  cancel();run=null;board?.destroy();board=null;pool=[];
 }
 $('leavePuzzles').onclick=()=>{close();back()};
 return {close,async open(snap,nick){
  close();active=true;snapshot=snap;username=nick||'';key='last-plan-training-v1:'+username.trim().toLowerCase();
  rankKey=key+':level';rank=readLevel(storage,rankKey);
  stats=readStats(storage,key);statsView();hide.checked=getHide();show('puzzleScreen');win.scrollTo(0,0);
  doc.addEventListener('visibilitychange',visibility);timer=setInterval(time,250);
  await rebuild();
 }};
}

