import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture} from './fixture.mjs';
import {Chess,SQUARES} from '../vendor/chess.js';
import * as S from '../style-v4.js';
const els=new Map();
const element=()=>({classList:{add(){},toggle(){},contains(){return true}},style:{},addEventListener(){},querySelector:()=>element(),querySelectorAll:()=>[],appendChild(){},setAttribute(){}});
const document={...element(),getElementById(id){if(!els.has(id))els.set(id,element());return els.get(id)},body:element(),createElementNS:element};
const maiaStub=class {load(){return new Promise(()=>{})}};
let workers=0;
const src=readFileSync(new URL('../app.js',import.meta.url),'utf8').replace('const rnd = Math.random;', 'let seed=123; const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);').replace(/^import .*$/gm,'');
const app=Function('Chess','SQUARES','Chessground','Maia3','document','localStorage','fetch','styleCache','styleComment','prepareStyle','playerTraits','alert','Worker','navigator',
 src+'\nreturn {DB,openReview,openProfile,exportData,importBackup,botMove,cfg,chess,maia,setScores(fn){scoreMoves=fn}}')(
 Chess,SQUARES,()=>({set(){},setAutoShapes(){}}),maiaStub,document,{getItem(){},setItem(){}},async()=>({json:()=>({p:''})}),
 S.cached,S.comment,S.prepare,S.playerTraits,()=>{},class{constructor(){workers++;throw Error('engine')}},{});
test('application review, profile, JSON backup, same-batch duplicate and no engine (in-memory DB)',async()=>{
 const a=[fixture()];a[0].id=1;
 Object.assign(app.DB,{all:async()=>structuredClone(a),put:async g=>a.push({...structuredClone(g),id:1}),style:async g=>{a[0].sc=structuredClone(g.sc)}});
 await app.openReview(a[0],'profile');await app.openReview(a[0],'profile');
 const expected=JSON.stringify(a[0].sc);assert.ok(a[0].sc.me.rows.length);
 const data=await app.exportData();assert.ok(!data.games[0].sc);
 a.length=0;data.games.push(data.games[0]);await app.importBackup(JSON.stringify(data));
 for(let n=0;n<200&&!a[0]?.sc;n++)await new Promise(r=>setTimeout(r,10));
 assert.equal(a.length,1);assert.equal(JSON.stringify(a[0].sc),expected);
 assert.equal(a[0].notes.brush,'green');assert.equal(workers,0);
});
// Use real botMove and weights, with deterministic legal candidates and
// synthetic equal scores. This checks integration, not chess calibration.
test('character bot replay with stub priors and scores',async()=>{
 app.setScores(async(fen,us)=>new Map(us.map(u=>[u,0])));
 let top;
 app.maia.predictBatch=async()=>{
  const moves=app.chess.moves({verbose:true});
  top=moves.sort((a,b)=>Number(!!b.captured)-Number(!!a.captured)||a.lan.localeCompare(b.lan)).slice(0,5).map(m=>m.lan);
  return [{moves:new Map(top.map(u=>[u,1/top.length]))}];
 };
 const games=[];
 for(const id of ['tal700','karpov700','capablanca700','korchnoi700']){
  app.chess.reset();const moves=[],mpv=[];
  for(let i=0;i<36&&!app.chess.isGameOver();i++){
    app.cfg.opp=i%2?'lvl700':id;top=[];
    const u=await app.botMove();mpv.push(top.map(x=>[x,0]));
    app.chess.move(u);moves.push(u);
  }
  const game={color:'white',moves,analysis:{v:3,mpv,whiteCp:moves.map(()=>0).concat(0),gap:moves.map(()=>0)}};
  const sc=S.gameStyleCounts(game);
  assert.ok(sc.me.rows.length);assert.equal(sc.ctl,null);
  console.log(id,moves.length,sc.me.rows.length);
  games.push(game);
 }
 const st=S.playerTraits(games);
 for(const k of S.AXES)assert.ok(st[k]===null||Number.isFinite(st[k])&&st[k]>=1&&st[k]<=10);
 assert.equal(workers,0);
});
