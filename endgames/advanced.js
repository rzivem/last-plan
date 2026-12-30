import {Chess} from '../vendor/chess.js';
import {options,outcome,uci} from './core.js';

export const key=fen=>fen.split(' ').slice(0,4).join(' ');
const opposite=s=>s==='w'?'b':'w';
const invert=u=>u.replace(/[1-8]/g,x=>String(9-Number(x)));
const mirror=u=>u.replace(/[a-h](?=[1-8])/g,x=>String.fromCharCode(201-x.charCodeAt(0)));
export async function readLines(response){
 if(!response.ok)throw Error('Нет вариантов');
 const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
 return new Response(stream).json();
}
// This curriculum has no castling rights. The same scores apply after reflection.
export function lookup(c,lines){
 const fen=key(c.fen()),entry=lines[fen];
 if(entry)return entry;
 const [board,turn,,ep]=fen.split(' '),rows=board.split('/');
 const reverse=rows.map(s=>[...s].reverse().join('')).join('/');
 const flipped=rows.reverse().join('/').replace(/[a-z]/gi,x=>x===x.toLowerCase()?x.toUpperCase():x.toLowerCase());
 for(const [k,map] of [[reverse+' '+turn+' - '+mirror(ep),mirror],[flipped+' '+opposite(turn)+' - '+invert(ep),invert]]){
   const rec=lines[k];
   if(rec)return [map(rec[0]),Object.fromEntries(Object.entries(rec[1]).map(([u,n])=>[map(u),n]))];
 }
 return null;
}
export async function probe(fen,signal){
 const stop=new AbortController(),cancel=()=>stop.abort();
 if(signal.aborted)throw Error('Отменено');
 signal.addEventListener('abort',cancel,{once:true});
 const timer=setTimeout(cancel,12000);
 try{
   const res=await fetch('https://tablebase.lichess.ovh/standard?fen='+encodeURIComponent(fen),{
     referrerPolicy:'no-referrer',credentials:'omit',signal:stop.signal
   });
   if(!res.ok)throw Error('Нет ответа');
   const data=await res.json(),values={};
   for(const m of data.moves){
     if(!['win','loss','draw','cursed-win','blessed-loss'].includes(m.category))throw Error('Нет оценки');
     const dir=m.category==='loss'?1:m.category==='win'?-1:0;
     if(dir&&!m.zeroing&&!m.checkmate&&!Number.isFinite(m.dtz))throw Error('Нет дистанции');
     values[m.uci]=dir*(m.zeroing||m.checkmate?1:Math.max(1,Math.abs(m.dtz)));
   }
   return [data.moves[0]?.uci,values];
 }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel)}
}
export function choices(c,entry){
 const [preferred,values]=entry,side=c.turn();
 return c.moves({verbose:true}).map(move=>{
   const d=values[move.lan];
   if(!Number.isFinite(d))throw Error('Неполная таблица');
   c.move(move);
   const clock=+c.fen().split(' ')[4];
   const draw=!c.isCheckmate()&&(c.isDraw()||clock+Math.abs(d)>100);
   c.undo();
   const n=draw?0:d;
   return {move,winner:n>0?side:n<0?opposite(side):null,score:n>0?1000-n:n<0?-1000-n:0,preferred:move.lan===preferred};
 }).sort((a,b)=>b.score-a.score||Number(b.preferred)-Number(a.preferred));
}
export function advanced(fen,goal,table,lines,{hard=false,remote=probe,random=Math.random}={}){
 const c=new Chess(fen),side=c.turn(),moves=[],results=[],controller=new AbortController(),cache=new Map();
 let pending=false,paused=false,hints=0,errors=0;
 const meets=r=>goal==='win'?r.winner===side:r.winner!==opposite(side);
 const result=()=>results.at(-1)||{winner:goal==='win'?side:null};
 function view(){
   const r=result(),done=!paused&&!!r.finish;
   return {fen:c.fen(),side,goal,hard,hints,errors,paused,pending,last:moves.at(-1),moves:Math.ceil(moves.length/2),done,success:done&&meets(r),result:r};
 }
 let lastList,lastFen;
 async function list(){
   const f=c.fen();
   if(lastFen!==f){lastList=await resolveList();lastFen=f}
   return lastList;
 }
 async function resolveList(){
   const f=c.fen();
   if(c.board().flat().filter(Boolean).length<=3)
     return options(c,table).map(({move,r,score})=>({move,winner:r.winner,score}));
   let entry=lookup(c,lines)||cache.get(f);
   if(!entry){
     entry=await remote(f,controller.signal);
     if(controller.signal.aborted||f!==c.fen())throw Error('Отменено');
     const valid=choices(c,entry);
     if(cache.size>=80)cache.delete(cache.keys().next().value);
     cache.set(f,entry);return valid;
   }
   return choices(c,entry);
 }
 function push(x){
   const m=c.move(uci(x.move.lan));moves.push(m.lan);lastFen=null;
   const r=c.isGameOver()?outcome(c,table):{winner:x.winner};
   results.push(r);return r;
 }
 function best(list,bot){
   const top=list[0],good=list.filter(x=>x.winner===top.winner);
   const preferred=good.find(x=>x.preferred);
   if(!bot)return preferred||top;
   if(hard)return preferred&&preferred.score===top.score?preferred:top;
   // Prefer varied replies within the bundled tree when available.
   const local=good.filter(x=>lines[key(x.move.after)]||x.preferred||cache.has(x.move.after));
   const candidates=local.length?local:good.filter(x=>x.score>=top.score-5);
   return candidates[Math.floor(random()*candidates.length)];
 }
 async function play(u){
   if(paused||pending||view().done||c.turn()!==side)throw Error('Сейчас ход недоступен');
   const x=(await list()).find(x=>x.move.lan===u);
   if(!x)throw Error('Недопустимый ход');
   const before=result(),r=push(x);
   if(meets(before)&&!meets(r)){errors++;paused=true}
   pending=!paused&&!r.finish;
   return view();
 }
 async function reply(){if(pending){push(best(await list(),true));pending=false}return view()}
 async function hint(){if(paused||pending||view().done)return null;const m=best(await list(),false).move;hints++;return m}
 function resume(){if(paused){paused=false;pending=!result().finish}return view()}
 function undo(){
   if(moves.length)do{c.undo();moves.pop();results.pop()}while(moves.length&&c.turn()!==side);
   paused=pending=false;lastFen=null;return view();
 }
 return {view,play,reply,undo,hint,resume,abort:()=>controller.abort()};
}
