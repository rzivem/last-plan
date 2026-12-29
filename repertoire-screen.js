import {positions,progress,queueFor,structures,update} from './repertoire-study.js?v=2';
import {openingCatalog,lookup,openingVariantLabel,openingStats} from './openings.js?v=4';
import {storage} from './repertoire-store.js?v=2';
import {key,turn,root,fresh,replay,add,reachable,readBackup,decode,category,character,inspect,session,targets,policyMove} from './repertoire.js?v=2';

const closer=()=>new Promise(r=>setTimeout(r,200));
const percent=x=>Number.isFinite(x)?+x.toFixed(1)+'%':'—';
const fraction=h=>percent(h.tested?100*h.hits/h.tested:null);
const cp=x=>!Number.isFinite(x)?'—':Math.abs(x)>90000?(x>0?'М':'−М')+Math.round((100000-Math.abs(x))/100):(x>0?'+':'')+(x/100).toFixed(2);
const side={white:'Белые',black:'Чёрные'};
const modes={learn:'Запоминание',test:'Проверка',practice:'Практика с ботом'};
const policies={strict:'Строго по записи',mixed:'Смешанная игра',free:'Свободная игра'};
const title=o=>o?[o.label,openingVariantLabel(o),o.eco].filter(Boolean).join(' · '):'Своя линия';
const san=(c,u)=>{const m=c.move(u);c.undo();return m.san};
const line=c=>c.history().map((m,i)=>(i%2?'':(1+i/2)+'. ')+m).join(' ');
const arrow=(u,w)=>({orig:u.slice(0,2),dest:u.slice(2,4),brush:'green',modifiers:{lineWidth:w}});
function el(parent,tag,text='',cls=''){
  const n=document.createElement(tag);n.className=cls;n.textContent=text;parent.append(n);return n;
}
const row=p=>el(p,'div','','row');
function safe(f){return async(...args)=>{try{await f(...args)}catch(e){alert(e.message)}}}
function btn(p,text,fn,cls='opt'){
  const n=el(p,'button',text,cls);n.onclick=safe(()=>fn());return n;
}
function select(p,items,value,fn,label){
  const n=el(p,'select');n.setAttribute('aria-label',label);
  for(const [k,v] of Object.entries(items))el(n,'option',v).value=k;
  n.value=value;n.onchange=safe(()=>fn(n.value));return n;
}
let connection,library;
async function catalog(names){
  if(library)return library;
  const r=await fetch('repertoire-lines.json?v=1');
  if(!r.ok||!names)throw Error('Каталог недоступен');
  const data=await r.json(),keys=Object.keys(names),lines=data.lines.split(' ');
  if(keys.length!==lines.length)throw Error('Обнови страницу для загрузки каталога');
  library=keys.map((k,i)=>{
    const o=lookup(names,k,lines[i].length/2);
    return {...o,k,structures:structures(k),code:lines[i],type:category(decode(lines[i].slice(0,4))),tag:character(o.name),
      text:title(o),search:(title(o)+' '+o.name+' '+character(o.name)).toLowerCase()};
  });
  return library;
}

