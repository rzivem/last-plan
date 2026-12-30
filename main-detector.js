import {Chess} from './vendor/chess.js';
import {scanWeaknesses,CAUSES} from './weaknesses.js?v=8';
import {inspectGame} from './detector-v7.js?v=1';
import {inspectV8} from './detector-v8.js?v=1';

const sideOf=g=>g.color==='white'?0:1;
const causeMap={materialLossV7:'giveaway',pawnLossV7:'pawnLine',missedGainV7:'missedMaterial',missedPawnV7:'missedMaterial'};
const known=new Set(['pin','missedPin','fork','missedFork','ignoredThreat','trade']);
export async function inspectSide(g,row=null,fens=null,catalog=null,active=()=>true){
 if(!row)row=await scanWeaknesses(g,{catalog,active});
 if(!row||!active())return null;
 if(!fens){
  const c=new Chess();fens=[c.fen()];
  for(const u of g.moves){c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});fens.push(c.fen());}
 }
 const i=sideOf(g),sides=[0,1].map(j=>({weaknesses:j===i?row:{errors:[]}}));
 const game={...g,sides};
 game.v7=await inspectGame(game,fens,active);
 return game.v7?game:null;
}
export async function detectSide(g,row,catalog,active=()=>true){
 const game=await inspectSide(g,row,null,catalog,active);
 return game?inspectV8(game).sides[sideOf(g)].errors:null;
}
export function validDetails(row,details){
 return Array.isArray(details)&&details.length===row.errors.length&&details.every((d,i)=>{
  const e=row.errors[i];
  if(d?.ply!==e.ply)return false;
  if(e.cause!=='unknown'&&e.cause!=='endError')return ['baseline','review'].includes(d.confidence)&&d.share===1&&d.cause===e.cause;
  if(d.share===0)return ['hypothesis','unknown'].includes(d.confidence);
  return (d.share===1&&d.confidence==='confirmed'||d.share===.5&&d.confidence==='probable')&&
   Object.hasOwn(causeMap,d.cause)&&CAUSES[causeMap[d.cause]][0]===d.group;
 });
}
// Keep the v6 record in the cache. Use existing cause IDs for practice and
// comments, and preserve the more precise v8 cause and confidence in exports.
export function applyDetails(row,details){
 if(!validDetails(row,details))throw Error('Некорректная классификация v8');
 return {...row,detectorVersion:8,errors:row.errors.map((e,i)=>{
  const d=details[i],cause=causeMap[d.cause];
  if(!cause||!d.share||!['unknown','endError'].includes(e.cause))return {...e,detectorV8:d};
  const group=CAUSES[cause][0],source=group==='material'?'reply':'best';
  const allocations=[{cause,group,fraction:d.share}];
  if(d.share<1)allocations.push({cause:'unknown',group:'unknown',fraction:1-d.share});
  return {...e,cause,group,source,allocations,action:null,measured:false,detectorV8:d,baselineCause:e.cause};
 })};
}
function evidence(game){
 const j=sideOf(game);
 return new Map(game.sides[j].weaknesses.errors.map((e,i)=>{
  const d=game.v7.sides[j].errors[i];
  return [e.ply,{cause:e.cause,loss:e.loss,material:d.material,decision:d.decision.kind,
   shared:!!d.alternatives?.shared?.length,only:d.decision.acceptable===1}];
 }));
}
function original(a,i){
 return {whiteCp:a.whiteCp[i],best:a.best[i],mpv:a.mpv[i],depth:a.depth?.[i]};
}
function inconsistent(a,i){
 return !!(a.engineBest?.[i]&&a.engineBest[i]!==a.best[i])||
  (a.mpvDepths?.[i]||[]).some(d=>d!==a.depth[i]);
}
export function planProbe(game){
 const a=game.analysis,checks=[];
 for(const [i,before] of evidence(game)){
  if(!a.best[i]||!a.best[i+1])continue;
  if(!before.material?.candidate&&!(before.loss>=10&&(known.has(before.cause)||inconsistent(a,i)||inconsistent(a,i+1))))continue;
  // Deep mode may already have reached 18 on both positions. Do not spend
  // another search at the same or shallower depth merely to produce a label.
  if(Math.min(a.depth[i]||0,a.depth[i+1]||0)>=18)continue;
  checks.push({i,before,indices:[i,i+1],rounds:[]});
 }
 if(!checks.length)return null;
 const targets=[...new Set(checks.flatMap(x=>x.indices))];
 return {version:1,mode:'smart-v8',checks,positions:targets.map(i=>({i,original:original(a,i),passes:[]}))};
}
export function recordPass(probe,i,r,target,usedDepth){
 const pos=probe.positions.find(x=>x.i===i);
 if(!pos||!r)return;
 pos.passes.push({depth:r.depth,cp:r.cp,best:r.best,engineBest:r.engineBest,lines:r.lines,target});
 pos.usedDepth=usedDepth;
}
export function assessProbe(probe,game,target,requested){
 const a=game.analysis,now=evidence(game),next=new Set();
 for(const x of probe.checks){
  const after=now.get(x.i)||null,before=x.before,flags=[];
  if(before.cause!==after?.cause)flags.push(after?'cause':'removed');
  if(before.material?.candidate!==after?.material?.candidate||before.material?.status!==after?.material?.status||
   before.material?.delta!==after?.material?.delta)flags.push('material');
  if(before.decision!==after?.decision||before.only!==after?.only)flags.push('decision');
  if(before.shared!==after?.shared)flags.push('shared');
  if(Math.abs(before.loss-(after?.loss||0))>=5)flags.push('loss');
  const positions=x.indices.map(i=>probe.positions.find(p=>p.i===i));
  if(positions.some(p=>p.original.best!==a.best[p.i]))flags.push('best');
  if(positions.some(p=>Math.abs(p.original.whiteCp-a.whiteCp[p.i])>=100))flags.push('evaluation');
  if(positions.some(p=>p.original.mpv?.[1]?.[0]!==a.mpv[p.i]?.[1]?.[0]))flags.push('alternative');
  const failed=positions.some(p=>{
   const last=p.passes.at(-1);
   return !last||last.depth<last.target||last.engineBest!==last.best||inconsistent(a,p.i)||p.usedDepth!==a.depth[p.i];
  });
  x.after=after;x.flags=flags;x.outcome=failed?'inconclusive':flags.some(f=>f!=='alternative'&&f!=='best')?'changed':'stable';
  if(x.indices.some(i=>requested.includes(i)))x.rounds.push({depth:target,after,flags});
  if(target===16&&(failed||flags.some(f=>f!=='alternative')))for(const i of x.indices)next.add(i);
 }
 return [...next];
}
