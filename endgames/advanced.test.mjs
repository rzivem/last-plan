import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chess} from '../vendor/chess.js';
import {loadTables,uci} from './core.js';
import {advanced,lookup,readLines,probe} from './advanced.js';
import {scheduler,deck} from './repeat.js';
import {progress,patterns} from './history.js';
const file=f=>readFileSync(new URL(f,import.meta.url));
const topics=JSON.parse(file('advanced.json'));
const lines=await readLines(new Response(file('lines.bin')));
const table=await loadTables(new Response(file('three.bin')));
const memory=()=>{const map=new Map();return {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}};
test('90 new lessons have sound goals, mirrored positions and legal demos',()=>{
 assert.deepEqual([1000,1500].map(n=>topics.filter(t=>t.level===n).length),[40,50]);
 assert.equal(new Set(topics.map(t=>t.id)).size,90);
 assert.equal(new Set(topics.flatMap(t=>t.positions)).size,270);
 for(const t of topics){
   assert.ok(t.note.length>65,t.id);
   for(const f of t.positions){
     const c=new Chess(f),[u,values]=lookup(c,lines);
     assert.equal(Math.sign(values[u]),t.goal==='win'?1:0,t.id);
     assert.deepEqual(c.moves({verbose:true}).map(m=>m.lan).sort(),Object.keys(values).sort(),t.id);
   }
   const c=new Chess(t.positions[0]);
   for(const [i,u] of t.demo.entries()){
     const entry=lookup(c,lines);assert.ok(entry,t.id);
     assert.equal(Math.sign(entry[1][u]),t.goal==='draw'?0:i%2?-1:1,t.id);
     c.move(uci(u));
   }
 }
});
test('all main lines can be played to completion with network disabled',async()=>{
 const failed=[];
 for(const t of topics)for(const fen of t.positions){
  const run=advanced(fen,t.goal,table,lines,{hard:true,remote:async f=>{throw Error('missing '+f)}});
  try{
   for(let i=0;i<100&&!run.view().done;i++){
     await run.play((await run.hint()).lan);await run.reply();
   }
   assert.ok(run.view().success,t.id);
  }catch(e){failed.push([t.id,fen,e.message])}
 }
 assert.deepEqual(failed,[]);
});
test('remote failure and retry do not change the board or count a mistake',async()=>{
 const t=topics[0],fen=t.positions[0];
 let calls=0;
 const r=advanced(fen,t.goal,table,{}, {remote:async()=>{if(!calls++)throw Error('offline');return lookup(new Chess(fen),lines)}});
 await assert.rejects(r.play(t.demo[0]));assert.equal(r.view().fen,fen);assert.equal(r.view().errors,0);
 assert.ok((await r.play(t.demo[0])).success);
});
test('spaced reviews, filters and progress are independent of evidence',()=>{
 const db=memory(),book=progress(db,'me');let time=10;
 const s=scheduler(db,'me',()=>time),t=topics[0],id=t.id;
 s.record(id,0,false);assert.equal(deck(topics,s,book,{status:'problem'}).length,1);
 for(const wait of [1,1,3,7,14,30]){
   time+=wait*86400000;
   assert.equal(deck(topics,s,book,{status:'due'}).length,1);
   s.record(id,0,true);s.record(id,0,true);
   assert.equal(deck(topics,s,book,{status:'due'}).length,0);
 }
 assert.equal(scheduler(db,'me').get(id,0).step,4);assert.equal(scheduler(db,'other').get(id,0),undefined);
 const a=deck(topics,s,book,{level:'1500',color:'w',goal:'draw',group:'Ладейные'});
 assert.ok(a.length&&a.every(x=>x.topic.level===1500&&x.topic.goal==='draw'&&x.topic.group==='Ладейные'&&x.topic.positions[x.variant].includes(' w ')));
 assert.equal(book.status(id),'');
});
test('a deviation is evaluated from the side to move, without profile data',async t=>{
 const fen=topics[0].positions[0];
 t.mock.method(globalThis,'fetch',async(url,params)=>{
   const u=new URL(url);
   assert.equal(u.origin,'https://tablebase.lichess.ovh');
   assert.deepEqual([...u.searchParams],[['fen',fen]]);
   assert.equal(params.credentials,'omit');
   assert.equal(params.referrerPolicy,'no-referrer');
   return Response.json({moves:[
    {uci:'a6a8',category:'loss',checkmate:true,dtz:0},
    {uci:'a6b6',category:'win',dtz:4},
    {uci:'a6c6',category:'draw',dtz:0}
   ]});
 });
 const [best,values]=await probe(fen,new AbortController().signal);
 assert.equal(best,'a6a8');assert.equal(values.a6a8,1);assert.equal(values.a6b6,-4);assert.equal(values.a6c6,0);
});
test('a lost draw can be taken back, aborted requests do not mutate a session',async()=>{
 const t=topics.find(t=>t.id==='adv-reti'),f=t.positions[0];
 const a=advanced(f,'draw',table,lines);
 assert.ok((await a.play('h8h7')).paused);
 assert.equal(a.undo().fen,f);assert.equal(a.view().errors,1);
 let resolve;
 const b=advanced(f,'draw',table,{}, {remote:()=>new Promise(r=>{resolve=r})});
 const attempt=b.play('h8g7');b.abort();resolve(lookup(new Chess(f),lines));
 await assert.rejects(attempt);assert.equal(b.view().fen,f);
});
test('the history index contains only verified training positions',()=>{
 const index=patterns(topics,lines);
 assert.equal(index.size,270);
 assert.equal(patterns(topics,{}).size,0);
});
