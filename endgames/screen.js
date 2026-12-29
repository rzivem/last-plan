import {Chess} from '../vendor/chess.js';
import {colorName,loadTables,practice,uci} from './core.js';
import {progress,collect} from './history.js';

let resources;
function load(){
 return resources??=Promise.all([
   fetch(new URL('./lessons.json',import.meta.url)).then(r=>r.json()),
   fetch(new URL('./three.bin',import.meta.url)).then(loadTables)
 ]).catch(e=>{resources=null;throw e});
}
const side=s=>s==='w'?'Белые':'Чёрные';
const goal=t=>t.goal==='win'?'Выиграть':'Удержать ничью';
function el(p,tag,text='',cls=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=text;p.append(e);return e;
}
function btn(p,label,fn,cls='opt'){
 const b=el(p,'button',label,cls);b.onclick=fn;return b;
}
const row=p=>el(p,'div','','egRow');
const arrow=m=>({orig:m.slice(0,2),dest:m.slice(2,4),brush:'green'});
export function createEndgames({$,Chessground,games,user,review}){
 const top=$('egTop'),pad=$('egPanel'),wrap=$('egBoard'),tabs=$('egTabs');
 let lessons,table,book,alive=true,board,token=0,timer,hits=new Map(),mode='list',topic,variant=0,run,hard=false,step=0,level=0,scroll=0;
 let warning=false,scanning=true;
 function clear(next){
   clearTimeout(timer);token++;mode=next;
   board?.destroy();board=null;wrap.replaceChildren();wrap.hidden=next==='list';
   top.replaceChildren();pad.replaceChildren();tabs.hidden=next!=='list';
   if(next!=='list')btn(top,'← Эндшпили',()=>catalog(true),'back');
 }
 function save(v){if(!book.mark(topic.id,v))warning=true}
 function catalog(restore=false){
   clear('list');run=null;
   const levels=row(top);
   for(const n of [0,500]){
     const group=lessons.filter(t=>t.level===n);
     const b=btn(levels,n+'–'+(n+499),()=>{level=n;catalog()},n===level?'opt sel':'opt');
     el(b,'small',group.filter(t=>book.passed(t.id)||hits.has(t.id)).length+' из '+group.length);
   }
   const total=lessons.filter(t=>hits.has(t.id)).length;
   el(top,'p',scanning?'Проверяю партии…':'Закреплено в партиях · '+total,'egHint');
   if(warning)el(top,'p','Не удалось сохранить прогресс на устройстве.','egWarn');
   for(const l of lessons.filter(t=>t.level===level)){
     const b=btn(pad,'',()=>{
       scroll=window.scrollY;topic=l;variant=step=0;run=null;theory();window.scrollTo(0,0);
     },'egTopic');
     const label=el(b,'span',l.title);
     el(label,'small',goal(l));
     el(b,'span',book.status(l.id,hits)||'›',hits.has(l.id)?'egGood':'egHint');
   }
   if(restore)window.scrollTo(0,scroll);
 }
 function draw(fen,orientation,canMove,last,shapes=[]){
   const c=new Chess(fen),turn=colorName(c.turn()),dests=new Map(),stamp=++token;
   const legal=canMove?c.moves({verbose:true}):[];
   for(const m of legal){
     if(!dests.has(m.from))dests.set(m.from,[]);
     if(!dests.get(m.from).includes(m.to))dests.get(m.from).push(m.to);
   }
   const config={fen,orientation:colorName(orientation),turnColor:turn,lastMove:last?[last.slice(0,2),last.slice(2,4)]:undefined,
     check:c.inCheck()?turn:false,draggable:{showGhost:false},premovable:{enabled:false},drawable:{enabled:false,visible:true},
     movable:{free:false,color:canMove?colorName(orientation):undefined,dests,events:{after:(from,to)=>{
       if(!alive||stamp!==token||!canMove)return;
       const choices=legal.filter(m=>m.from===from&&m.to===to);
       if(choices.length===1)return play(choices[0].lan);
       if(!choices.length)return render();
       draw(fen,orientation,false,last);pad.replaceChildren();
       el(pad,'p','Превращение пешки');
       const line=row(pad);
       for(const m of choices)btn(line,({q:'Ферзь',r:'Ладья',n:'Конь',b:'Слон'})[m.promotion],()=>play(m.lan));
       btn(pad,'Отмена',()=>render(),'ghost');
     }}}};
   if(board)board.set(config);else board=Chessground(wrap,config);
   board.setAutoShapes(shapes);
 }
 function theory(){
   clear('theory');save();
   const c=new Chess(topic.positions[0]),orientation=c.turn();
   if(!run)btn(top,'К практике',start,'back egSkip');
   el(top,'h3',topic.title);
   el(top,'div',side(orientation)+' · '+goal(topic),'egHint');
   function demo(){
     pad.replaceChildren();
     const next=topic.demo[step];
     draw(c.fen(),orientation,false,topic.demo[step-1],next?[arrow(next)]:[]);
     el(pad,'p',topic.note);
     const line=row(pad);
     btn(line,'←',()=>{c.undo();step--;demo()}).disabled=!step;
     el(line,'span',(step?c.history().at(-1)+' · ':'')+step+' / '+topic.demo.length);
     btn(line,step?'Далее →':'Показать',()=>{c.move(uci(next));step++;demo()}).disabled=!next;
     const hit=hits.get(topic.id);
     if(hit)btn(pad,'Закреплено · '+(hit.game.opp?.name||'Партия')+' · '+(Math.floor(hit.ply/2)+1)+'. '+hit.move,()=>review(hit.game,hit.ply+1),'ghost');
     if(run){
       btn(pad,'Вернуться к позиции',()=>{clear('practice');render()},'primary');
       return;
     }
     el(pad,'h2','Позиция');
     const variants=row(pad);
     topic.positions.forEach((f,i)=>btn(variants,['Основная','Вариант','Смена цвета'][i],()=>{variant=i;demo()},variant===i?'opt sel':'opt'));
     el(pad,'h2','Соперник');
     const bots=row(pad);
     for(const x of [false,true])btn(bots,x?'Сложный':'Обычный',()=>{hard=x;demo()},hard===x?'opt sel':'opt');
     btn(pad,'Практика · '+side(new Chess(topic.positions[variant]).turn()),start,'primary');
   }
   step=0;demo();
 }
 function start(){
   clear('practice');run=practice(topic.positions[variant],topic.goal,table,{hard});render();window.scrollTo(0,0);
 }
 function play(u){run.play(u);render()}
 function render(hint){
   clearTimeout(timer);
   const v=run.view();
   top.replaceChildren();pad.replaceChildren();
   btn(top,'← Эндшпили',()=>catalog(true),'back');
   el(top,'h3',topic.title);
   el(top,'div',side(v.side)+' · '+goal(topic)+(hard?' · Сложный бот':''),'egHint');
   draw(v.fen,v.side,!v.pending&&!v.paused&&!v.done,v.last,hint?[arrow(hint.lan)]:[]);
   const stamp=token;
   if(v.pending){
     el(pad,'p','Ход соперника','egHint');
     timer=setTimeout(()=>{if(alive&&token===stamp){run.reply();render()}},360);return;
   }
   if(v.done){
     if(v.success)save(variant);
     el(pad,'h3',v.success?(v.result.winner?'Победа':'Ничья удержана'):'Попробуй ещё раз',v.success?'egGood':'');
     el(pad,'p',v.result.finish+' · Ходов '+v.moves+' · Ошибок '+v.errors+' · Подсказок '+v.hints,'egHint');
     if(warning)el(pad,'p','Прогресс сохранён только на время этого сеанса.','egWarn');
     if(v.success){
       el(pad,'div',book.status(topic.id,hits)+' · '+book.passed(topic.id)+' из 3','egGood');
       btn(pad,'Другая позиция',()=>{variant=(variant+1)%3;start()},'primary');
     }
     btn(pad,'Повторить',start,'ghost');btn(pad,'К темам',()=>catalog(true),'ghost');return;
   }
   if(v.paused){
     el(pad,'p',v.goal==='win'?'Выигрыш упущен':'Ничья упущена','egWarn');
     const line=row(pad);
     btn(line,'Вернуть ход',()=>{run.undo();render()},'opt sel');
     btn(line,'Продолжить',()=>{run.resume();render()});return;
   }
   const status=el(pad,'p',hint?'Подсказка · '+hint.san:'Твой ход','egHint');
   const line=row(pad);
   btn(line,'Вернуть',()=>{run.undo();render()}).disabled=!v.moves;
   btn(line,'Подсказка',()=>render(run.hint()));
   btn(line,'Теория',theory);
   const more=row(pad);
   btn(more,'Сначала',start,'ghost');
   btn(more,'Оценка',()=>{status.textContent=v.result.winner?'Выигрывают '+side(v.result.winner).toLowerCase():'Ничья при точной игре'},'ghost');
 }
 async function open(){
   clear('list');el(top,'p','Загружаю эндшпили…');
   try{
     [lessons,table]=await load();
     if(!alive)return;
     book=progress(localStorage,user);
     catalog();
     hits=await collect(games,lessons,table,()=>alive);
     scanning=false;
     if(alive&&mode==='list')catalog();
   }catch(e){
     if(!alive)return;
     console.warn(e);clear('list');el(top,'p','Не удалось загрузить эндшпили.');btn(top,'Повторить',open);
   }
 }
 return {open,catalog(){if(book)catalog()},close(){alive=false;clear('list');run=null}};
}
