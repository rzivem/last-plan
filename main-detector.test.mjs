import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from './vendor/chess.js';
import {inspectV8,reportV8,referenceV8} from './detector-v8.js';
import {applyDetails,validDetails,planProbe,recordPass,assessProbe} from './main-detector.js';
import {scores,personal,reference} from './priorities.js';
import {comparison} from './realization.js';

function fixture(){
 const b=new Chess();b.move('e4');b.move('d5');
 const best=['e4d5','g8f6','g1f3','e7e6','d2d3','f8e7'];
 const reply=['d5e4','g1f3','g8f6','d2d3','e7e6','f1e2'];
 const m={candidate:'missedGainV7',status:'candidate',cp:120,value:-130,actual:0,delta:2};
 const state={material:m};
 const positions=[2,3].map((i,j)=>{
  const moves=j?reply:best;
  return {i,original:{depth:14},passes:[{depth:16,cp:j?130:120,best:moves[0],engineBest:moves[0],lines:[moves],target:16}]};
 });
 const a={depth:[0,0,16,16],whiteCp:[0,0,120,-130],best:[null,null,best[0],reply[0]],mpv:[[],[],[[best[0],120]],[[reply[0],130]]],
 audit:{positions,checks:[{i:2,before:state,after:state,outcome:'stable'}]}};
 const e={position:b.fen(),ply:2,played:'a2a3',best:best[0],reply:reply[0],cause:'unknown',group:'unknown',loss:20,weight:4,allocations:[{cause:'unknown',group:'unknown',fraction:1}],realization:{version:2,status:'partial',retained:.7,objectiveWeight:4,practicalWeight:2}};
 const row={errors:[e],decisions:20};
 return {id:'a',color:'white',date:1,players:[{rating:800},{rating:820}],analysis:a,sides:[{weaknesses:row},{weaknesses:{errors:[],decisions:0}}],v7:{sides:[{errors:[{ply:2,material:m,decision:{kind:'wide',acceptable:1}}]},{errors:[]}]}};
}
test('confirmed cause is used once, probable transfers exactly half, hypothesis remains unknown',()=>{
 const g=fixture(),row=g.sides[0].weaknesses;
 const detail=inspectV8(g).sides[0].errors;
 assert.equal(detail[0].confidence,'confirmed');assert.ok(validDetails(row,detail));
 const result=applyDetails(row,detail);
 assert.equal(result.errors[0].cause,'missedMaterial');assert.equal(result.errors[0].detectorV8.cause,'missedGainV7');
 assert.equal(scores([result]).rates.tactics,10);
 assert.equal(row.errors[0].cause,'unknown');
 const half=applyDetails(row,[{...detail[0],share:.5,confidence:'probable'}]);
 assert.equal(scores([half]).rates.tactics,5);
 const stat=comparison([half]);
 assert.equal(stat.total.objectiveWeight,4);assert.equal(stat.total.practicalWeight,2);assert.equal(stat.groups.unknown.practicalWeight,1);
 assert.equal(stat.groups.tactics.practicalWeight,1);
 assert.equal(applyDetails(row,[{...detail[0],share:0,confidence:'hypothesis'}]).errors[0].cause,'unknown');
 assert.equal(validDetails(row,[{...detail[0],share:1,confidence:'hypothesis'}]),false);
});
test('smart probe needs paired passed depths and escalates incomplete search; stored evidence must match',()=>{
 const g=fixture(),a=g.analysis;
 const passes=a.audit.positions.map(p=>p.passes[0]);delete a.audit;
 a.depth[2]=a.depth[3]=14;
 const probe=planProbe(g);
 assert.deepEqual(probe.positions.map(p=>p.i),[2,3]);
 for(const [j,p] of passes.entries()){a.depth[j+2]=15;recordPass(probe,j+2,{...p,depth:15},16,15);}
 assert.deepEqual(assessProbe(probe,g,16,[2,3]),[2,3]);
 assert.equal(probe.checks[0].outcome,'inconclusive');
 for(const [j,p] of passes.entries()){a.depth[j+2]=18;recordPass(probe,j+2,{...p,depth:18},18,18);}
 assert.deepEqual(assessProbe(probe,g,18,[2,3]),[]);
 a.audit=probe;assert.equal(inspectV8(g).sides[0].errors[0].confidence,'confirmed');
 assert.equal(planProbe(g),null);
 a.engineBest=[null,null,'b1c3',passes[1].best];
 assert.equal(inspectV8(g).sides[0].errors[0].share,0);
});
function entry(id,opp,w=1){
 return {id,date:id,rating:820,opponentRating:opp,eligible:true,row:{decisions:20,errors:[{ply:0,cause:'fork',group:'awareness',realization:{practicalWeight:w}}]}};
}
test('rating supplement uses closest lower tens and weights both score and opportunities',()=>{
 const e=[...Array.from({length:7},(_,i)=>entry(i,810,1)),entry(20,790,4),entry(21,796,4),entry(22,780,4),entry(23,779),entry(24,699),entry(25,900)];
 const r=personal(e,830),b=r.benchmark;
 assert.equal(b.currentGames,7);assert.deepEqual(b.supplement.map(x=>x.rating),[796,790,780]);
 assert.equal(b.games,10);assert.ok(b.ready);assert.equal(r.priorityScope,'rating');
 const sum=b.supplement.reduce((n,x)=>n+x.factor,0);
 assert.ok(Math.abs(b.decisions-20*(7+sum))<1e-8);
 assert.ok(Math.abs(b.observed-100*(7+4*sum)/(20*(7+sum)))<1e-8);
 assert.equal(b.supplement[2].factor,2**(-2/5));
 assert.equal(b.currentMean,referenceV8[800][0]);
 assert.deepEqual(reference.familyRates.awareness,Object.values(referenceV8).map(x=>x[0]));
});
test('periods use each game once, compare only full groups, and current sample ignores games beyond 100',()=>{
 const list=Array.from({length:23},(_,i)=>entry(i,805,i<3?4:i<13?2:1));
 const p=personal(list,830).periods;
 assert.deepEqual(p.map(x=>x.games),[10,10,3]);
 assert.equal(p[0].per100,5);assert.equal(p[1].per100,10);assert.equal(p[0].delta,-5);
 assert.equal(p[1].delta,undefined);assert.equal(p[2].complete,false);
 const recent=Array.from({length:100},(_,i)=>entry(i+1,901));
 assert.equal(personal([entry(0,800),...recent],830).benchmark.games,0);
});
test('same practice metric as the research site for a paired candidate',()=>{
 const g=fixture();g.v8=inspectV8(g);
 const local=[applyDetails(g.sides[0].weaknesses,g.v8.sides[0].errors)];
 const research=reportV8([g]);
 assert.deepEqual(scores(local).rates,research.training.families);
});
