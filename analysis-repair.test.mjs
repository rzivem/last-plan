import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Chess} from './vendor/chess.js';
import {planProbe,recordPass,assessProbe} from './main-detector.js';
import {summarizeAccuracy,summarizeResults,makeProfileExport} from './profile-data.js';
import {openingStats,phaseOf} from './openings.js';
import catalog from './opening-names.json' with {type:'json'};
const src=fs.readFileSync(new URL('./app.js',import.meta.url),'utf8');
const val={p:1,n:3,b:3,r:5,q:9,k:0};
const uiStubs='const gradeIcon=k=>k, timeline=()=>({}), $=()=>null, goto=()=>{};\n';
const book=new Set(JSON.parse(fs.readFileSync(new URL('./book.json',import.meta.url),'utf8')).p.split(','));
const calc=new Function('Chess','VAL','BOOK','DB',uiStubs+src.match(/const bookHash = .*;/)[0]+'\n'+src.slice(src.indexOf('const wpc ='),src.indexOf('let rvJob ='))+'\nreturn {ensureAcc,moveLosses,classifyMoves,computeAcc};')(Chess,val,book,{put:async()=>{}});
function game(sans, scores, missing=false, version=3) {
  const c=new Chess(),fens=[c.fen()],moves=[];
  for(const san of sans){moves.push(c.move(san).lan);fens.push(c.fen());}
  const best=fens.map(f=>new Chess(f).moves({verbose:true})[0]?.lan||null);
  if(missing)best.fill(null);
  const mpv=best.map((u,i)=>u?[[u,(i%2?-1:1)*scores[i]]]:[]);
  const a={v:version,accV:3,clsV:3,whiteCp:scores,best,mpv:version>=3?mpv:undefined,gap:fens.map(()=>0),phase:moves.map(()=> 'open'),cls:moves.map(()=> 'best'),accM:moves.map(()=>100),acc:{w:100,b:100},ph:{wopen:100,bopen:100}};
  return {moves,fens,analysis:a,color:'white',result:'l',date:1,opp:{name:'Test'},notes:{shapes:[]}};
}
test('missing engine output is excluded from accuracy, opening accuracy, export and style input, not from results',async()=>{
  const g=game(['e4','e5','Qh5','Nf6','a3','Nxh5'],Array(7).fill(0),true);
  const moves=g.moves.slice(),notes=g.notes;
  calc.ensureAcc(g);
  assert.equal(g.analysis,null);
  assert.deepEqual(g.moves,moves);
  assert.equal(g.notes,notes);
  assert.equal(summarizeAccuracy([g]).analyzedGames,0);
  assert.equal(summarizeResults([g]).losses,1);
  const openings=await openingStats([g],catalog);
  assert.equal(openings.rows[0].analyzed,0);
  assert.equal(openings.rows[0].games,1);
  const json=makeProfileExport({cfg:{},games:[g],accuracy:summarizeAccuracy([g]),length:{},openings});
  assert.equal(json.history[0].accuracyPercent,null);
});
test('genuine zero scores with legal engine moves are retained, including 100% accuracy',()=>{
  const g=game(['e4','e5'],[0,0,0]);
  const a=g.analysis;calc.ensureAcc(g);
  assert.equal(g.analysis,a);
  assert.equal(g.analysis.acc.w,100);
});
test('a single missing nonterminal evaluation invalidates the game; legacy valid v2 is retained',()=>{
  const g=game(['e4','e5'],[10,20,0]);
  g.analysis.best[2]=null;g.analysis.mpv[2]=[];
  calc.ensureAcc(g);assert.equal(g.analysis,null);
  const old=game(['e4','e5'],[10,20,5],false,2);
  calc.ensureAcc(old);assert.equal(old.analysis.v,2);
});
test('a cache with a best move but no matching primary engine score is not trusted',()=>{
  const g=game(['e4','e5'],[0,0,0]);
  g.analysis.mpv[0]=[['d2d4',25]];
  calc.ensureAcc(g);
  assert.equal(g.analysis,null);
});
test('terminal checkmate needs no engine best move',()=>{
  const g=game(['f3','e5','g4','Qh4#'],[0,-15,-10,-200,-100000]);
  calc.ensureAcc(g);
  assert.equal(g.analysis.whiteCp.at(-1),-100000);
});
test('queen hang is a blunder with actual score loss',()=>{
  const g=game(['e4','e5','Qh5','Nf6','a3','Nxh5'],[0,0,0,0,0,-900,-900]);
  const L=calc.moveLosses(g.moves,g.analysis.whiteCp,null);
  assert.equal(calc.classifyMoves(g.moves,g.fens,g.analysis.whiteCp,g.analysis.best,g.analysis.gap,null,L)[4],'blunder');
});
function openingLines(cp){
  const moves=['e2e4','d2d4','c2c4','g1f3','b1c3'];
  return [...moves.map((u,i)=>'info depth 12 multipv '+(i+1)+' score cp '+(cp-i)+' pv '+u),'bestmove e2e4'];
}
function engine(responses) {
  let created=0;
  class Worker {
    constructor(){this.n=created++;}
    postMessage(command) {
      if(command==='isready')queueMicrotask(()=>this.onmessage?.({data:'readyok'}));
      if(!command.startsWith('go '))return;
      const r=responses.shift()||['bestmove (none)'];
      queueMicrotask(()=>{
        if(r==='error')this.onerror?.(new Error('test engine failure'));
        else for(const data of r)this.onmessage?.({data});
      });
    }
    terminate(){this.onmessage=null;this.onerror=null;}
  }
  const api = new Function('Worker','Chess','cfg',src.slice(src.indexOf('const SF_WASM ='),src.indexOf('// Оценка списка ходов'))+'\n'+src.slice(src.indexOf('const UCI_MOVE ='),src.indexOf('function storedAnalysisValid'))+'\n'+src.slice(src.indexOf('let rvJob ='),src.indexOf('// Рейтинг стороны для Maia'))+'\nreturn {evalPos,sfRun};').call(null,Worker,Chess,{depth:'fast'});
  Object.defineProperty(api,'created',{get:()=>created});return api;
}
test('missing output retries on a new worker and accepts an actual zero score',async()=>{
  const e=engine([['bestmove (none)'],openingLines(0)]);
  const r=await e.evalPos(new Chess().fen(),0);
  assert.equal(r?.best,'e2e4');assert.equal(r.cp,0);
  assert.deepEqual(r.mpv[0],['e2e4',0]);assert.equal(r.mpv.length,5);assert.equal(e.created,2);
});
test('two empty searches fail instead of inventing zero',async()=>{
  const e=engine([['bestmove (none)'],['bestmove (none)']]);
  await assert.rejects(e.evalPos(new Chess().fen(),0));
});
test('valid-looking search output with illegal best move is not accepted',async()=>{
  const e=engine([['info depth 12 multipv 1 score cp 0 pv e2e5','bestmove e2e5'],['info depth 12 multipv 1 score cp 0 pv e2e5','bestmove e2e5']]);
  await assert.rejects(e.evalPos(new Chess().fen(),0));
});
test('worker error is not permanent; a fresh worker can return a valid evaluation',async()=>{
  const e=engine(['error',openingLines(45)]);
  const r=await e.evalPos(new Chess().fen(),0);
  assert.equal(r?.cp,45);assert.equal(r.best,'e2e4');
});

