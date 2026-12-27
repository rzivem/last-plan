import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from './vendor/chess.js';
import {scanWeaknesses, summarizeWeaknesses, weightOf, assessPosition} from './weaknesses.js';
import catalog from './opening-names.json' with {type:'json'};
function pos(sans,played,best,reply,cp=0,after=-500,lines=[[best,cp]]) {
  const c=new Chess();for(const s of sans)c.move(s);
  return {fen:c.fen(),played,best,reply,cp,after,lines,ply:sans.length};
}
const hanging=pos(['e4','e5','Qh5','Nf6'],'a2a3','h5e5','f6h5',0,-900);
test('ignoring a queen attack counts once, even when the opponent did not take',()=>{
  const r=assessPosition(hanging);
  assert.equal(r.cause,'ignoredThreat');assert.equal(r.group,'awareness');
  assert.ok(r.loss>46&&r.loss<47);assert.ok(r.opportunities.includes('ignoredThreat'));
  assert.equal(r.reply,'f6h5');
});
test('saving the queen is an opportunity without an error',()=>{
  const r=assessPosition({...hanging,played:'h5e5',reply:null,after:0});
  assert.equal(r.weight,0);assert.ok(r.opportunities.includes('ignoredThreat'));
});
test('same-search score takes precedence, including for a correct sacrifice',()=>{
  assert.equal(assessPosition({...hanging,lines:[['h5e5',0],['a2a3',-5]]}).weight,0);
});
test('missed mate and allowed mate are different causes',()=>{
  const a=assessPosition(pos(['f3','e5','g4'],'b8c6','d8h4','b1c3',99900,0));
  assert.equal(a.cause,'missedMate');assert.equal(a.group,'tactics');
  const b=assessPosition(pos(['f3','e5'],'g2g4','e2e4','d8h4',0,-99900));
  assert.equal(b.cause,'allowedMate');assert.equal(b.group,'king');
});
test('nonlinear weight and minimum loss',()=>{
  assert.equal(weightOf(1.99),0);assert.equal(weightOf(10),1);
  assert.ok(Math.abs(weightOf(40)-6.062866)<.0001);
});
function fixture(){
  const moves=['e2e4','e7e5','d1h5','g8f6','a2a3','b8c6'];
  const best=['e2e4','e7e5','d1h5','g8f6','h5e5','f6h5','h5e5'];
  const whiteCp=[0,0,0,0,0,-900,0];
  return {id:3,moves,color:'white',analysis:{v:4,best,whiteCp,mpv:best.map((u,i)=>[[u,i%2?-whiteCp[i]:whiteCp[i]]])}};
}
test('only player moves, no mutation, opening attached, no double counting',async()=>{
  const g=fixture(),before=structuredClone(g);
  const result=await scanWeaknesses(g,{catalog});
  assert.deepEqual(g,before);assert.equal(result.errors.length,1);
  assert.equal(result.errors[0].ply,4);assert.ok(result.errors[0].opening);
  assert.equal(result.errors[0].cause,'ignoredThreat');
  const report=summarizeWeaknesses([result]);
  assert.equal(report.groups.awareness.sharePercent,100);
  assert.equal(report.groups.awareness.games,1);
  assert.equal(report.totalWeight,result.errors[0].weight);
  assert.equal(report.causes.ignoredThreat.ratePercent,100);
  assert.equal(report.causes.ignoredThreat.errors,1);
  assert.equal(report.causes.ignoredThreat.games,1);
  assert.equal(report.decisions,3);
});
test('black POV, damaged cache, cancellation and empty history',async()=>{
  const g=fixture();g.color='black';
  const r=await scanWeaknesses(g);assert.deepEqual(r.errors.map(e=>e.ply),[5]);
  assert.equal(r.errors[0].cause,'missedMaterial');
  assert.equal(await scanWeaknesses(g,{active:()=>false}),null);
  g.analysis.mpv[2]=[];assert.equal(await scanWeaknesses(g),null);
  assert.equal(await scanWeaknesses({moves:[]}),null);
  assert.equal(summarizeWeaknesses([]).totalWeight,0);
});
test('a move allowing a knight fork is counted even if the opponent misses it',()=>{
  const fen='4k3/8/8/8/3n4/8/8/R3K2R w - - 0 1';
  const p={fen,played:'h1h3',best:'e1d2',reply:'d4c2',cp:0,after:-450,lines:[['e1d2',0]]};
  // On h2 the rook can take the checking knight on c2.
  assert.notEqual(assessPosition({...p,played:'h1h2'}).cause,'fork');
  const r=assessPosition(p);
  assert.equal(r.cause,'fork');
  assert.ok(r.opportunities.includes('fork'));
  const saved=assessPosition({...p,played:'e1d2',reply:null,after:0});
  assert.ok(saved.opportunities.includes('fork'));
  assert.equal(saved.weight,0);
});
test('a pawn attacking only the early queen is not a fork',()=>{
  const p=pos(['e4','e5','Bc4','Nc6'],'d1h5','g1f3','g7g6',0,-100);
  // The pawn attacks just the queen. No fork attribution.
  assert.notEqual(assessPosition(p).cause,'fork');
});
test('an actual mate ends the game without a spurious loss',()=>{
  const p=pos(['f3','e5','g4'],'d8h4','d8h4',null,99900,100000);
  assert.equal(assessPosition(p).weight,0);
});
test('skip malformed and duplicate root evaluations',async()=>{
  const g=fixture();g.analysis.mpv[0].push(['e2e4',-900]);
  assert.equal(await scanWeaknesses(g),null);
});
test('early queen directly lost to a bishop splits one budget 80/20',()=>{
  const p=pos(['e4','d5'],'d1g4','b1c3','c8g4',0,-900);
  const r=assessPosition(p);
  assert.equal(r.cause,'hanging');
  assert.deepEqual(r.allocations.map(x=>[x.cause,x.fraction]),[['hanging',0.8],['queen',0.2]]);
  const report=summarizeWeaknesses([{version:1,decisions:1,counts:{},errors:[r]}]);
  assert.ok(Math.abs(report.groups.awareness.sharePercent-80)<1e-8);
  assert.ok(Math.abs(report.groups.opening.sharePercent-20)<1e-8);
  assert.equal(report.totalWeight,r.weight);
});
test('opportunity frequency differs from share and from raw error count',async()=>{
  const first=fixture(),second=fixture();second.id=4;
  second.moves=second.moves.slice(0,4).concat('h5e5');
  second.analysis.best=second.analysis.best.slice(0,5).concat('f8e7');
  second.analysis.whiteCp=Array(6).fill(0);second.analysis.mpv=second.analysis.best.map(u=>[[u,0]]);
  const {analyzeWeaknesses}=await import('./weaknesses.js');
  const r=await analyzeWeaknesses([first,second,{color:'black',moves:[]}]);
  assert.equal(r.summary.analyzedGames,2);assert.equal(r.summary.skipped,1);
  assert.equal(r.summary.causes.ignoredThreat.ratePercent,50);
  assert.equal(r.summary.causes.ignoredThreat.games,1);
  assert.equal(r.summary.causes.ignoredThreat.sharePercent,100);
  assert.equal(r.summary.causes.ignoredThreat.opportunityGames,2);
  assert.equal(r.summary.causes.passive.ratePercent,null);
  assert.equal(r.summary.errors,1);
  assert.equal(await analyzeWeaknesses([first],{active:()=>false}),null);
});
test('a weak unclassified opening move stays unknown and is still included',()=>{
  const r=assessPosition(pos(['e4','e5'],'f2f3','g1f3','g8f6',0,-50));
  assert.equal(r.group,'unknown');assert.ok(r.weight>0);
});
test('stalemating instead of keeping the win is an endgame error',()=>{
  const r=assessPosition({fen:'k7/8/2K5/8/1Q6/8/8/8 w - - 0 1',played:'b4b6',best:'b4b5',
    cp:850,after:0,lines:[['b4b5',850]]});
  assert.equal(r.cause,'stalemate');
});
test('a direct threat still present after the best move is not a measured opportunity to save that piece',()=>{
  const p={...hanging,best:'b1c3',lines:[['b1c3',0]]};
  const r=assessPosition(p);
  assert.ok(!r.opportunities.includes('ignoredThreat'));
  assert.notEqual(r.cause,'ignoredThreat');
});
