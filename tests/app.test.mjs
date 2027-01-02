import {neutralCommentCard} from '../review-comments.js';
import {exportGame,exportGames} from '../game-export.js';
import {neutralReview} from '../neutral.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture} from './fixture.mjs';
import {Chess,SQUARES} from '../vendor/chess.js';
import * as S from '../style-v4.js';
import * as P from '../profile-data.js';
import * as W from '../weaknesses-profile.js';
import {createReviewProvider} from '../core/review-provider.js';
import {applyBoardTheme,boardThemeButtons} from '../board-themes.js';
import {icon,gradeIcon,face,radar} from '../interface.js';
import * as O from '../openings.js';
const catalog=JSON.parse(readFileSync(new URL('../opening-names.json',import.meta.url),'utf8'));
const els=new Map(), browser={};
const element=()=>({
 classList:{add(){},remove(){},toggle(){},contains(){return true}},
 dataset:{},children:[],closest:()=>null,style:{setProperty(){}},addEventListener(){},querySelector:()=>element(),querySelectorAll:()=>[],
 appendChild(){},append(){},replaceChildren(){},setAttribute(){},scrollIntoView(){},
 get parentElement(){return element();}
});
const document={...element(),getElementById(id){if(!els.has(id))els.set(id,element());return els.get(id)},body:element(),createElement:element,createElementNS:element};
globalThis.document=document;
const maiaStub=class {load(){return new Promise(()=>{})}};
let workers=0;
const src=readFileSync(new URL('../app.js',import.meta.url),'utf8').replace('const rnd = Math.random;', 'let seed=123; const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);').replace(/^import[\s\S]*?from ['"][^'"]+['"];\s*/gm,'').replace(/\nopenProfile\(\);\s*$/,'');
const deps={...P,...W,createReviewProvider,applyBoardTheme,boardThemeButtons,icon,gradeIcon,face,radar,
 initIcons(){},setupBots(){},historyView:()=>()=>{},identity(){},statistics(){},rememberRating(){},avatarInto(){},
 preferences(cfg){cfg.ui={comments:true,bestArrows:true,maia:true,opp:true};document.getElementById('repProgress').hidden=true},
 timeline:()=>({reset(){},mount(){},move(){},stop(){}}),phaseOf:O.phaseOf,openingCatalog:async()=>catalog,
 showOpenings:async(node,games,active)=>{const stats=await O.openingStats(games,catalog,active);if(stats)O.renderOpeningStats(node,stats);return stats;},
 window:{scrollTo(){}},confirm:()=>true};
const app=Function(...Object.keys(deps),'Chess','SQUARES','Chessground','Maia3','document','localStorage','fetch','styleCache','styleComment','prepareStyle','playerTraits','alert','Worker','navigator','neutralReview','exportGame','exportGames','neutralCommentCard',
 src+'\nreturn {goto,neutral:()=>rv.neutral,DB,openReview,openProfile,exportData,importBackup,botMove,cfg,chess,maia,styleAxes,styleComparisons,styleMoveCard,setScores(fn){scoreMoves=fn}}')(
 ...Object.values(deps),Chess,SQUARES,()=>({set(){},setAutoShapes(){}}),maiaStub,document,{getItem(){},setItem(){}},async()=>({json:()=>({p:''})}),
 S.cached,S.commentInfo,S.prepare,S.playerTraits,()=>{},class{constructor(){workers++;throw Error('engine')}},browser,neutralReview,exportGame,exportGames,neutralCommentCard);
