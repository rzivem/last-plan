import {key,lookup} from './advanced.js';
import {Chess} from '../vendor/chess.js';
import {resultOf} from '../profile-data.js?v=5';
import {material,outcome,uci,colorName} from './core.js';

// Training may only set read/passed. Evidence is derived from the current
// game collection so removing a game also removes its credit.
export function progress(storage,user){
 const key='lp.endgames.1:'+String(user||'local').toLowerCase();
 let data={};
 try{const saved=JSON.parse(storage.getItem(key));if(saved&&typeof saved==='object'&&!Array.isArray(saved))data=saved}catch{}
 function mark(id,variant){
   const old=data[id]?.passed;
   const passed=new Set(Array.isArray(old)?old:[]);
   if(Number.isInteger(variant)&&variant>=0&&variant<3)passed.add(variant);
   data[id]={read:true,passed:[...passed]};
   try{storage.setItem(key,JSON.stringify(data));return true}catch{return false}
 }
 return {mark,passed:id=>data[id]?.passed?.length||0,status:(id,evidence)=>
   evidence?.has(id)?'Закреплено':data[id]?.passed?.length?'Пройдено':data[id]?.read?'Изучено':''};
}
export function patterns(lessons,lines={}){
 const ids=new Map();
 for(const l of lessons)for(const fen of l.positions){
   if(l.group){
     const entry=lookup(new Chess(fen),lines);
     if(entry)ids.set(key(fen),{lesson:l,move:entry[0]});
   }else{
     const index=material(fen).index;
     if(!ids.has(index))ids.set(index,l);
   }
 }
 return ids;
}
function themes(m,move,r,ids){
 const found=new Set();
 const lesson=ids.get(m.index);
 if(lesson&&((lesson.goal==='draw')===!!m.t))found.add(lesson.id);
 if(!m.t&&r.finish==='Мат'){
   if(m.piece==='r')found.add('rookmate');
   if(m.piece==='q'){
     const x=move.to.charCodeAt(0)-97,y=+move.to[1]-1;
     const king=move.after.split(' ')[0];
     let n=0;
     for(const ch of king){
       if(ch=== (m.side==='w'?'k':'K'))break;
       if(ch!=='/')n+=Number(ch)||1;
     }
     if(move.piece==='q')found.add(Math.max(Math.abs(x-n%8),Math.abs(y-(7-(n>>3))))===1?'contact':'edge');
   }
 }
 if(!m.t&&move.promotion&&r.winner===m.side)found.add('promote');
 if(m.t&&move.captured&&r.finish==='Недостаточно материала')found.add(m.piece==='p'?'take':'loose');
 return found;
}
export function evidenceFor(game,ids,table){
 const result=resultOf(game),moves=game.moves;
 if(!['win','draw'].includes(result)||!['white','black'].includes(game.color)||
    !Array.isArray(moves)||moves.length<27||!['pgn','chesscom',undefined,null].includes(game.source)||
    game.training||game.practice||game.mode==='opening'||game.mode==='endgame'||
    /врем|time.?out|on time|abandon|disconnect/i.test((game.termination||'')+' '+(game.text||'')))return [];
 if(game.san?.length===moves.length&&game.san.filter(s=>typeof s==='string'&&s.includes('x')).length<27)return [];
 const c=new Chess(),hits=new Map();
 let pieces=32;
 try{
   for(let i=0;i<moves.length;i++){
     if(c.isGameOver())return [];
     const mine=colorName(c.turn())===game.color;
     const m=pieces===3&&mine?material(c.fen()):null;
     const before=m?outcome(c,table):null;
     const exact=mine&&pieces>=4&&pieces<=5?ids.get(key(c.fen())):null;
     const move=c.move(uci(moves[i]));
     if(exact&&move.lan===exact.move&&(result==='win'||exact.lesson.goal==='draw')){
       const id=exact.lesson.id;
       hits.set(id,{id,game,ply:i,move:move.san});
     }
     if(move.lan!==moves[i])return [];
     if(move.captured)pieces--;
     if(!m)continue;
     const r=outcome(c,table);
     if(m.t?before.winner||r.winner:result!=='win'||!before.winner||!r.winner){
       hits.clear();continue;
     }
     // A win must make progress. Passing a turn in an already won ending
     // or accepting a draw without playing a move earns no evidence.
     if(!m.t&&!move.promotion&&r.dist>=before.dist)continue;
     for(const id of themes(m,move,r,ids))if(!hits.has(id))hits.set(id,{id,game,ply:i,move:move.san});
   }
   if(c.isGameOver()&&(c.isCheckmate()?(result!=='win'||colorName(c.turn())===game.color):result!=='draw'))return [];
   if(!c.isGameOver()&&pieces===3){
     const finish=outcome(c,table);
     if(result==='win'?!finish.winner||colorName(finish.winner)!==game.color:finish.winner)return [];
   }
 }catch{return []}
 return [...hits.values()];
}
export async function collect(games,lessons,table,alive,lines){
 const ids=patterns(lessons,lines),found=new Map();
 let start=performance.now();
 for(const g of games){
   if(!alive())return found;
   for(const hit of evidenceFor(g,ids,table))if(!found.has(hit.id))found.set(hit.id,hit);
   if(performance.now()-start>10){await new Promise(r=>setTimeout(r,0));start=performance.now()}
 }
 return found;
}
