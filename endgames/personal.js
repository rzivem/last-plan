import {Chess} from '../vendor/chess.js';
import {resultOf} from '../profile-data.js?v=5';
import {colorName,material,outcome,uci,practice} from './core.js';
import {key,lookup,advanced,probe,choices} from './advanced.js?v=3';
import {patterns,evidenceFor,progress} from './history.js?v=2';
import {group} from './repeat.js';

export function eligible(g){
 return !!g&&Array.isArray(g.moves)&&['white','black'].includes(g.color)&&
   ['win','draw','loss'].includes(resultOf(g))&&[undefined,null,'pgn','chesscom'].includes(g.source)&&
   !g.training&&!g.practice&&!['endgame','opening','training','puzzle','practice','repertoire'].includes(g.mode)&&!g.startFen;
}
const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
const file=p=>p.x===0||p.x===7;
const plain=sign=>sign>0?'win':sign===0?'draw':'loss';
const value=(r,me)=>!r.winner?0:r.winner===me?1:-1;
const pieceCount=fen=>fen.split(' ')[0].replace(/[^a-z]/gi,'').length;
export function library(lessons,table,lines={}){
 return {lessons,table,lines,byId:new Map(lessons.map(t=>[t.id,t])),ids:patterns(lessons,lines)};
}
// Only an actual match to the lesson position can label a named setup.
// A related example is explicitly presented as a suggested lesson.
export function related(fen,goal){
 const [rows,turn]=fen.split(' '),us=[],them=[];
 let i=0;
 for(const ch of rows){
   if(ch==='/')continue;
   if(+ch){i+=+ch;continue}
   const mine=(ch===ch.toUpperCase())===(turn==='w');
   (mine?us:them).push({p:ch.toLowerCase(),x:i%8,y:turn==='w'?7-(i>>3):i>>3});i++;
 }
 const types=a=>a.map(x=>x.p).filter(x=>x!=='k').sort().join('');
 const a=types(us),b=types(them),mine=k=>us.find(t=>t.p===k),opp=k=>them.find(t=>t.p===k);
 const k=mine('k'),d=opp('k'),p=mine('p'),q=opp('p');
 if(!k||!d||(!a&&!b))return;
 if(!b){
   if(a==='p'){
     if(p.y===6&&d.y===7&&p.x===d.x)return 'seventh';
     if(p.y===6)return 'promote';
     if(file(p))return 'break';
     if(distance(d,{x:p.x,y:7})>7-p.y)return p.y===1?'double':'run';
     if(k.y>=5&&k.y>p.y)return 'sixth';
     return k.y>p.y?'keys':'escort';
   }
   if(a==='q')return distance(k,d)<=2?'contact':'approach';
   if(a==='r')return distance(k,d)<=2?'rookmate':'rookking';
   if(a==='rr')return 'adv-wall';
   if(a==='bb')return 'adv-pair';
   if(a==='bn')return 'adv-bncenter';
   if(a==='pp'){
     const ps=us.filter(t=>t.p==='p');
     return Math.abs(ps[0].x-ps[1].x)<=1?'adv-pp':'adv-distant';
   }
   if(a==='bp'){
     const bishop=mine('b');
     if(file(p)&&(bishop.x+bishop.y)%2===(p.x+7)%2)return 'adv-right';
     return 'adv-bishopcover';
   }
   if(a==='np')return 'adv-knightpass';
   if(a==='pr')return 'adv-rookpawn';
 }
 if(!a){
   if(b==='p'){
     if(distance(k,q)===1&&distance(q,d)>1)return 'take';
     if(file(q))return 'rim';
     if(Math.abs(k.x-q.x)>1)return 'square';
     if(k.x===d.x&&Math.abs(k.y-d.y)===2)return 'opposition';
     return 'block';
   }
   if((b==='q'||b==='r')&&distance(k,opp(b))===1)return 'loose';
   if(b==='bp'&&file(q)&&(opp('b').x+opp('b').y)%2!==q.x%2)return 'adv-wrong';
 }
 if(a==='q'&&b==='p')return file(q)?'adv-queencheck':[2,5].includes(q.x)?'adv-queencross':[1,6].includes(q.x)?'adv-queenknight':'adv-queenpawn';
 if(a==='p'&&b==='q'&&p.y===6)return file(p)?'adv-queenrook':[2,5].includes(p.x)?'adv-queenbishop':null;
 if(a==='r'&&b==='p')return goal==='win'?'adv-cutoff':q.y===1?'adv-rookrun':'adv-behind';
 if(a==='n'&&b==='p')return file(q)?'adv-ntrap':'adv-knightstop';
 if(a==='b'&&b==='p')return file(q)?'adv-bishopstop':'adv-bishoptrade';
 const pair={'r/b':'adv-rookbishop','r/n':'adv-rookknight','n/r':'adv-rknight','b/r':'adv-rbishop','q/r':'adv-qrook','q/n':'adv-qknight','q/b':'adv-qbishop','q/q':'adv-qsave','r/r':'adv-rswap'};
 if(pair[a+'/'+b])return pair[a+'/'+b];
 if(/^[pr]+$/.test(a)&&/^[pr]+$/.test(b)&&mine('r')&&opp('r')){
   if(p&&(!q||goal==='win')){
     if(file(p)&&p.y>=5)return 'adv-rooklock';
     if(p.y===6&&k.y===7&&k.x===p.x)return 'adv-bridge';
     return p.y>=5?'adv-push':'adv-separate';
   }
   if(q)return file(q)?'adv-lastrow':q.y<=2?'adv-long':'adv-front';
 }
 if(/^p+$/.test(a)&&/^p+$/.test(b)){
   if(p.x===q.x&&q.y===p.y+1)return 'adv-blockade';
   if(distance(k,q)<=1)return 'adv-shoulder';
   return goal==='draw'?'adv-intercept':'adv-race';
 }
 if(q&&mine('n')&&/^[np]+$/.test(a+b)&&(!p||goal==='draw'))return 'adv-knightstop';
 if(q&&mine('b')&&/^[bp]+$/.test(a+b)&&(!p||goal==='draw'))return 'adv-bishoptrade';
 if(p&&mine('n')&&/^[np]+$/.test(a+b))return 'adv-knightpass';
 if(p&&mine('b')&&/^[bp]+$/.test(a+b))return 'adv-bishopcover';
 if(p&&mine('r')&&/^[pr]+$/.test(a+b))return 'adv-rookpawn';
 if(q&&mine('r')&&/^[pr]+$/.test(a+b))return 'adv-cutoff';
 if(mine('q')&&opp('q')&&/^[pq]+$/.test(a+b))return 'adv-qcentral';
 return null;
}
function exactResult(c,m,lib,count){
 const me=c.turn();
 if(count===3&&material(c.fen())){
   const before=value(outcome(c,lib.table),me);
   c.move(uci(m));const after=value(outcome(c,lib.table),me);c.undo();
   return [before,after];
 }
 if(count>5)return;
 const entry=lookup(c,lib.lines);
 if(entry){
   const list=choices(c,entry),played=list.find(x=>x.move.lan===m);
   if(played)return [value(list[0],me),value(played,me)];
 }
}
export function identify(c,g,i,lib,a=g.analysis){
 const fen=c.fen(),n=pieceCount(fen);
 if(n<3||n>10||c.isGameOver()||colorName(c.turn())!==g.color)return null;
 const played=g.moves[i],m=material(fen),match=lib.ids.get(m?m.index:key(fen));
 const direct=match?.lesson||match;
 const exact=exactResult(c,played,lib,n);
 const sign=c.turn()==='w'?1:-1;
 const scores=a?.whiteCp,cls=a?.cls?.[i];
 const cp=Number.isFinite(scores?.[i])?sign*scores[i]:null;
 const after=Number.isFinite(scores?.[i+1])?sign*scores[i+1]:null;
 const mistake=['mistake','blunder','miss','inaccuracy'].includes(cls);
 const before=exact?plain(exact[0]):cp===null?'unknown':cp>=180?'win':cp<=-180?'loss':'draw';
 const loss=exact?(exact[0]>exact[1]?before:null):mistake&&cp!=null&&after!=null&&cp>after?'analysis':null;
 const id=direct?.id||related(fen,before),topic=lib.byId.get(id);
 if(!topic)return null;
 const free=n>7||fen.split(' ')[2]!=='-'||!!exact&&before==='loss';
 const replay=!free;
 const weight=loss==='win'?5:loss==='draw'?4:loss==='analysis'?({blunder:4,miss:3,mistake:2,inaccuracy:1}[cls]):0;
 return {game:g,ply:i,fen,topic,move:g.san?.[i]||played,exact:!!exact,direct:!!direct,before,loss,weight,replay,free,local:!!exact,group:group(topic)};
}
export const reason=e=>({win:'Упущен выигрыш',draw:'Упущена ничья',analysis:'Ошибка по разбору'})[e.loss]||
 (e.direct?'Позиция из урока':'Похожая позиция');
