import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../vendor/chess.js';
import * as S from '../style-v4.js';
const trade='3rk3/8/8/8/8/8/3R4/4K3 w - - 0 1';
const ep='4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1';
const pin='4k3/4n3/8/3p4/2B5/8/8/4R1K1 w - - 0 1';
test('legal adapter and reversible mobility',()=>{
 for(const fen of [trade,ep,pin,new Chess().fen()]){
 const c=new Chess(fen);
 assert.deepEqual(S.legalUcis(fen),c.moves({verbose:true}).map(m=>m.lan).sort());
 const n=S.legalUcis(fen).filter(u=>S.see(fen,u)>=0).length;
 assert.equal(S.safeMoves(c),n);assert.equal(c.fen(),fen);
 }
});
test('recapture, absolute pin, en passant both ways, promotion',()=>{
 assert.equal(S.see(trade,'d2d8'),0);
 assert.equal(S.see(pin,'c4d5'),1);
 assert.equal(S.see(ep,'e2e4'),-1);
 assert.equal(S.see('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1','e5d6'),1);
 assert.equal(S.see('4k3/P7/8/8/8/8/8/4K3 w - - 0 1','a7a8q'),8);
});
const lines=[['d2d8',10],['d2a2',0]];
const fork=(fen,u,l)=>S.inspect(new Chess(fen),u,l);
test('trade vs preservation, same-root choice, duplicates, forced and blunder',()=>{
 const f=fork(trade,'d2d8',lines);
 assert.ok(f.played.trade);
 const rows=S.observations(f,0).filter(x=>x.k==='simpl');
 assert.equal(rows.length,1);assert.equal(rows[0].d,.5);
 assert.equal(S.observations(fork(trade,'d2a2',lines),0).find(x=>x.k==='simpl').d,-.5);
 assert.equal(fork(trade,'d2d8',lines.slice(0,1)),null);
 assert.equal(fork(trade,'d2d8',[lines[0],lines[0]]),null);
 assert.equal(fork(trade,'d2d8',[lines[0],['d2a2',-150]]),null);
 assert.equal(fork(trade,'d2d8',[['d2d8',-900],lines[1]]),null);
});
import {fixture} from './fixture.mjs';
test('colour symmetry and opening false positive',()=>{
 const black='4k3/3r4/8/8/8/8/8/3RK3 b - - 0 1';
 const x=S.observations(fork(black,'d7d1',[['d7d1',10],['d7a7',0]]),1);
 assert.deepEqual(x.map(r=>[r.k,r.d]),S.observations(fork(trade,'d2d8',lines),0).map(r=>[r.k,r.d]));
 const f=S.inspect(new Chess(),'e2e4',[['e2e4',20],['d2d4',15]]);
 assert.equal(f.played.storm,false);assert.equal(f.played.events.length,0);
});
test('queen blunder cannot become a style sacrifice even with suspect equal scores',()=>{
 const fen='3rk3/8/8/8/8/8/3Q4/4K3 w - - 0 1';
 assert.equal(fork(fen,'d2d8',lines),null);
});
test('free queen is material, not trade',()=>{
 const fen='q3k3/8/8/8/8/8/R7/4K3 w - - 0 1';
 const f=fork(fen,'a2a8',[['a2a8',40],['a2b2',0]]);
 assert.equal(f.played.net,9);assert.equal(f.played.trade,false);
 assert.equal(S.observations(f,0).find(r=>r.k==='greed').sign,1);
});
test('same axis episode once; neutral remains unmarked; uniform choices center at zero',()=>{
 const a={events:[{id:'3.2',axes:{press:1},episodes:{press:'d5'},w:.3}]};
 const options=[a,{events:[]},{events:[]}],map=new Map();
 const call=(i,played,m)=>S.observations({played,options},i,m);
 assert.equal(call(0,a,map).length,1);assert.equal(call(2,a,map).length,0);assert.equal(call(4,a,map).length,0);
 assert.equal(call(6,options[1])[0].sign,0);
 assert.ok(Math.abs(options.reduce((n,x)=>n+call(6,x)[0].d,0))<1e-10);
});
test('v3 migration and reconstruction are stable; profile independent of Maia',async()=>{
 const g=fixture(), raw=JSON.stringify(g.analysis);
 const sc=S.gameStyleCounts(g);
 assert.ok(sc.me.rows.length&&sc.ctl.rows.length);
 assert.equal(sc.v,4); assert.equal(JSON.stringify(g.analysis),raw);
 assert.equal(S.gameStyleCounts(g),sc);
 delete g.sc;await S.prepare([g]);assert.deepEqual(g.sc,sc);
 const h=JSON.parse(JSON.stringify(g));delete h.sc;h.analysis.mp=null;
 S.gameStyleCounts(h);
 for(const k of S.AXES){
   assert.equal(S.playerTraits([])[k],null);
   assert.equal(S.playerTraits([g])[k],null);
   assert.equal(S.playerTraits(Array(12).fill(g))[k],S.playerTraits(Array(12).fill(h))[k]);
 }
 g.analysis.mpv[0]=[];assert.equal(S.cached(g),null);
 assert.equal(S.gameStyleCounts({moves:[],analysis:{v:2}}),null);
});
test('boundaries and anomalous comments',()=>{
 const sc={me:{rows:[{i:8,k:'aggr',sign:1,id:'1.1'}],events:{8:[{id:'1.1',fact:'Факт.'}]}}};
 for(const n of [4,5,6,null])assert.equal(S.comment(sc,8,{aggr:n}),'');
 assert.match(S.comment(sc,8,{aggr:7}),/^Характерный/);
 assert.match(S.comment(sc,8,{aggr:3}),/^Необычный/);
});
test('compensated offer is possible, forced offer is skipped and count is capped',()=>{
 const fen='6k1/5ppp/Q7/4N3/2B5/3B4/8/6K1 w - - 0 1';
 const l=[['d3h7',0],['g1h1',0],['g1f1',0]];
 const f=fork(fen,'d3h7',l);
 assert.equal(f.played.net,-2);assert.equal(f.played.sacrifice,true);
 assert.equal(S.observations(f,0).filter(x=>x.k==='risk'&&x.sign===1).length,1);
 assert.equal(fork(fen,'d3h7',l.slice(0,1)),null);
});
test('paired bootstrap, order stability, duplicate history, missing Maia and small samples',()=>{
 const g=fixture();S.gameStyleCounts(g);
 const games=Array.from({length:15},(_,date)=>({...g,date}));
 const st=S.playerTraits(games);
 assert.equal(S.playerTraits(Array(15).fill(g))._used,1);
 assert.deepEqual(st,S.playerTraits(games.slice().reverse()));
 assert.ok(Object.values(st._compare).some(x=>x.maia?.games===15));
 const h=structuredClone(g);h.analysis.mp=null;S.gameStyleCounts(h);
 const noMaia=S.playerTraits(games.map(x=>({...h,date:x.date})));
 for(const k of S.AXES){
   assert.equal(noMaia[k],st[k]);assert.equal(noMaia._compare[k].maia,null);
   assert.ok(st[k]===null||Number.isFinite(st[k])&&st[k]>=1&&st[k]<=10);
 }
});
