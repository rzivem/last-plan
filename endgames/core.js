import {Chess} from '../vendor/chess.js';

export const colorName=s=>s==='w'?'white':'black';
export const uci=u=>({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
const other=s=>s==='w'?'b':'w';
const size=3*32*8192;
export async function loadTables(response){
 if(!response.ok)throw Error('Таблицы недоступны');
 const bytes=new Uint8Array(await response.arrayBuffer());
 const data=bytes.length===size?bytes:new Uint8Array(await new Response(
   new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 if(data.length!==size)throw Error('Повреждены таблицы');
 return data;
}
// Normalize the stronger side to white and mirror the extra piece to files a-d.
export function material(fen){
 const [rows,turn,,,clock]=fen.split(' ');
 let w,b,p,side,piece,i=0;
 for(const ch of rows){
   if(ch==='/')continue;
   if(ch>='1'&&ch<='8'){i+=Number(ch);continue}
   const sq=i++^56;
   if(ch==='K')w=sq;
   else if(ch==='k')b=sq;
   else{
     if(piece)return null;
     piece=ch.toLowerCase();side=ch===piece?'b':'w';p=sq;
   }
 }
 if(!piece||!('qrp'.includes(piece)))return null;
 const flip=(side==='w'?0:56)^((p&7)>3?7:0);
 const k=(side==='w'?w:b)^flip,d=(side==='w'?b:w)^flip,x=p^flip,t=Number(side!==turn);
 const index=(('qrp'.indexOf(piece)*32+(x>>3)*4+x%8)*64+k)*128+d*2+t;
 return {index,k,d,x,t,side,piece,clock:Number(clock)};
}
function raw(c,table){
 const m=material(c.fen());
 if(!m)return {winner:null,dist:0};
 const code=table[m.index];
 return {...m,winner:code?m.side:null,dist:code?code-1:0};
}
// If the 50-move limit is close, pawn moves reset it. Search only the
// reversible prefix, pruning with the distance to a winning promotion.
function inTime(c,table,m,memo){
 if(!m.winner)return false;
 if(m.clock+m.dist<=100)return true;
 if(m.clock>=100||m.piece!=='p')return false;
 const key=m.index*101+m.clock;
 if(memo.has(key))return memo.get(key);
 const ok=move=>{
   c.move(move);
   const v=inTime(c,table,raw(c,table),memo);
   c.undo();return v;
 };
 const moves=c.moves({verbose:true});
 const won=m.t?moves.every(ok):moves.some(ok);
 memo.set(key,won);return won;
}
export function outcome(c,table,memo=new Map()){
 if(c.isCheckmate())return {winner:other(c.turn()),dist:0,finish:'Мат'};
 if(c.isDraw())return {winner:null,dist:0,finish:c.isStalemate()?'Пат':c.isInsufficientMaterial()?'Недостаточно материала':c.isThreefoldRepetition()?'Повторение позиции':'Правило 50 ходов'};
 const m=raw(c,table);
 if(!m.piece)throw Error('Позиция вне учебной базы');
 if(!inTime(c,table,m,memo))m.winner=null;
 return m;
}
export function options(c,table){
 const memo=new Map(),side=c.turn();
 const moves=c.moves({verbose:true}).map(move=>{
   c.move(move);
   const r=outcome(c,table,memo);
   c.undo();
   // Prefer an immediate winning conversion over delaying the promotion.
   const score=r.winner===side?1000-(move.promotion?0:r.dist):r.winner?r.dist-1000:
     r.finish?20:move.piece==='p'?4:0;
   return {move,r,score};
 });
 return moves.sort((a,b)=>b.score-a.score);
}
export function practice(fen,goal,table,{hard=false,random=Math.random}={}){
 const c=new Chess(fen),side=c.turn(),start=outcome(c,table);
 if(start.finish||start.winner!==(goal==='win'?side:null))throw Error('Неверная учебная позиция');
 let hints=0,errors=0,paused=false,plies=[],pending=false;
 const meets=r=>goal==='win'?r.winner===side:r.winner!==other(side);
 function view(){
   const r=outcome(c,table);
   return {fen:c.fen(),side,goal,hard,hints,errors,paused,pending,last:plies.at(-1),moves:Math.ceil(plies.length/2),
     done:!paused&&!!r.finish,success:!paused&&!!r.finish&&meets(r),result:r};
 }
 function pick(bot){
   const list=options(c,table);
   if(!list.length)return null;
   // On a theoretical draw, test the defender by minimizing the number
   // of replies which retain the draw. Never concede the result for a trap.
   if(bot&&hard&&goal==='draw'&&!list[0].r.winner){
     for(const x of list){
       if(x.r.winner)continue;
       if(x.r.finish){x.score=-100;continue}
       c.move(x.move);
       const replies=options(c,table);
       const holds=replies.filter(y=>!y.r.winner);
       x.score=-(holds.length/replies.length)*40-(holds.some(y=>y.r.finish)?20:0)+(x.move.piece==='p'?1:0);
       c.undo();
     }
     list.sort((a,b)=>b.score-a.score);
   }
   const best=list[0],choices=list.filter(x=>x.r.winner===best.r.winner&&
     (x.score===best.score||(bot&&!hard&&x.score>=best.score-4)));
   return bot?choices[Math.floor(random()*choices.length)].move:best.move;
 }
 function hint(){
   if(paused||pending||view().done)return null;
   hints++;return pick(false);
 }
 function push(move){const m=c.move(move);plies.push(m.lan);return m}
 function play(u){
   if(paused||pending||view().done||c.turn()!==side)throw Error('Сейчас ход недоступен');
   const before=outcome(c,table);
   push(uci(u));
   const after=outcome(c,table);
   if(meets(before)&&!meets(after)){errors++;paused=true}
   pending=!paused&&!after.finish;
   return view();
 }
 function resume(){
   if(paused){paused=false;pending=!outcome(c,table).finish}
   return view();
 }
 function reply(){
   if(pending){push(pick(true));pending=false}
   return view();
 }
 function undo(){
   if(plies.length){
     do{c.undo();plies.pop()}while(c.turn()!==side&&plies.length);
     paused=pending=false;
   }
   return view();
 }
 return {view,play,reply,undo,hint,resume};
}