export async function open({$,Chessground,games,stats,entry,bots,preferred,saveJson,cancel,back,bot,evaluate,accuracy}){
  const top=$('repTop'),body=$('repBody'),wrap=$('repWrap'),exit=$('repBack');
  let version=0,board,writing=false,dirty=false,showEngine=true;
  const active=v=>v===version&&$('rep').classList.contains('active');
  function clear(withBoard=false){
    $('rep').classList.remove?.('rootPage');
    version++;cancel();board?.setAutoShapes([]);board?.cancelMove();
    top.replaceChildren();body.replaceChildren();wrap.hidden=!withBoard;
    dirty=false;
    return version;
  }
  function guard(){
    return !writing&&(!dirty||confirm('Уйти без сохранения заметки?'));
  }
  function leave(){
    if(!guard())return;
    clear();board?.destroy();$('repBoard').replaceChildren();exit.onclick=null;back();
  }
  const initial=clear();exit.onclick=leave;exit.textContent='← Назад';
  el(body,'small','Загружаю репертуар…');
  const db=connection??=await storage();
  let books=await db.list();
  if(!active(initial))return;
  if(!books.length)books=[await db.save(fresh('Основной'))];
  if(!active(initial))return;
  let book=books.find(b=>b.id===localStorage.getItem('lpRep'))||books[0];
  let color=entry.side||'white',mode='practice',policy='mixed',opponent=preferred;
  let query=entry.family||'',filter='',structure='',styleTag='',sort='games',tab=entry.family?'Каталог':'Репертуар';
  const names=await openingCatalog();
  if(!active(initial))return;
  const graph=()=>book[color];
  let cache,cacheGraph;
  async function index(v){
    const g=graph();
    if(cacheGraph===g)return cache;
    const value=await inspect(games,color,g,()=>active(v));
    if(active(v)){cacheGraph=g;cache=value}
    return value;
  }
  function choose(b){book=b;try{localStorage.setItem('lpRep',b.id)}catch{}}
  async function save(change,history=[],source=book){
    if(writing)throw Error('Дождись сохранения');
    const draft=structuredClone(source);
    change(draft);
    writing=true;$('rep').inert=true;
    try{
      const updated=await db.save(draft,history);
      books=books.filter(b=>b.id!==updated.id).concat(updated);
      choose(updated);dirty=false;
    }finally{writing=false;$('rep').inert=false}
  }
  const extend=path=>save(b=>add(b[color],path));
  function heading(c){
    let o;
    for(const m of c.history({verbose:true}))o=lookup(names||{},m.after.split(' ').slice(0,4).join(' '),0)||o;
    return c.history().length?title(o):'Начальная позиция';
  }
  function boardAt(c,play){
    const v=version,turnColor=turn(c),dests=new Map(),moves=play?c.moves({verbose:true}):[];
    for(const m of moves){
      if(!dests.has(m.from))dests.set(m.from,[]);
      if(!dests.get(m.from).includes(m.to))dests.get(m.from).push(m.to);
    }
    const last=c.history({verbose:true}).at(-1);
    const config={draggable:{showGhost:false},fen:c.fen(),orientation:color,turnColor,check:c.inCheck()?turnColor:false,
      lastMove:last?[last.from,last.to]:undefined,premovable:{enabled:false},drawable:{enabled:false,visible:true},
      movable:{color:play?turnColor:undefined,free:false,dests,events:{after:(from,to)=>{
        if(!active(v)||!play||writing)return;
        const options=moves.filter(m=>m.from===from&&m.to===to);
        boardAt(c,null);
        const submit=safe(async u=>{
          try{await play(u)}finally{if(active(v))boardAt(c,play)}
        });
        if(options.length===1)return submit(options[0].lan);
        const r=row(top);
        btn(r,'Отмена',()=>{r.remove();boardAt(c,play)});
        for(const m of options)btn(r,({q:'Ферзь',r:'Ладья',b:'Слон',n:'Конь'})[m.promotion],()=>{
          if(active(v)){r.remove();return submit(m.lan)}
        });
      }}}};
    if(!board)board=Chessground($('repBoard'),config);else board.set(config);
  }
  function picker(p,fn){
    const r=row(p);
    select(r,Object.fromEntries(books.map(b=>[b.id,b.name])),book.id,id=>{choose(books.find(b=>b.id===id));return fn()},'Репертуар');
    btn(r,'＋',async()=>{
      const name=prompt('Название репертуара')?.trim().slice(0,64);
      if(name){await save(()=>{},[],fresh(name));return fn()}
    },'opt mini').setAttribute('aria-label','Создать репертуар');
  }
  let studyGraph,studyCards,studyNotes;
  const dateLabel=t=>new Date(t).toLocaleDateString('ru',{day:'numeric',month:'short'});
  function dueLabel(a){
    if(!a.attempts)return 'Новая';
    if(a.due<=Date.now())return 'Пора повторить';
    return 'Повторить '+(a.due-Date.now()<3600000?'через '+Math.ceil((a.due-Date.now())/60000)+' мин':dateLabel(a.due));
  }
  const statLine=a=>a.attempts?'Без подсказки '+a.hits+' / '+a.attempts+' · '+dueLabel(a):'Новая позиция';
  async function study(v){
    const g=graph();
    if(studyGraph===g)return studyCards;
    const valid=()=>active(v)&&g===graph();
    const data=await index(v);
    if(!valid())return;
    const notes=[],cards=await positions(g,color,valid,notes);
    if(!valid())return;
    const history=await db.attempts(book.id,color);
    if(!valid())return;
    await progress(cards,history,color,valid);
    if(!valid())return;
    for(const a of cards.values()){
      const counts=data.counts.get(a.k);
      a.games=counts?[...counts.values()].reduce((s,n)=>s+n,0):0;
    }
    studyNotes=notes;studyGraph=g;studyCards=cards;
    return cards;
  }
  function coverage(panel,data){
    el(panel,'h2','Покрытие моих партий');
    const strip=el(panel,'div','','coverage');
    for(const r of data.coverage){
      const cell=el(strip,'div');
      el(cell,'small',r.depth+(r.depth===3?' хода':' ходов'));
      el(cell,'b',r.total?Math.round(100*r.covered/r.total)+'%':'—','metric');
      el(cell,'small',r.covered+' / '+r.total);
    }
    el(panel,'small','Доля партий по записи до твоего 3-го, 5-го, 8-го и 10-го хода. Короткие партии исключены.');
  }
  async function studyList(kind='due'){
    const v=clear();backTo(()=>home('Репертуар'));window.scrollTo(0,0);
    el(top,'div','Мои позиции · '+side[color],'hero');
    const cards=await study(v);
    if(!active(v))return;
    const choices={due:'К повторению',weak:'Слабые позиции',new:'Новые',all:'Все позиции',notes:'С заметками'};
    select(top,choices,kind,x=>studyList(x),'Показать позиции');
    if(kind==='weak')el(top,'small','После двух верных ответов по расписанию позиция уйдёт из слабых.');
    if(kind==='notes'){
      if(!studyNotes.length)el(body,'small','Добавь заметку к позиции в редакторе.');
      pages(body,studyNotes,(p,a)=>{
        const b=btn(p,line(replay(a.path))||'Начальная позиция',()=>edit(a.path),'item');
        el(b,'small',graph()[a.k].note.slice(0,200));
      });
      return;
    }
    const list=queueFor(cards,Date.now(),kind);
    const total=cards.size,seen=[...cards.values()].filter(a=>a.attempts).length;
    const bar=el(top,'progress');bar.max=total||1;bar.value=seen;
    el(top,'small','Проверено '+seen+' из '+total+' · в подборке '+list.length);
    if(list.length)btn(top,'Повторить · '+Math.min(10,list.length),()=>drill(list.slice(0,10),()=>studyList(kind)),'primary');
    else el(body,'small',kind==='due'?'На сегодня всё. Следующие позиции появятся по расписанию.':'Нет подходящих позиций.');
    pages(body,list,(p,a)=>{
      const c=replay(a.path),b=btn(p,line(c)||'Первый ход',()=>edit(a.path),'item');
      el(b,'small',heading(c)+' · '+a.games+' парт.');
      el(b,'small',statLine(a));
      if(graph()[a.k].note)el(b,'small',graph()[a.k].note.slice(0,120));
    });
  }
  function drill(list,returnTo){
    let correct=0,i=0;
    function ask(){
      if(i===list.length){
        clear();backTo(returnTo);
        el(body,'div','Без подсказки · '+correct+' из '+list.length,'hero');
        btn(body,'К позициям',returnTo,'primary');return;
      }
      const a=list[i],run=session(graph(),color,a.path,'learn'),c=run.c;
      let saved=false;
      function draw(error=false){
        const v=clear(true);backTo(returnTo);window.scrollTo(0,0);
        position(c);
        el(body,'div',(i+1)+' / '+list.length+' · '+(error?'Попробуй ещё раз':side[color]+' ходят'),'hero');
        const actions=row(body);
        const reveal=()=>{
          const u=run.hint();board.setAutoShapes([arrow(u,12)]);
          actions.replaceChildren();
          btn(actions,'Сыграть '+san(c,u),()=>play(u));
        };
        btn(actions,'Подсказка',()=>board.setAutoShapes([{orig:run.hint().slice(0,2),brush:'green'}]));
        btn(actions,'Показать ход',reveal);
        async function play(u){
          if(!active(v)||saved||writing)return;
          if(!run.play(u))return draw(true);
          saved=true;
          const h={book:book.id,revision:book.revision,date:Date.now(),color,path:run.path,start:run.start,
            hits:run.hits,tested:1,events:run.events,decisions:run.decisions,drill:true,
            mode:'learn',policy:'strict',bot:'',label:heading(c),acc:null,after:null};
          const w=clear(true);backTo(returnTo);position(c);boardAt(c,null);
          const msg=el(body,'div','Сохраняю…','hero');
          async function commit(){
            if(!active(w)||writing)return;
            writing=true;
            try{await db.record(h)}
            catch(e){
              msg.textContent='Не удалось сохранить. '+e.message;
              btn(body,'Повторить сохранение',commit,'ghost');return;
            }finally{writing=false}
            if(!active(w))return;
            update(a,!!h.hits,h.date);correct+=h.hits;
            msg.textContent=h.hits?'Верно':'С повтором или подсказкой';
            el(body,'small',statLine(a));
            if(graph()[a.k].note)el(body,'div',graph()[a.k].note,'repNote');
            const r=row(body);
            btn(r,'В редактор',()=>edit(a.path));
            btn(r,i===list.length-1?'Итог':'Дальше',()=>{i++;ask()},'opt sel');
          }
          return commit();
        }
        boardAt(c,play);
      }
      draw();
    }
    ask();
  }
  async function home(next=tab){
    if(!guard())return;
    const v=clear();tab=next;window.scrollTo(0,0);
    if(!entry.path)$('rep').classList.add('rootPage');
    exit.textContent='← Назад';exit.onclick=leave;
    picker(top,()=>home());
    const s=row(top);
    for(const [k,label] of Object.entries(side))btn(s,label,()=>{color=k;return home()},'opt'+(k===color?' sel':''));
    const tabs=row(top);tabs.classList.add('tabsRep');
    for(const t of ['Репертуар','Каталог','Тренировка','История'])btn(tabs,t,()=>home(t),'opt'+(t===tab?' sel':''));
    if(tab==='Каталог')return browse(v);
    if(tab==='Тренировка')return setup([]);
    if(tab==='История')return history(v);
    const count=Object.keys(graph()).length;
    el(body,'small',count?'Позиций в репертуаре · '+count:'Добавь дебют из каталога, из партии или сделай ходы на доске.');
    btn(body,count?'Открыть на доске':'Создать на доске',()=>edit([]),'primary');
    const studyPanel=el(body,'div');
    if(count)btn(studyPanel,'Мои позиции и повторение',()=>studyList(),'ghost');
    btn(body,'Из своей партии',()=>personal(),'ghost');
    const r=row(body);
    btn(r,'Экспорт JSON',async()=>{
      const b=book,history=await db.history(b.id);
      if(active(v))await saveJson(JSON.stringify({format:'last-plan-repertoire-1',book:b,history}),'last-plan-repertoire.json','Репертуар');
    });
    const input=el(body,'input');input.type='file';input.accept='.json,application/json';input.hidden=true;input.style.display='none';
    btn(r,'Импорт',()=>input.click());
    input.onchange=safe(async()=>{
      const file=input.files[0];input.value='';if(!file)return;
      if(file.size>25000000)throw Error('Файл больше 25 МБ');
      const data=readBackup(JSON.parse(await file.text()));
      if(!active(v))return;
      data.book.name+=' · копия';
      await save(()=>{},data.history,data.book);return home();
    });
    btn(r,'Переименовать',async()=>{
      const name=prompt('Название репертуара',book.name)?.trim().slice(0,64);
      if(name){await save(b=>b.name=name);return home()}
    });
    if(!count)return;
    const metrics=el(body,'div');
    el(body,'h2','Пробелы по своим партиям');
    const status=el(body,'small','Сверяю ответы…'),data=await index(v);
    if(!active(v))return;
    coverage(metrics,data);
    status.textContent=data.gaps.length?'Выбери позицию, чтобы подготовить ответ.':'Новых пробелов не найдено.';
    pages(body,data.gaps,(p,g)=>btn(p,(line(replay(g.path))||'Первый ход')+' · '+g.count+' парт.',()=>edit(g.path),'item'));
    if(data.misses.length){
      el(body,'h2','Где я отклоняюсь');
      pages(body,data.misses,(p,g)=>btn(p,(line(replay(g.path))||'Первый ход')+' · '+g.count+' парт.',()=>edit(g.path),'item'));
    }
    const cards=await study(v);
    if(!active(v)||!cards.size)return;
    const bar=el(studyPanel,'progress');bar.max=cards.size;bar.value=[...cards.values()].filter(a=>a.attempts).length;
    const due=queueFor(cards),weak=queueFor(cards,Date.now(),'weak');
    el(studyPanel,'small','К повторению · '+due.length+'   /   Слабых · '+weak.length);
    if(weak.length)btn(studyPanel,'Повторить слабые варианты',()=>drill(weak.slice(0,10),()=>studyList('weak')),'ghost');
  }
  function pages(p,list,render){
    let i=0;
    function more(){
      const end=Math.min(list.length,i+25);
      for(;i<end;i++)render(p,list[i]);
      if(i<list.length){const b=btn(p,'Ещё · '+(list.length-i),()=>{b.remove();more()},'ghost')}
    }
    more();
  }
  function backTo(fn=()=>home()){
    exit.textContent='← Дебюты';exit.onclick=safe(()=>{if(guard())return fn()});
  }
  function personal(){
    clear();backTo();el(top,'div','Из своей партии · '+side[color],'hero');
    const list=games.filter(g=>g.color===color&&g.moves?.length);
    if(!list.length)el(body,'small','Пока нет партий за этот цвет.');
    pages(body,list,(p,g)=>btn(p,(g.opp?.name||'Соперник')+' · '+new Date(g.date).toLocaleDateString('ru')+' · '+Math.ceil(g.moves.length/2)+' ход.',()=>preview(g.moves,Math.min(16,g.moves.length),personal),'item'));
  }
  async function browse(v){
    const wait=el(body,'small','Загружаю каталог…');
    const items=await catalog(names);
    stats??=await openingStats(games,names,()=>active(v));
    if(!active(v))return;
    wait.remove();
    const rows=new Map(stats.rows.filter(r=>r.color===color).map(r=>[r.family,r]));
    const total=games.filter(g=>g.color===color).length;
    const q=el(body,'input');q.type='search';q.placeholder='Название, ECO или характер';q.value=query;
    const bar=row(body);
    select(bar,{'':'Все типы',...Object.fromEntries([...new Set(items.map(o=>o.type))].map(x=>[x,x]))},filter,x=>{filter=x;render()},'Тип дебюта');
    select(bar,{games:'По частоте',accuracy:'По точности',winRate:'По победам',name:'По названию'},sort,x=>{sort=x;render()},'Сортировка');
    const more=el(body,'details');
    el(more,'summary','Структура и характер','item');
    const options=values=>Object.fromEntries([...new Set(values)].sort().map(x=>[x,x]));
    select(more,{'':'Все структуры',...options(items.flatMap(o=>o.structures))},structure,x=>{structure=x;render()},'Пешечная структура');
    select(more,{'':'Любой характер',...options(items.flatMap(o=>o.tag.split(' · ')).filter(Boolean))},styleTag,x=>{styleTag=x;render()},'Характер варианта');
    more.open=!!(structure||styleTag);
    const list=el(body,'div');
    const mini=typeof IntersectionObserver==='function'?new IntersectionObserver(es=>{
      for(const e of es)if(e.isIntersecting&&e.target.isConnected){
        mini.unobserve(e.target);
        import('./interface.js?v=6.2').then(({miniature})=>{if(active(v))miniature(e.target,e.target.dataset.fen,color)});
      }
    }):null;
    function render(){
      mini?.disconnect();
      list.replaceChildren();
      const sets=new Map(),term=query.trim().toLowerCase();
      for(const o of items){
        if((filter&&o.type!==filter)||(structure&&!o.structures.includes(structure))||(styleTag&&!o.tag.includes(styleTag))||!o.search.includes(term))continue;
        if(!sets.has(o.family))sets.set(o.family,[]);
        sets.get(o.family).push(o);
      }
      const groups=[...sets.values()].sort(([a],[b])=>(sort!=='name'&&((rows.get(b.family)?.[sort]??-1)-(rows.get(a.family)?.[sort]??-1)))||a.label.localeCompare(b.label,'ru'));
      if(!groups.length)el(list,'small','Нет совпадений');
      pages(list,groups,(p,group)=>{
        const o=group[0],r=rows.get(o.family);
        const details=el(p,'details'),summary=el(details,'summary',o.label+' · '+group.length,'item');
        if(r)el(summary,'small',r.games+' парт. ('+percent(100*r.games/total)+') · точность '+percent(r.accuracy)+' · победы '+percent(r.winRate));
        details.ontoggle=()=>{
          if(!details.open||details.childElementCount>1)return;
          pages(details,group.sort((a,b)=>a.ply-b.ply),(box,x)=>{
            const b=btn(box,x.text,()=>{
              const path=decode(x.code);
              if(key(replay(path))!==x.k)throw Error('Версии каталога расходятся');
              preview(path,path.length,()=>home('Каталог'));
            },'item');
            if(mini){
              const square=el(b,'span','','miniBoard');
              square.dataset.fen=x.k;b.prepend(square);mini.observe(square);
            }
            el(b,'small',[x.type,x.tag,...x.structures].filter(Boolean).join(' · '));
          });
        };
        if(groups.length===1)details.open=true;
      });
    }
    q.oninput=()=>{query=q.value;render()};render();
  }
  function position(c){
    el(top,'div',heading(c),'hero');
    const tags=structures(key(c));
    if(tags.length)el(top,'small',tags.join(' · '));
    const text=el(top,'div',line(c),'line');text.scrollTop=text.scrollHeight;
  }
  function navigation(i,n,go){
    const r=row(body);
    for(const [label,to] of [['|‹',0],['‹',i-1],['›',i+1],['›|',n]])
      btn(r,label,()=>go(to)).disabled=to<0||to>n||to===i;
  }
  function preview(path,i,returnTo=()=>home(),record=null){
    clear(true);backTo(returnTo);window.scrollTo(0,0);
    const c=replay(path.slice(0,i));position(c);boardAt(c,null);
    navigation(i,path.length,j=>preview(path,j,returnTo,record));
    if(Number.isFinite(record?.scores?.[i])){
      const best=record.best?.[i];
      el(body,'small','Оценка '+cp(record.scores[i])+(best?' · лучший ход '+san(c,best):''));
      if(best)board.setAutoShapes([arrow(best,11)]);
    }
    picker(body,()=>preview(path,i,returnTo,record));
    el(body,'small',side[color]+' · сохранятся все ходы до текущей позиции');
    btn(body,'Добавить в репертуар',async()=>{
      await extend(path.slice(0,i));return edit(path.slice(0,i));
    },'primary').disabled=!i;
  }
  const engineCache=new Map();
  async function score(c){
    if(c.isGameOver())return {cp:c.isCheckmate()?-100000:0,mpv:[]};
    const fen=c.fen(),id=fen.split(' ').slice(0,5).join(' ');
    if(engineCache.has(id))return engineCache.get(id);
    const res=await evaluate(fen);
    if(!res)throw Error('Анализ остановлен');
    if(engineCache.size>=128)engineCache.delete(engineCache.keys().next().value);
    engineCache.set(id,res);return res;
  }
  async function edit(path,future=[]){
    if(!guard())return;
    const v=clear(true);backTo(()=>home('Репертуар'));window.scrollTo(0,0);
    const c=replay(path),k=key(c),node=graph()[k],moves=node?.moves||[];
    position(c);
    async function move(u){
      if(!guard())return;
      dirty=false;
      const next=path.concat(u);
      if(!moves.includes(u))await extend(next);
      return edit(next);
    }
    boardAt(c,c.isGameOver()?null:move);
    const all=path.concat(future);
    navigation(path.length,all.length,i=>edit(all.slice(0,i),all.slice(i)));
    const bar=row(body);
    btn(bar,'Стрелки '+(showEngine?'✓':'○'),()=>{showEngine=!showEngine;return edit(path,future)});
    if(moves.length)btn(bar,'Тренировать отсюда',()=>{if(guard())training(path)});
    else if(path.length&&node)btn(bar,'Повторить с начала',()=>{if(guard())return training([],path)});
    const engine=el(body,'div');
    if(showEngine&&!c.isGameOver()){
      const status=el(engine,'small','Stockfish…');
      (async()=>{
        await closer();if(!active(v))return;
        const result=await score(c);
        if(!active(v))return;
        status.remove();
        const lines=result.mpv.slice(0,3),r=row(engine);
        board.setAutoShapes(lines.map(([u],j)=>arrow(u,[15,10,6][j])));
        for(const [u,value] of lines)btn(r,san(c,u)+' '+cp(value*(c.turn()==='w'?1:-1)),()=>move(u));
      })().catch(()=>{if(active(v))status.textContent='Stockfish недоступен. Можно продолжить вручную.'});
    }
    el(body,'h2',turn(c)===color?'Мои ходы':'Ответы соперника');
    if(!moves.length)el(body,'small',c.isGameOver()?'Конец партии':'Сделай ход на доске, чтобы записать его.');
    const labels=new Map();
    for(const [i,u] of moves.entries()){
      const r=row(body),b=btn(r,san(c,u),()=>move(u));
      labels.set(u,b);
      const star=btn(r,i?'☆':'★',async()=>{
        if(!guard())return;
        await save(b=>b[color][k].moves=[u,...moves.filter(x=>x!==u)]);return edit(path);
      },'opt mini');
      star.setAttribute('aria-label','Сделать основным');star.disabled=i===0;
      const del=btn(r,'×',async()=>{
        if(!guard()||!confirm('Удалить ход '+san(c,u)+' и недоступные без него продолжения?'))return;
        await save(b=>{
          b[color][k].moves.splice(i,1);b[color]=reachable(b[color]);
        });return edit(path);
      },'opt mini');del.setAttribute('aria-label','Удалить ветку');
    }
    const detail=el(body,'div');
    const freq=el(body,'div');
    const note=el(body,'textarea');note.placeholder='Заметка к позиции';note.value=node?.note||'';note.maxLength=4000;
    const store=btn(body,'Сохранить заметку',async()=>{
      await save(b=>{add(b[color],path);(b[color][k]??={moves:[]}).note=note.value});
      return edit(path,future);
    },'ghost');
    store.disabled=true;note.oninput=()=>{dirty=note.value!==(node?.note||'');store.disabled=!dirty};
    if(!node&&path.length)btn(body,'Добавить эту линию',async()=>{if(guard()){await extend(path);return edit(path)}},'ghost');
    const data=await index(v);
    if(!active(v))return;
    for(const [u,count] of [...(data.counts.get(k)||[])].sort((a,b)=>b[1]-a[1])){
      if(labels.has(u))el(labels.get(u),'small',count+' парт.');
      else btn(freq,'＋ '+san(c,u)+' · '+count+' парт.',()=>move(u),'item');
    }
    if(turn(c)===color&&moves.length){
      const cards=await study(v);
      if(!active(v))return;
      const a=cards.get(k);
      if(!a)return;
      el(detail,'small',a.games+' парт. по этой линии · '+statLine(a));
      if(a.attempts)el(detail,'small','Последняя попытка · '+dateLabel(a.last)+' · серия по расписанию '+a.streak);
      btn(detail,'Проверить эту позицию',()=>{if(guard())drill([a],()=>edit(path))},'ghost');
    }
  }
  function training(path,target=[]){
    clear();backTo(()=>edit(target.length?target:path));setup(path,target);
  }
  function setup(path,selected=[]){
    const c=replay(path);
    el(body,'div',heading(c),'hero');
    if(path.length)el(body,'div',line(c),'line');
    const again=()=>path.length||selected.length?training(path,selected):home('Тренировка');
    select(body,modes,mode,x=>{mode=x;return again()},'Режим');
    if(mode==='practice'){
      select(body,policies,policy,x=>{policy=x;return again()},'Игра бота');
      select(body,Object.fromEntries(bots.map(b=>[b.id,b.name])),opponent,x=>opponent=x,'Бот и рейтинг');
    }
    el(body,'small',mode==='learn'?'Можно взять подсказку или повторить ход. В зачёт идёт первая попытка.':
      mode==='test'?'Ответы по записи, без подсказок.':'После выхода из записи сыграй ещё пять своих ходов.');
    if(!graph()[key(c)]?.moves.length){
      el(body,'small','Здесь нет записанных продолжений.');
      btn(body,'Открыть редактор',()=>edit(path),'ghost');return;
    }
    let target=selected;
    if(!path.length&&!(mode==='practice'&&policy==='free')){
      const options={'':'Весь репертуар'};
      for(const {k,path:p} of targets(graph(),names||{})){
        const o=lookup(names||{},k,p.length);
        options[p.join(' ')]=o?title(o):line(replay(p));
      }
      if(selected.length)options[selected.join(' ')]=line(replay(selected));
      select(body,options,selected.join(' '),x=>target=x?x.split(' '):[],'Желаемая ветка');
    }
    btn(body,'Начать',()=>start(path,target),'primary');
    if(!path.length)btn(body,'Интервальное повторение',()=>studyList(),'ghost');
    if(!path.length)btn(body,'Выбрать позицию на доске',()=>edit([]),'ghost');
  }
  function start(path,target=[]){
    const run=session(graph(),color,path,mode),o=bots.find(b=>b.id===opponent)||bots[0];
    const behavior=mode==='practice'?policy:'strict';
    if(!run.choices().length)return training(path);
    const quit=()=>{if(confirm('Прервать тренировку?'))return home('Тренировка')};
    async function step(message=''){
      const v=clear(true);window.scrollTo(0,0);backTo(quit);
      const c=run.c,mine=turn(c)===color;
      position(c);
      const play=u=>step(run.play(u)?'':'Попробуй ещё раз');
      boardAt(c,!run.done&&mine?play:null);
      if(run.done)return finish(v,run,o,behavior);
      const info=el(body,'div',message||(mine?'Твой ход':'Ход соперника…'),'hero');
      if(run.outside!==null)el(body,'small','Вне репертуара · '+run.outside+' из 5');
      if(mine){
        if(mode==='learn'&&run.choices().length){
          const r=row(body);
          btn(r,'Подсказка',()=>board.setAutoShapes([{orig:run.hint().slice(0,2),brush:'green'}]));
          btn(r,'Показать ход',()=>{const u=run.hint();board.setAutoShapes([arrow(u,12)]);info.textContent=san(c,u)});
        }
        return;
      }
      await closer();if(!active(v))return;
      try{
        const u=policyMove(run,behavior,Math.random,target)||await bot(c,o);
        if(!active(v))return;
        run.play(u);return step();
      }catch(e){
        if(!active(v))return;
        info.textContent='Бот не смог сделать ход. '+e.message;
        btn(body,'Повторить',()=>step(),'ghost');
      }
    }
    return step();
  }
  async function finish(v,run,o,behavior){
    const {path,start,hits,tested,events}=run;
    const h={book:book.id,revision:book.revision,date:Date.now(),color,path,start,hits,tested,events,decisions:run.decisions,
      mode,policy:behavior,bot:o.id,label:heading(run.c),acc:null,after:null};
    el(body,'div','Знание репертуара · '+fraction(h)+' ('+hits+'/'+tested+')','hero');
    const progress=el(body,'small','Считаю точность…');
    try{
      const c=replay(path.slice(0,start)),scores=[],lines=[];
      for(let i=start;i<=path.length;i++){
        progress.textContent='Stockfish · '+(i-start+1)+' / '+(path.length-start+1);
        const r=await score(c);
        if(!active(v))return;
        scores[i]=r.cp*(c.turn()==='w'?1:-1);lines[i]=r.mpv;
        if(i<path.length)c.move(path[i]);
      }
      const first=events.find(e=>!e.expected.includes(path[e.i]));
      h.acc=accuracy(path,scores,lines,color,start,path.length);
      if(first)h.after=accuracy(path,scores,lines,color,first.i+1,path.length);
      h.cp=scores.at(-1);h.scores=scores;h.best=lines.map(r=>r?.[0]?.[0]||null);
    }catch{if(!active(v))return}
    const record=async()=>{
      if(!active(v)||writing)return;
      writing=true;
      try{await db.record(h)}
      catch(e){
        progress.textContent='Не удалось сохранить результат. '+e.message;
        btn(body,'Повторить сохранение',record,'ghost');return;
      }finally{writing=false}
      studyGraph=null;
      if(active(v))result(h);
    };
    return record();
  }
  function result(h){
    clear(true);backTo(()=>home('История'));
    const c=replay(h.path);
    position(c);boardAt(c,null);
    el(body,'div','Знание · '+fraction(h)+' ('+h.hits+' из '+h.tested+')','hero metric');
    el(body,'small',[side[h.color],modes[h.mode],h.mode==='practice'?(bots.find(b=>b.id===h.bot)?.name||(/^custom[0-9]+$/.test(h.bot)?'Свой бот '+h.bot.slice(6):'')):'',policies[h.policy]].filter(Boolean).join(' · '));
    el(body,'div','Точность '+percent(h.acc)+' · оценка '+cp(h.cp));
    if(Number.isFinite(h.after))el(body,'small','После отклонения · '+percent(h.after));
    if(h.acc==null)el(body,'small','Недостаточно данных для оценки Stockfish.');
    for(const e of h.events){
      const pre=replay(h.path.slice(0,e.i));
      const label=(e.mine?'Ты':'Бот')+' · '+(1+(e.i>>1))+(e.i%2?'...':'. ')+san(pre,e.u)+(e.help?' · подсказка':'');
      btn(body,label+' · запись: '+e.expected.map(u=>san(pre,u)).join(', '),()=>preview(h.path,e.i,()=>result(h),h),'item');
    }
    const r=row(body);
    btn(r,'Повторить',()=>{
      if(h.mode==='practice'&&!bots.some(b=>b.id===h.bot)){
        mode=h.mode;policy=h.policy;opponent=preferred;return training(h.path.slice(0,h.start));
      }
      mode=h.mode;policy=h.policy;opponent=h.bot;
      return start(h.path.slice(0,h.start));
    });
    btn(r,'Разобрать',()=>preview(h.path,h.start,()=>result(h),h));
    const first=h.events.find(e=>!e.expected.includes(h.path[e.i]));
    btn(body,'Добавить продолжение',()=>preview(h.path,first?first.i+1:h.path.length,()=>result(h),h),'ghost');
  }
  async function history(v){
    const records=(await db.history(book.id)).filter(h=>h.color===color);
    const repeats=records.filter(h=>h.drill);
    const all=records.filter(h=>!h.drill);
    if(!active(v))return;
    if(repeats.length){
      const d=el(body,'details');
      el(d,'summary','Повторения позиций · '+repeats.length,'item');
      pages(d,repeats,(p,h)=>btn(p,new Date(h.date).toLocaleString('ru')+' · '+h.label+' · '+(h.hits?'Верно':'С повтором'),()=>preview(h.path,h.start,()=>home('История'),h),'item'));
    }
    if(!all.length){el(body,'small','Пока нет тренировок за этот цвет.');return}
    let group='',op='',day='';
    const filters=row(body),list=el(body,'div');
    select(filters,{'':'Все дебюты',...Object.fromEntries(all.map(h=>[h.label,h.label]))},group,x=>{group=x;render()},'Дебют');
    select(filters,{'':'Все боты',...Object.fromEntries(bots.map(b=>[b.id,b.name]))},op,x=>{op=x;render()},'Бот');
    const date=el(filters,'input');date.type='date';date.setAttribute('aria-label','Дата');date.onchange=()=>{day=date.value;render()};
    function render(){
      list.replaceChildren();
      const items=all.filter(h=>(!group||h.label===group)&&(!op||h.mode==='practice'&&op===h.bot)&&
        (!day||new Date(h.date).toDateString()===new Date(day+'T12:00:00').toDateString()));
      const complete=items.filter(h=>h.tested&&h.tested===h.hits&&!h.events.length).length;
      const sum=k=>items.reduce((a,h)=>a+h[k],0),acc=items.filter(h=>Number.isFinite(h.acc));
      el(list,'div','Тренировок · '+items.length,'hero');
      el(list,'small','Знание '+fraction({hits:sum('hits'),tested:sum('tested')})+' · точность '+percent(acc.reduce((a,h)=>a+h.acc,0)/acc.length));
      if(items.length)el(list,'small','Без отклонений · '+complete+' · в среднем проверено ходов '+(sum('tested')/items.length).toFixed(1));
      pages(list,items,(p,h)=>{
        const b=btn(p,h.label,()=>result(h),'item');
        el(b,'small',new Date(h.date).toLocaleString('ru')+' · '+modes[h.mode]+' · '+fraction(h));
      });
    }
    render();
  }
  if(entry.path)return preview(entry.path,entry.path.length,leave);
  return home();
}