test('silent search times out instead of poisoning the next queued search',async()=>{
  const e=engine([[],openingLines(23)]);
  const first=e.sfRun('review',['go depth 12'],()=>{},1);
  const next=e.evalPos(new Chess().fen(),0);
  assert.equal(await first,false);
  assert.equal((await next).cp,23);
  assert.equal(e.created,2);
});
test('complete game analysis replaces only corrupt derived data after successful save',async()=>{
  const g=game(['e4','e5','Qh5','Nf6','a3','Nxh5'],Array(7).fill(0),true);g.id=1;
  const original=structuredClone(g), saved=[];
  const scores=[0,0,0,0,0,-900,-900], responses=g.fens.map((fen,i)=>{
    const best=new Chess(fen).moves({verbose:true}).find(m=>m.lan!==g.moves[i]).lan;
    const cp=i%2?-scores[i]:scores[i];return {cp,best,mpv:[[best,cp]],depth:12};
  });
  // The queue/engine tests above exercise the actual worker interface; here
  // inject the evaluated positions to test the production game/store boundary.
  const build=(evaluate)=>new Function('Chess','VAL','BOOK','DB','phaseOf','evalPos','bookReady','maiaReady','sfStop',
    uiStubs+src.match(/const bookHash = .*;/)[0]+'\n'+src.slice(src.indexOf('const wpc ='),src.indexOf('let rvJob ='))+'\nlet rvJob=0;const cfg={},batch={},sfRun=()=>{},primarySF={stop:sfStop},helperSF={release:sfStop},openingCatalog=async()=>null,inspectSide=async()=>null;'+
    src.slice(src.indexOf('const ANALYSIS_V ='),src.indexOf('let rv = null'))+'\n'+
    src.slice(src.indexOf('async function storeAnalysis'),src.indexOf('function rebuild'))+'\nreturn {analyzeGame,storeAnalysis,ensureAcc};'
  )(Chess,val,book,{put:async x=>saved.push(structuredClone(x))},phaseOf,evaluate,async()=>{},false,()=>{});
  const bad=build(async()=>{throw new Error('no score');});
  bad.ensureAcc(g);
  await assert.rejects(bad.analyzeGame(g,()=>{}));
  assert.equal(saved.length,0);
  const good=build(async fen=>responses[g.fens.indexOf(fen)]);
  const a=await good.analyzeGame(g,()=>{});
  await good.storeAnalysis(g,a);
  assert.equal(saved.length,1);
  assert.deepEqual(saved[0].analysis.refined,[4,5]);
  assert.equal(saved[0].analysis.cls[4],'blunder');
  assert.ok(saved[0].analysis.acc.w<100);
  assert.deepEqual(saved[0].moves,original.moves);
  assert.deepEqual(saved[0].notes,original.notes);
  assert.equal(g.analysisInvalid,undefined);
});
test('incomplete MultiPV at a higher depth cannot replace a completed snapshot',async()=>{
  const lines=openingLines(28);
  lines.splice(-1,1,'info depth 13 multipv 1 score cp 36 pv d2d4','bestmove d2d4');
  const r=await engine([lines]).evalPos(new Chess().fen(),0);
  assert.equal(r.depth,12);assert.equal(r.cp,28);assert.equal(r.best,'e2e4');
});

