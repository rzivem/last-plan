import {Chess} from './vendor/chess.js';
import {root,key,turn} from './repertoire.js?v=2';

const day=86400000;
export const intervals=[1,3,7,14,30,60];
export const signature=moves=>[...moves].sort().join(' ');

// Breadth-first traversal gives a single shortest route to a position even after a transposition.
export async function positions(graph,color,active=()=>true,notes=[]){
  const cards=new Map(),seen=new Set(),queue=[[root,[]]];
  let tick=performance.now();
  for(const [k,path] of queue){
    if(!active())return;
    if(seen.has(k)||!graph[k])continue;
    seen.add(k);
    if(graph[k].note)notes.push({k,path});
    if(!graph[k].moves.length)continue;
    const c=new Chess(k+' 0 1'),moves=graph[k].moves;
    if(turn(c)===color)cards.set(k,{k,path,answers:signature(moves),attempts:0,hits:0,streak:0,last:0,due:0});
    for(const u of moves){
      c.move(u);const next=key(c);
      if(!seen.has(next))queue.push([next,path.concat(u)]);
      c.undo();
    }
    if(performance.now()-tick>12){await new Promise(r=>setTimeout(r,0));tick=performance.now()}
  }
  return cards;
}

// The original release kept totals and exceptions. Use it only when each decision
// can be matched to the record, never treating a move outside the book as a miss.
function legacy(h,cards){
  const c=new Chess(),out=[],events=new Map();
  for(const e of h.events)if(e.mine&&!events.has(e.i))events.set(e.i,e);
  for(let i=0;i<h.path.length;i++){
    const k=key(c),u=h.path[i],card=cards.get(k),e=events.get(i);
    if(i>=h.start&&turn(c)===h.color&&card){
      if(e&&signature(e.expected)!==card.answers)return [];
      if(!e&&!card.answers.split(' ').includes(u))return [];
      out.push({k,answers:card.answers,hit:!e});
    }
    c.move(u);
  }
  return out.length===h.tested&&out.filter(a=>a.hit).length===h.hits?out:[];
}

export function update(card,hit,date){
  card.attempts++;
  if(hit)card.hits++;
  // Replaying the same line several times today must not skip several intervals.
  if(!hit){card.streak=0;card.due=date+600000}
  else if(!card.streak||date>=card.due){
    card.streak++;
    card.due=date+day*intervals[Math.min(card.streak,intervals.length)-1];
  }
  card.last=date;card.correct=hit;
}
export async function progress(cards,history,color,active=()=>true){
  let tick=performance.now();
  for(const h of history.filter(x=>x.color===color&&x.tested).sort((a,b)=>a.date-b.date)){
    if(!active())return;
    for(const a of h.decisions??legacy(h,cards)){
      const card=cards.get(a.k);
      if(card?.answers===a.answers)update(card,a.hit,h.date);
    }
    if(performance.now()-tick>12){await new Promise(r=>setTimeout(r,0));tick=performance.now()}
  }
  return cards;
}
export function queueFor(cards,now=Date.now(),kind='due'){
  const priority=a=>!a.attempts?2:!a.correct?0:1;
  return [...cards.values()].filter(a=>kind==='weak'?a.hits<a.attempts&&a.streak<2:kind==='new'?!a.attempts:
    kind==='all'||a.due<=now).sort((a,b)=>priority(a)-priority(b)||
    (a.hits/a.attempts-b.hits/b.attempts)||a.due-b.due||(b.games||0)-(a.games||0)||a.path.length-b.path.length);
}

// Literal pawn patterns only. No evaluation of playing strength or opening quality.
export function structures(fen){
  const rows=fen.split(' ')[0].split('/'),tags=[];
  const white=[],black=[];
  for(let i=0;i<8;i++){
    let file=0;
    for(const piece of rows[i]){
      if(piece==='P')white.push(file*10+8-i);
      if(piece==='p')black.push(file*10+8-i);
      file+=Number(piece)||1;
    }
  }
  const has=(p,...s)=>s.every(x=>p.includes(x)),absent=(p,...files)=>!p.some(s=>files.includes(Math.floor(s/10)));
  for(const [p,rank,who] of [[white,4,'белые'],[black,5,'чёрные']]){
    if(has(p,30+rank)&&absent(p,2,4))tags.push('Изолированная d-пешка · '+who);
    if(has(p,20+rank,30+rank)&&absent(p,1,4))tags.push('Висячие пешки c и d · '+who);
  }
  if(has(white,34,43)&&has(black,26,35)&&absent(white,2)&&absent(black,4))tags.push('Карлсбадская структура');
  if(has(white,24,44)&&absent(white,3)&&absent(black,2)&&(has(black,46)||has(black,47)))
    tags.push('Центр Мароци');
  if(has(white,34,45)&&has(black,35,46))tags.push('Цепь французского типа');
  if(has(white,35,44)&&has(black,36,45))tags.push('Цепь староиндийского типа');
  if(absent(white,3,4)&&absent(black,3,4))tags.push('Открытый центр');
  if(white.some(x=>[34,35].includes(x)&&black.includes(x+1))&&white.some(x=>[44,45].includes(x)&&black.includes(x+1)))
    tags.push('Закрытый центр');
  return tags;
}