test('application review, profile, JSON backup, same-batch duplicate and no engine (in-memory DB)',async()=>{
 const a=[fixture()];a[0].id=1;a[0].analysis.whiteCp[a[0].moves.length]=100000;
 Object.assign(app.DB,{all:async()=>structuredClone(a),put:async g=>a.push({...structuredClone(g),id:1}),style:async g=>{a[0].sc=structuredClone(g.sc)},weakness:async g=>{a[0].wc=structuredClone(g.wc)}});
 await app.openReview(a[0],'profile');await app.openReview(a[0],'profile');
 assert.ok(app.neutral().some(x=>x.id==='6.1'));
 assert.match(els.get('rvComments').innerHTML,/data-motif="6.1"/);
 app.goto(0);assert.deepEqual(app.neutral(),[]);assert.equal(els.get('rvComments').innerHTML,'');
 app.goto(31);assert.ok(app.neutral().some(x=>x.id==='7.10'));
 assert.match(els.get('rvComments').innerHTML,/data-motif="7.10"/);
 assert.doesNotMatch(els.get('rvInfo').innerHTML,/rv-neutral-card|style-move-title/);
 app.goto(2);assert.match(els.get('rvComments').innerHTML,/Чёрные/);
 app.goto(31);
 assert.ok(!('neutral' in a[0]));
 const save=els.get('rvExport');
 const shared=[];
 browser.canShare=()=>true;
 browser.share=async payload=>shared.push(payload);
 browser.userActivation={isActive:false};
 await save.onclick();
 assert.equal(save.textContent,'Сохранить JSON');assert.equal(shared.length,0);
 browser.userActivation.isActive=true;
 await save.onclick();
 assert.equal(shared.length,1);
 const file=shared[0].files[0];
 assert.equal(file.name,'last-plan-game-123456.json');
 assert.equal(file.type,'application/json');
 const json=JSON.parse(await file.text());
 assert.equal(json.moves.length,a[0].moves.length);
 assert.ok(json.moves[32].events.some(e=>e.id==='6.1'));
 assert.ok(!json.games&&!json.profile);
 assert.ok(app.neutral().some(x=>x.id==='7.10'));
 const expected=JSON.stringify(a[0].sc);
 const clicks=[];
 const timer=globalThis.setTimeout;
 try {
   document.createElement=()=>({click(){clicks.push(this)},remove(){}});
   globalThis.setTimeout=(fn,ms,...args)=>ms===60000?timer(fn,ms,...args).unref():timer(fn,ms,...args);
   browser.share=async()=>{throw new DOMException('cancel','AbortError')};
   await save.onclick();assert.equal(clicks.length,0);
   browser.canShare=()=>false;
   await save.onclick();assert.equal(clicks.length,1);
   assert.equal(clicks[0].download,file.name);
   assert.deepEqual(await (await fetch(clicks[0].href)).json(),json);
   URL.revokeObjectURL(clicks[0].href);
 } finally {
   globalThis.setTimeout=timer;
   document.createElement=element;
 }
 assert.equal(JSON.stringify(a[0].sc),expected);assert.ok(a[0].sc.me.rows.length);
 const data=await app.exportData();assert.ok(!data.games[0].sc);
 a.length=0;data.games.push(data.games[0]);await app.importBackup(JSON.stringify(data));
 for(let n=0;n<200&&!a[0]?.sc;n++)await new Promise(r=>setTimeout(r,10));
 assert.equal(a.length,1);assert.equal(JSON.stringify(a[0].sc),expected);
 assert.equal(a[0].notes.brush,'green');
 await app.openProfile(true);
 assert.equal(a[0].wc.result.version,7);
 assert.equal(els.get('shareProfile').disabled,false);
 assert.equal(workers,0);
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

test('style interface renders disclosure details, neutral band, and secondary comparisons',()=>{
 const st=S.playerTraits([]);
 let html=app.styleAxes(st);
 assert.equal((html.match(/<details class="style-axis">/g)||[]).length,6);
 assert.equal((html.match(/style-value none/g)||[]).length,6);
 assert.ok(html.includes('≥ 3 партии') && html.includes('≥ 4 единицы веса'));
 assert.ok(!html.includes('NaN'));
 st.aggr=6.2;st.risk=3.1;st.press=5;
 html=app.styleAxes(st);
 assert.ok(html.includes('style-value high">6,2')&&html.includes('style-value low">3,1')&&html.includes('style-value neutral">5,0'));
 assert.match(app.styleComparisons(st),/не менее 12/);
 st._compare.aggr={opp:{direction:0,games:12,ci:[-.12,.15],zone:'середина'},maia:{direction:1,games:13,ci:[.1,.2],zone:'верхняя четверть'}};
 const comp=app.styleComparisons(st);
 assert.match(comp,/Различие не подтверждено/);
 assert.match(comp,/95% интервал: \[-0,12; \+0,15\]/);
 assert.match(comp,/верхняя четверть/);
});
test('review comment displays matching earlier profile or anomaly, not an unsupported motivation',()=>{
 const record={me:{rows:[{i:8,k:'aggr',sign:1,id:'1.1'}],events:{8:[{id:'1.1',fact:'Усилено воздействие на короля.',w:.3}]}}};
 const marks=[['aggr',1]];
 const normal=S.commentInfo(record,8,{aggr:7});
 const atypical=S.commentInfo(record,8,{aggr:3});
 assert.match(app.styleMoveCard(marks,normal),/Характерный ход/);
 assert.match(app.styleMoveCard(marks,atypical),/Нетипичный ход/);
 assert.match(app.styleMoveCard(marks,atypical),/Профиль до партии · Агрессия 3,0/);
 for(const prior of [null,4,5,6]){
   const h=app.styleMoveCard(marks,S.commentInfo(record,8,{aggr:prior}));
   assert.ok(!h.includes('style-comment'));
   assert.ok(h.includes('Агрессия ↑'));
 }
});

test('history selection downloads only analyzed selected games, including mobile second tap',async()=>{
 const first=fixture(),second=fixture(),third=fixture();
 for(const [i,g] of [first,second,third].entries()){
   g.id=i+11; g.date=i+123456;
   g.analysis.whiteCp[g.moves.length]=100000;
 }
 second.color='black';second.result='l';delete third.analysis;
 const games=[first,second,third];
 Object.assign(app.DB,{all:async()=>structuredClone(games),put:async()=>{},style:async()=>{},weakness:async()=>{}});
 await app.openProfile(true);
 assert.equal(els.get('historyList').innerHTML.match(/class="analysis-check"/g).length,2);
 els.get('analysisSelect').onclick();
 els.get('analysisSelectAll').onclick();
 assert.equal(els.get('analysisExportStatus').textContent,'Выбрано: 2 из 2');
 const rowClick=i=>els.get('historyList').onclick({target:{closest:()=>({dataset:{i:String(i)}})}});
 await rowClick(0); // Unanalyzed game, newest in history.
 assert.equal(els.get('analysisExportStatus').textContent,'Выбрано: 2 из 2');
 await rowClick(1);
 assert.equal(els.get('analysisExportStatus').textContent,'Выбрано: 1 из 2');
 els.get('analysisSelectAll').onclick();
 const shared=[];
 browser.canShare=()=>true;browser.share=async payload=>shared.push(payload);
 browser.userActivation={isActive:false};
 await els.get('analysisDownload').onclick();
 assert.equal(els.get('analysisDownload').textContent,'Сохранить JSON');
 assert.equal(shared.length,0);
 browser.userActivation.isActive=true;
 await els.get('analysisDownload').onclick();
 assert.equal(shared.length,1);
 const data=JSON.parse(await shared[0].files[0].text());
 assert.equal(data.schema,'last-plan.games.v1');
 assert.equal(data.games.length,2);
 assert.deepEqual(data.games.map(g=>g.player),['b','w']);
 assert.ok(data.games.every(g=>g.moves.length===first.moves.length));
 assert.equal(workers,0);
 els.get('analysisSelect').onclick();
});