function reviewer(evaluate,mode='normal',inspectSide=async()=>null){
  const code=uiStubs+src.match(/const bookHash = .*;/)[0]+'\n'+src.slice(src.indexOf('const wpc ='),src.indexOf('let rvJob ='))+
    '\nlet rvJob=0;const batch={running:false},primarySF={stop(){}},helperSF={run:1,release(){}},sfRun=0;\n'+
    src.slice(src.indexOf('const ANALYSIS_V ='),src.indexOf('let rv = null'))+
    '\nreturn {analyzeGame,reviewTargets,cancel(){rvJob++}}';
  return new Function('Chess','VAL','BOOK','phaseOf','evalPos','bookReady','maiaReady','cfg','openingCatalog','inspectSide','planProbe','recordPass','assessProbe',code)(
    Chess,val,book,phaseOf,evaluate,async()=>{},false,{depth:mode},async()=>null,inspectSide,planProbe,recordPass,assessProbe);
}
test('two lanes keep position order, recheck both sides of losses once and preserve settings',async()=>{
  for(const [mode,screen,deep] of [['fast',10,12],['normal',10,14],['deep',12,18]]){
    const g=game(['e4','e5','Qh5','Nf6','a3','Nxh5'],Array(7).fill(0));
    const calls=[],progress=[];let active=0,peak=0;
    const api=reviewer(async(fen,job,l,slot)=>{
      const i=g.fens.indexOf(fen);calls.push([i,l.d,slot]);peak=Math.max(peak,++active);
      await new Promise(r=>setTimeout(r,slot?1:6));active--;
      const best=new Chess(fen).moves({verbose:true}).find(m=>m.lan!==g.moves[i]).lan;
      const cp=i>=5?(i%2?900:-900):0;
      return {best,cp,mpv:[[best,cp]],depth:l.d};
    },mode);
    const a=await api.analyzeGame(g,(x,y)=>progress.push(x/y));
    assert.equal(peak,2);assert.equal(calls.filter(x=>x[1]===screen).length,7);
    assert.deepEqual(calls.filter(x=>x[1]===deep).map(x=>x[0]),[4,5]);
    assert.deepEqual(a.whiteCp.map(x=>x||0),[0,0,0,0,0,-900,-900]);
    assert.equal(a.cls[4],'blunder');assert.equal(progress.at(-1),1);
    assert.deepEqual(api.reviewTargets(['a','b'],[0,0,0],['x','y','z'],[[],[],[]],[10,3,10]),[0,1,2]);
    assert.deepEqual(progress,[...progress].sort((a,b)=>a-b));
    assert.deepEqual(api.reviewTargets(['a','b'],[0,-300,0],['x','y','z'],[[],[],[]]),[0,1,2]);
  }
});
test('helper failure retries its position and cancellation drops both results',async()=>{
  const g=game(['e4','e5'],[0,0,0]);let failed=0;
  const api=reviewer(async(fen,job,l,slot)=>{
    if(slot){failed++;throw Error('worker unavailable');}
    const best=new Chess(fen).moves({verbose:true})[0].lan;
    return {best,cp:0,mpv:[[best,0]],depth:l.d};
  });
  const a=await api.analyzeGame(g,()=>{});
  assert.equal(failed,1);assert.equal(a.best.filter(Boolean).length,3);assert.deepEqual(a.refined,[]);
  const pending=api.analyzeGame(g,()=>assert.fail());api.cancel();
  assert.equal(await pending,null);
});


