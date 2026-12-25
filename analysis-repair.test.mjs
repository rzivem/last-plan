import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Chess} from './vendor/chess.js';
import {summarizeAccuracy,summarizeResults,makeProfileExport} from './profile-data.js';
import {openingStats,phaseOf} from './openings.js';
import catalog from './opening-names.json' with {type:'json'};
const src=fs.readFileSync(new URL('./app.js',import.meta.url),'utf8');
const val={p:1,n:3,b:3,r:5,q:9,k:0};
const book=new Set(JSON.parse(fs.readFileSync(new URL('./book.json',import.meta.url),'utf8')).p.split(','));
const calc=new Function('Chess','VAL','BOOK','DB',src.match(/const bookHash = .*;/)[0]+'\n'+src.slice(src.indexOf('const wpc ='),src.indexOf('let rvJob ='))+'\nreturn {ensureAcc,moveLosses,classifyMoves,computeAcc};')(Chess,val,book,{put:async()=>{}});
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
  const e=engine([['bestmove (none)'],['info depth 12 multipv 1 score cp 0 pv e2e4','bestmove e2e4']]);
  const r=await e.evalPos(new Chess().fen(),0);
  assert.equal(r?.best,'e2e4');assert.equal(r.cp,0);
  assert.deepEqual(r.mpv,[['e2e4',0]]);assert.equal(e.created,2);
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
  const e=engine(['error',['info depth 12 multipv 1 score cp 45 pv e2e4','bestmove e2e4']]);
  const r=await e.evalPos(new Chess().fen(),0);
  assert.equal(r?.cp,45);assert.equal(r.best,'e2e4');
});

test('silent search times out instead of poisoning the next queued search',async()=>{
  const e=engine([[],['info depth 12 multipv 1 score cp 23 pv e2e4','bestmove e2e4']]);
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
    return ['info depth 12 multipv 1 score cp '+(i%2?-scores[i]:scores[i])+' pv '+best,'bestmove '+best];
  });
  // The queue/engine tests above exercise the actual worker interface; here
  // inject the evaluated positions to test the production game/store boundary.
  const build=(evaluate)=>new Function('Chess','VAL','BOOK','DB','phaseOf','evalPos','bookReady','maiaReady','sfStop',
    src.match(/const bookHash = .*;/)[0]+'\n'+src.slice(src.indexOf('const wpc ='),src.indexOf('let rvJob ='))+'\nlet rvJob=0;'+
    src.slice(src.indexOf('const ANALYSIS_V ='),src.indexOf('let rv = null'))+'\n'+
    src.slice(src.indexOf('async function storeAnalysis'),src.indexOf('function rebuild'))+'\nreturn {analyzeGame,storeAnalysis,ensureAcc};'
  )(Chess,val,book,{put:async x=>saved.push(structuredClone(x))},phaseOf,evaluate,async()=>{},false,()=>{});
  const bad=build(async()=>{throw new Error('no score');});
  bad.ensureAcc(g);
  await assert.rejects(bad.analyzeGame(g,()=>{}));
  assert.equal(saved.length,0);
  const e=engine(responses);
  const good=build(fen=>e.evalPos(fen,0));
  const a=await good.analyzeGame(g,()=>{});
  await good.storeAnalysis(g,a);
  assert.equal(saved.length,1);
  assert.equal(saved[0].analysis.cls[4],'blunder');
  assert.ok(saved[0].analysis.acc.w<100);
  assert.deepEqual(saved[0].moves,original.moves);
  assert.deepEqual(saved[0].notes,original.notes);
  assert.equal(g.analysisInvalid,undefined);
});
