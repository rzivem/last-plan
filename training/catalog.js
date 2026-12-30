import {Chess} from '../vendor/chess.js';
import {collectPuzzles,families} from '../puzzles.js?v=4';
import {phaseOf} from '../openings.js?v=3';
import {CAUSES} from '../weaknesses.js?v=8';
import {explain} from './plans.js';
export {families};

const affinity={
 fork:['fork','missedFork'],pin:['pin','missedPin'],skewer:['skewer','missedSkewer'],
 discoveredAttack:['discovery','missedDiscovery'],trappedPiece:['allowedTrap','missedTrap'],
 interference:['removedGuard'],hangingPiece:['hanging','missedMaterial'],intermezzo:['allowedIntermezzo','missedIntermezzo'],
 mateIn1:['allowedMate','missedMate'],mate:['allowedForcedMate','missedForcedMate'],
 development:['lag'],trade:['trade'],gambit:['gambit'],kingActivity:['kingEntry','opposition'],
 '14.3':['outpost'],'19.10':['opposition'],'14.12':['invasion'],'16.1':['shield'],'11.1':['lag']
};
export function related(t){
 if(t.cause)return [t.cause];
 return [...new Set(t.tags.flatMap(k=>{
  const a=affinity[k]||[];
  return a.length===2&&t.kind==='tactic'?[a[t.defense?0:1]]:a;
 }).filter(k=>Object.hasOwn(CAUSES,k)))];
}
const match=(v,x)=>!v||v==='all'||(Array.isArray(v)?v.includes(x):v===x);
export function matches(t,f={}){
 return ['source','kind','group','phase','level'].every(k=>match(f[k],t[k]))&&
  (!f.cause||f.cause==='all'||related(t).includes(f.cause))&&
  (!f.tag||t.tags.includes(f.tag)||t.events?.includes(f.tag))&&
  (!f.multi||t.routes.every(r=>r.moves.length>1));
}
async function load(name,signal){
 const r=await fetch(new URL('./bank/'+name+'.json',import.meta.url),{signal});
 if(!r.ok)throw Error('Не удалось загрузить задачи '+name);
 return r.json();
}
export async function catalog(filters={},signal){
 const index=await load('index',signal);
 const entries=index.filter(e=>match(filters.source,e.source)&&e.groups.some(g=>match(filters.group,g))&&
   e.levels.some(l=>match(filters.level,l))&&(e.source==='book'||match(filters.kind,e.source==='game'?'strategy':'tactic')));
 return (await Promise.all(entries.map(e=>load(e.name,signal)))).flat().filter(t=>matches(t,filters));
}
export function fromPersonal(t){
 const phase=phaseOf(t.fen,t.ply),c=new Chess(t.fen),moves=[];
 const pv=t.pv?.[0]===t.best?t.pv:[t.best];
 for(const u of pv.slice(0,5)){
  try{c.move(u);moves.push(u)}catch{break}
  if(c.isGameOver())break;
 }
 if(!(moves.length%2))moves.pop();
 if(!moves.length)return null;
 const plan=['position','material'].includes(t.group)&&!t.defense?explain(t.fen,t.best,t.lines):null;
 if(plan){
  const routes=[{moves:[t.best],...plan}];
  for(const [u,cp] of t.lines.slice(1)){
   if(!Number.isFinite(cp)||cp>t.cp||t.cp-cp>20)continue;
   try{const p=explain(t.fen,u,t.lines);if(p&&p.id!==plan.id)routes.push({moves:[u],...p})}catch{}
  }
  if(routes.length>1)return {...t,phase,source:'personal',kind:'strategy',tags:[t.cause,plan.id],routes,level:null};
 }
 // A missing continuation stays a personal review, never a made-up forced line.
 return {...t,phase,source:'personal',kind:'tactic',tags:[t.cause],routes:[{moves}],level:null};
}
export async function personal(snapshot,username,active=()=>true){
 const raw=await collectPuzzles(snapshot,username,active);
 if(!raw)return null;
 const out=[];let start=performance.now();
 for(const t of raw){
  if(!active())return null;
  try{const row=fromPersonal(t);if(row)out.push(row)}catch{}
  if(performance.now()-start>16){await new Promise(r=>setTimeout(r,0));start=performance.now()}
 }
 return out;
}

// Exponential race without replacement. Normalize within each source so
// ten thousand tactics cannot drown out a handful of personal positions.
export function shuffle(pool,priorities=[],random=Math.random){
 const counts=new Map(),causes=new Set(priorities.map(p=>p.cause)),groups=new Set(priorities.map(p=>p.family||p.group));
 for(const t of pool)counts.set(t.source,(counts.get(t.source)||0)+1);
 return pool.map(t=>{
  const exact=related(t).some(k=>causes.has(k));
  const reinforced=t.support?.some(k=>t.tags.includes(k)&&causes.has(affinity[k]?.[t.defense?0:1]));
  const factor=reinforced?7:exact?5:groups.has(t.group)?2:1;
  const w=t.source==='personal'?3+Math.min(5,Math.max(0,t.weight||0)):1;
  return {t,key:-Math.log(1-random())*counts.get(t.source)/(w*factor)};
 }).sort((a,b)=>a.key-b.key).map(x=>x.t);
}

// Reverse exercises are opt-in. Avoid showing a punishment immediately
// before its prevention exercise when combining multiple collections.
export async function selection({snapshot,username='',filters={},signal}={}){
 const f={...filters,source:filters.source??['personal','game','book','lichess']};
 const own=snapshot&&match(f.source,'personal')?
   await personal(snapshot,username,()=>!signal?.aborted):[];
 signal?.throwIfAborted();
 const bank=match(f.source,'personal')&&f.source==='personal'?[]:await catalog(f,signal);
 const reverse=new Set(bank.filter(t=>t.source==='reverse').map(t=>t.id.slice(4)));
 const unique=new Map();
 for(const t of [...own.filter(t=>matches(t,f)),...bank]){
  if(t.source==='lichess'&&reverse.has(t.id.slice(3)))continue;
  const key=t.fen.split(' ').slice(0,4).join(' ');
  if(!unique.has(key))unique.set(key,t);
 }
 return {pool:[...unique.values()],priorities:snapshot?.weaknesses?.summary?.player?.priorities||[]};
}