export const notation=e=>(1+Math.floor(e.ply/2))+(e.ply%2?'… ':'. ')+e.move;
export const label=e=>(e.game.opp?.name||'Соперник')+' · '+notation(e);

const memo=new WeakMap();
function scan(g,lib){
 const cached=memo.get(g);
 if(cached&&cached.lib===lib&&cached.analysis===g.analysis&&cached.moves===g.moves&&cached.result===g.result)return cached;
 const events=[],c=new Chess();let count=32;
 if(g.moves.length<22||g.san?.length===g.moves.length&&g.san.filter(s=>typeof s==='string'&&s.includes('x')).length<22)return {events,hits:[]};
 try{
   for(let i=0;i<g.moves.length;i++){
     const u=g.moves[i];
     if(count>10){
       const target=(8-Number(u[3]))*16+u.charCodeAt(2)-97;
       const move=c._moves({square:u.slice(0,2)}).find(m=>m.to===target&&m.promotion===u[4]);
       if(!move)return null;
       if(move.captured)count--;
       c._makeMove(move);if(count===10)c._incPositionCount();continue;
     }
     if(c.isGameOver())return null;
     if(colorName(c.turn())===g.color){
       const e=identify(c,g,i,lib);
       if(e)events.push(e);
     }
     const move=c.move(uci(u));
     if(move.lan!==u)return null;
     if(move.captured)count--;
   }
   if(c.isGameOver()&&(c.isCheckmate()?(colorName(c.turn())===g.color?'loss':'win'):'draw')!==resultOf(g))return null;
 }catch{return null}
 const hits=count<=5?evidenceFor(g,lib.ids,lib.table):[];
 const record={events,hits,analysis:g.analysis,moves:g.moves,result:g.result,lib};
 memo.set(g,record);return record;
}
export async function report(games,lib,book,alive=()=>true){
 const hits=new Map(),types=new Map(),topics=new Map(),examples=[];
 let start=performance.now(),played=0,missed=0;
 const outcomes={win:[0,0],draw:[0,0]};
 for(const [rank,g] of games.entries()){
   if(!alive())return null;
   if(!eligible(g))continue;
   const record=scan(g,lib);
   if(!record)continue;
   for(const hit of record.hits)if(!hits.has(hit.id))hits.set(hit.id,hit);
   const seen=new Set(),byTopic=new Map(),goals=new Set();
   if(record.events.length)played++;
   if(record.events.some(e=>e.loss))missed++;
   const onBoard=!/врем|time.?out|on time|abandon|disconnect/i.test((g.termination||'')+' '+(g.text||''));
   for(const e of record.events){
     if(!seen.has(e.group)){types.set(e.group,(types.get(e.group)||0)+1);seen.add(e.group)}
     if(onBoard&&e.exact&&e.before!=='loss'&&!goals.has(e.before)){
       goals.add(e.before);const pair=outcomes[e.before];pair[1]++;
       if(resultOf(g)==='win'||e.before==='draw'&&resultOf(g)==='draw')pair[0]++;
     }
     const prior=byTopic.get(e.topic.id);
     if(!prior||e.weight>prior.weight||e.weight===prior.weight&&e.replay&&!prior.replay)byTopic.set(e.topic.id,e);
   }
   for(const [id,e] of byTopic){
     if(e.replay||e.free||e.loss)examples.push(e);
     if(!e.loss)continue;
     const item=topics.get(id)||{topic:e.topic,count:0,score:0,example:e};
     item.count++;item.score+=e.weight/(1+rank/50);
     if(e.weight>item.example.weight)item.example=e;
     topics.set(id,item);
   }
   if(performance.now()-start>10){await new Promise(r=>setTimeout(r,0));start=performance.now()}
 }
 const recommendations=[...topics.values()];
 for(const item of recommendations)item.score*=hits.has(item.topic.id)?0.55:book.passed(item.topic.id)?0.8:1;
 recommendations.sort((a,b)=>b.score-a.score);
 examples.sort((a,b)=>b.weight-a.weight);
 return {hits,types,played,missed,outcomes,recommendations,examples};
}
// Only a direct request to play a position may trigger an external probe.
export async function replay(e,lib,hard,signal,remote=probe){
 if(!e.replay)throw Error('Эта позиция недоступна для тренировки.');
 const c=new Chess(e.fen);
 if(pieceCount(e.fen)===3)return practice(e.fen,e.before,lib.table,{hard});
 const entry=lookup(c,lib.lines)||await remote(e.fen,signal);
 if(signal.aborted)throw Error('Отменено');
 const top=choices(c,entry)[0];
 if(!top||top.winner&&top.winner!==c.turn())throw Error('При точной игре соперника позиция проиграна. Выбери другой момент.');
 const goal=top.winner?'win':'draw';
 const local=Object.create(lib.lines);local[key(e.fen)]=entry;
 return advanced(e.fen,goal,lib.table,local,{hard,remote});
}
