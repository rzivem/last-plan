import {Chess} from '../vendor/chess.js';
import {uci,outcome} from './core.js';

// Untimed replay. Engine scores are advisory and never used as evidence.
export function freePlay(fen,engine,hard=false){
 const c=new Chess(fen),side=c.turn(),moves=[];
 let hints=0,closed=false,searching=false;
 function view(){
   const done=c.isGameOver(),result=done?outcome(c):{};
   return {fen:c.fen(),side,free:true,hard,hints,errors:0,pending:!done&&c.turn()!==side,
     last:moves.at(-1),moves:Math.ceil(moves.length/2),done,success:false,result};
 }
 async function search(){
   if(closed||searching||c.isGameOver())throw Error('Поиск недоступен');
   searching=true;
   try{
     const answer=await engine.evaluate(c.fen(),hard);
     if(closed||!answer||!Number.isFinite(answer.cp))throw Error('Нет оценки');
     return answer;
   }finally{searching=false}
 }
 function push(u){
   const m=c.move(uci(u));moves.push(m.lan);return view();
 }
 function play(u){
   if(closed||searching||view().pending||view().done)throw Error('Ход недоступен');
   return push(u);
 }
 async function hint(){
   const r=await search(),m=c.moves({verbose:true}).find(x=>x.lan===r.best);
   if(!m)throw Error('Нет хода');
   hints++;return m;
 }
 async function reply(){
   if(!view().pending)return view();
   const r=await search();return push(r.best);
 }
 function undo(){
   if(!searching&&moves.length)do{c.undo();moves.pop()}while(moves.length&&c.turn()!==side);
   return view();
 }
 async function evaluate(){
   const cp=(await search()).cp*(c.turn()==='w'?1:-1);
   return 'За белых · '+(Math.abs(cp)>=90000?(cp<0?'−М':'М'):(cp>0?'+':'')+(cp/100).toFixed(2));
 }
 return {view,play,reply,undo,hint,evaluate,abort(){closed=true;if(searching)engine.cancel()}};
}
