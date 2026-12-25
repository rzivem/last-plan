import test from 'node:test';
import assert from 'node:assert/strict';
import {eligible,pickGames,parseGame,emptyAnalysis,appendScore,replay,finishGame,summary} from './research-core.js';
const o={lo:700,hi:999,mode:'rapid',clock:'600',cap:1};
const raw={url:'https://www.chess.com/game/live/123',rated:true,rules:'chess',end_time:123,time_control:'600',time_class:'rapid',
 white:{username:'testA',rating:700},black:{username:'testB',rating:999},pgn:'[Result "0-1"]\n\n1. e4 e5 2. Qh5 Nf6 3. a3 Nc6 0-1'};
test('research sample filters both sides, format, duplicates and player cap',()=>{
 assert.ok(eligible(raw,o));
 for(const change of [{white:{...raw.white,rating:699}},{black:{...raw.black,rating:1000}},{rules:'atomic'},{rated:false},{time_control:'900+10'},{time_class:'blitz'}])assert.ok(!eligible({...raw,...change},o));
 assert.equal(pickGames([raw,raw,{...raw,url:raw.url+'4'}],o,new Set(),{},5).length,1);
 assert.equal(pickGames([raw],o,new Set(['live-123']),{},1).length,0);
 assert.equal(pickGames([raw],o,new Set(),{testb:1},1).length,0);
});
test('research requires full scores and analyzes both colors',async()=>{
 const g=parseGame(raw),a=emptyAnalysis(),f=replay(g);
 assert.throws(()=>appendScore(a,{cp:null},0));
 await assert.rejects(finishGame(g,a,f,null));
 const best=['e2e4','e7e5','d1h5','g8f6','h5e5','f6h5','h5e5'];
 [0,0,0,0,0,900,0].forEach((cp,i)=>appendScore(a,{cp,best:best[i],mpv:[[best[i],cp]]},i));
 const r=await finishGame(g,a,f,null);
 assert.equal(r.analysis.cls[4],'blunder');
 assert.ok(r.analysis.acc.w<100);
 assert.equal(r.events.length,6);
 assert.equal(summary([r]).weaknesses.analyzedGames,2);
 assert.ok(summary([r]).weaknesses.errors>0);
});
import {newStudy,sample} from './research-sample.js';
test('automatic sampler survives interruption and resumes the same player',async()=>{
 const run=newStudy({...o,names:[],count:1});
 const call=async path=>path.endsWith('archives')?{archives:['https://api.chess.com/pub/player/testa/games/2026/01']}:path.endsWith('players')?{players:['testA']}:{games:[raw]};
 await assert.rejects(sample(run,[],p=>p.endsWith('01')?Promise.reject(Error('paused')):call(p),async()=>{}));
 assert.equal(run.player.name,'testa');
 await sample(run,[],call,async()=>{});
 assert.equal(run.pending[0].id,'live-123');
 assert.equal(run.archives,1);
});
test('manual sample never expands to other accounts',async()=>{
 const run=newStudy({...o,names:['testa'],count:5});
 await assert.rejects(sample(run,[],async p=>{assert.ok(p.startsWith('player/testa/'));return {};},async()=>{}),/исчерпаны/);
});
