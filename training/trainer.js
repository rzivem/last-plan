import {Chess} from '../vendor/chess.js';
import {judge} from '../puzzles.js?v=4';
import {chance} from '../weaknesses.js?v=8';
import {explain} from './plans.js';
import {shuffle,related} from './catalog.js';

const legal=(c,u)=>c.moves({verbose:true}).some(m=>m.lan===u);
async function score(fen,evaluate){
 const r=await evaluate(fen);
 if(!Number.isFinite(r?.cp)||Math.abs(r.cp)>100000||!legal(new Chess(fen),r.best))throw Error('Нет оценки');
 return r;
}
async function outside(t,fen,u,c,evaluate,first){
 if(c.isCheckmate())return 'best';
 if(first&&u===t.played)return 'wrong';
 if(first&&t.source==='personal')return (await judge(t,u,evaluate)).status;
 if(t.mateIn||(!t.defense&&t.kind==='tactic'&&t.source!=='personal'))return 'wrong';
 const root=first&&Number.isFinite(t.cp)?t:await score(fen,evaluate);
 if(root.best===u)return 'alternative';
 const saved=first&&root.lines?.find(x=>x[0]===u)?.[1];
 const value=c.isDraw()?0:Number.isFinite(saved)?saved:-(await score(c.fen(),evaluate)).cp;
 if((root.cp>=90000&&value<90000)||value<=-90000)return 'wrong';
 const loss=chance(root.cp)-chance(value);
 return loss<2?'alternative':'wrong';
}
export function trainer(pool,{evaluate,random=Math.random,now=()=>performance.now(),priorities=[],hide=true}={}){
 let deck=[],task,board,branches,history,version=0,busy=false,done=true,alternative=false;
 let running=false,start=null,total=0,hidden=false,result=null,attempt=0,solved=new Set();
 const elapsed=()=>total+(start===null?0:now()-start);
 function tick(){
  if(!running||done||busy||hidden){
   total=elapsed();start=null;
  }else if(start===null)start=now();
 }
 function reset(){
  version++;busy=running=alternative=false;done=!task;total=0;start=null;result=null;
  board=task?new Chess(task.fen):null;branches=task?.routes||[];history=[];attempt++;
  return view();
 }
 function next(){
  if(!deck.length&&pool.length){
   if(solved.size===pool.length)solved.clear();
   deck=shuffle(pool.filter(t=>!solved.has(t.id)),priorities,random);
   if(deck.length>1&&deck[0].id===task?.id)deck.push(deck.shift());
  }
  task=deck.shift();attempt=0;return reset();
 }
 function view(){
  if(!task)return null;
  const color=task.fen.split(' ')[1]==='w'?'white':'black';
  return {fen:board.fen(),color,attempt,busy,done,elapsed:elapsed(),history:[...history],result,
   prompt:color==='white'?'Ход белых':'Ход чёрных',
   ...(!hide||done?{group:task.group,phase:task.phase,kind:task.kind,tags:task.tags,events:task.events,support:task.support,level:task.level,
    cause:task.cause,related:related(task),mateIn:task.mateIn,defense:!!task.defense}: {})};
 }
 function finish(status,route,extra={}){
  done=true;tick();
  if(status==='best'||status==='alternative')solved.add(task.id);
  result={status,elapsed:total,attempt,...(route?.note?{note:route.note}:{}),...extra};
  return result;
 }
 function reveal(){
  if(!task)return null;
  version++;busy=false;
  const routes=task.routes.map(r=>{
   const c=new Chess(task.fen);
   return {...r,san:r.moves.map(u=>c.move(u).san)};
  });
  if(!done)finish('revealed');
  return {fen:task.fen,routes,played:task.played,punishment:task.punishment||[task.reply].filter(Boolean)};
 }
 async function submit(u){
  if(!task||done||busy||!running||hidden)return {status:'inactive'};
  if(!legal(board,u))return {status:'illegal'};
  const token=version,i=history.length,fen=board.fen(),c=new Chess(fen),san=c.move(u).san;
  const choices=branches.filter(r=>r.moves[i]===u);
  busy=true;tick();
  try{
   if(!choices.length){
    const status=await outside(task,fen,u,c,evaluate,!i);
    if(token!==version)return {status:'stale'};
    if(status==='wrong')return finish(status,null,{u,san});
    let note;
    if(task.kind==='strategy'){
     const info=explain(fen,u);
     note=info?.note||'Ход сохраняет оценку. Сравни его с разобранным планом. '+task.routes[0].note;
    }
    board.move(u);history.push(u);
    return finish(alternative?'alternative':status,{note},{san});
   }
   if(choices[0]!==branches[0]&&!c.isCheckmate())alternative=true;
   board.move(u);history.push(u);branches=choices;
   if(choices[0].moves.length===i+1||board.isGameOver()){
    return finish(alternative?'alternative':'best',choices[0],{san});
   }
   const replies=[...new Set(choices.map(r=>r.moves[i+1]))];
   const reply=replies[Math.floor(random()*replies.length)];
   branches=choices.filter(r=>r.moves[i+1]===reply);
   const answer=board.move(reply).san;history.push(reply);
   return {status:'continue',san,reply,answer};
  }catch(error){
   if(version!==token)return {status:'stale'};
   return {status:'unverified',message:error.message};
  }finally{
   if(version===token){busy=false;tick()}
  }
 }
 next();
 return {view,next,retry:reset,submit,reveal,elapsed,
  ready(){running=true;tick()},setHidden(v){hidden=v;tick()},setHideTags(v){hide=v},
  get current(){return task},get solved(){return solved.size}};
}

