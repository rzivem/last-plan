import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { migrateIdentity,setIdentity,ratingSnapshot,currentRating,summarizeAccuracy,summarizeLengths,summarizeResults,makeProfileExport } from './profile-data.js';
import { openingStats } from './openings.js';
import catalog from './opening-names.json' with {type:'json'};
const games=[
  {date:1000,nick:'Example',color:'white',source:'chesscom',opp:{name:'Opponent',elo:680},result:'w',resultRaw:'1-0',termination:'checkmate',moves:['e2e4','c7c5'],elo:{w:700,b:680},analysis:{v:3,acc:{w:93,b:81},ph:{wopen:90,bopen:79}}},
  {date:2000,nick:'Example',color:'black',source:'pgn',opp:{name:'Other'},result:'d',resultRaw:'*',text:'Партия не завершена',moves:['e2e4','c7c5'],analysis:{v:3,acc:{w:30,b:70},ph:{wopen:60,bopen:80}}},
  {date:3000,nick:'Example',color:'black',opp:{name:'Bot',elo:700,profile:'plain'},result:'l',text:'Время вышло',moves:['e2e4','e7e5']}
];
test('legacy nickname migration retains linked account, sync information and local-only name',()=>{
  const c={nick:'Local',ccNick:'Example',ccLast:123,ccChecked:456};
  migrateIdentity(c);
  assert.equal(c.nick,'Example');assert.equal(c.ccLast,123);
  const local=migrateIdentity({nick:'Local'});
  assert.equal(local.nick,'Local');assert.equal(local.ccNick,'');
});
test('changing account invalidates rating and sync only for a different username; clearing unbinds',()=>{
  const cfg={nick:'Old',ccNick:'Old',ccLast:12,ccChecked:100,ccRating:ratingSnapshot('Old',{})};
  assert.equal(setIdentity(cfg,' OLD '),false);
  assert.equal(cfg.ccLast,12);
  assert.ok(currentRating(cfg));
  assert.equal(setIdentity(cfg,'New'),true);
  assert.equal(cfg.nick,'New');assert.equal(cfg.importNick,'New');assert.equal(cfg.ccLast,0);
  assert.equal(currentRating(cfg),null);
  setIdentity(cfg,'');assert.equal(cfg.nick,'Игрок');assert.equal(cfg.ccNick,'');
});
test('rating extraction is per control, zero invented ratings and case-safe cache',()=>{
  const snapshot=ratingSnapshot('Example',{chess_rapid:{last:{rating:702,date:100},best:{rating:850}},chess_bullet:{last:{rating:450}}},1000);
  assert.equal(snapshot.ratings.rapid.rating,702);assert.equal(snapshot.ratings.rapid.lastRatedGameAtUnixSec,100);
  assert.equal(snapshot.ratings.blitz.rating,null);assert.equal(snapshot.ratings.bullet.rating,450);
  assert.deepEqual(currentRating({ccNick:'example',ccRating:snapshot}),snapshot);
  assert.equal(currentRating({ccNick:'Other',ccRating:snapshot}),null);
});
test('profile export is coherent with aggregates, user side, missing values and named openings',async()=>{
  const cfg={nick:'Example',ccNick:'Example',ccRating:ratingSnapshot('Example',{chess_rapid:{last:{rating:720}}},1000),evalBar:true};
  const accuracy=summarizeAccuracy(games),length=summarizeLengths(games,g=>g.termination==='checkmate'?'mate':g.text==='Время вышло'?'time':null);
  assert.deepEqual(accuracy,{meanPercent:81.5,analyzedGames:2});
  assert.equal(length.games,2);
  const openings=await openingStats(games,catalog);
  const style={aggr:7,_used:2,_cnt:{aggr:5},_detail:{aggr:{games:2,w:4}},_compare:{aggr:{opp:null,maia:null}}};
  const data=makeProfileExport({cfg,games,accuracy,length,style,near:{name:'Таль'},openings,now:1000});
  const json=JSON.parse(JSON.stringify(data));
  assert.equal(json.schema,'last-plan.player-profile.v1');
  assert.equal(json.profile.chessComRating.ratings.rapid.rating,720);
  assert.equal(json.statistics.finished,2);
  assert.equal(json.statistics.winRatePercent,50);
  assert.equal(json.statistics.unfinished,1);
  assert.equal(json.history[1].accuracyPercent,70);
  assert.equal(json.history[1].accuracyByPhasePercent.opening,80);
  assert.equal(json.history[2].accuracyPercent,null);
  assert.equal(json.history[0].opening.family,'Sicilian Defense');
  assert.equal(json.openings.byColorAndFamily.find(r=>r.color==='black'&&r.family==='Sicilian Defense').winRate,null);
  assert.equal(json.style.axes.aggr.score,7);
  assert.equal(json.style.axes.risk.score,null);
  assert.deepEqual(json.history[0].movesUci,games[0].moves);
});
test('empty export and home navigation markup',()=>{
  const cfg={nick:'Игрок'};
  const data=makeProfileExport({cfg,games:[],accuracy:summarizeAccuracy([]),length:summarizeLengths([],()=>null),style:null,near:null,openings:{unknown:0,rows:[],gameOpenings:[]}});
  assert.equal(data.statistics.accuracy.meanPercent,null);
  assert.equal(data.statistics.winRatePercent,null);
  assert.equal(data.profile.chessComRating,null);
  assert.deepEqual(data.history,[]);
  assert.equal(summarizeResults(games).draws,0);
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  assert.match(html,/id="profile" class="screen active"/);
  assert.doesNotMatch(html,/id="menu" class="screen active"/);
  assert.equal((html.match(/id="ccNick"/g)||[]).length,1);
  assert.doesNotMatch(html,/id="nick"/);
  assert.match(html,/id="openBots"/);
  assert.match(html,/id="shareProfile"/);
});