test('v8 performs targeted paired rechecks in the production review loop and retains actual evidence',async()=>{
 const g=game(['e4','e5','Qh5','Nf6','a3','Nxh5'],Array(7).fill(0));
 const calls=[];
 const evaluate=async(fen,job,l,slot)=>{
  const i=g.fens.indexOf(fen);calls.push([i,l.d]);
  const best=new Chess(fen).moves({verbose:true}).find(m=>m.lan!==g.moves[i]).lan;
  const cp=i>=5?(i%2?900:-900):0;
  return {best,engineBest:best,cp,mpv:[[best,cp]],mpvDepths:[l.d===16?15:l.d],
   depth:l.d===16?15:l.d,pv:[best],lines:[[best]]};
 };
 const inspect=async x=>({...x,sides:[{weaknesses:{errors:[{ply:4,cause:'unknown',loss:20}]}},{weaknesses:{errors:[]}}],
  v7:{sides:[{errors:[{ply:4,material:{candidate:'materialLossV7',status:'candidate',delta:2},decision:{kind:'wide',acceptable:2}}]},{errors:[]}]}});
 const a=await reviewer(evaluate,'normal',inspect).analyzeGame(g,()=>{});
 assert.deepEqual(calls.filter(x=>x[1]>=16),[[4,16],[5,16],[4,18],[5,18]]);
 assert.equal(a.audit.checks[0].outcome,'stable');
 assert.equal(a.audit.positions[0].passes[0].depth,15);
 assert.equal(a.audit.positions[0].passes[1].depth,18);
 assert.equal(a.depth[4],18);assert.equal(a.depth[5],18);
 assert.equal(a.cls[4],'blunder');
});
