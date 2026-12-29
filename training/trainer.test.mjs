import {test} from 'node:test';
import assert from 'node:assert/strict';
import {trainer} from './trainer.js';
import {matches,related,shuffle,fromPersonal,catalog,selection} from './catalog.js';
import {Chess} from '../vendor/chess.js';
import books from './books.mjs';
import plans from './bank/strategy.json' with {type:'json'};
import defenses from './bank/reverse.json' with {type:'json'};
import fs from 'node:fs';
const book=id=>books.find(t=>t.id==='book-'+id);
const start=(t,o)=>{const a=trainer([t],o);a.ready();return a};
test('clock spans decisions, excludes hidden time, stops on completion and resets',async()=>{
 let time=0;const a=start(book('C11'),{now:()=>time});
 assert(!('tags' in a.view()));
 time=8;a.setHidden(true);time=28;a.setHidden(false);
 for(const u of ['h3h7','f3h3']){time+=10;assert.equal((await a.submit(u)).status,'continue')}
 assert.equal(a.solved,0);
 assert.equal((await a.submit('h3h8')).status,'best');
 time=99;assert.equal(a.elapsed(),28);assert.equal(a.solved,1);
 assert.equal(a.retry().elapsed,0);assert.equal(a.view().attempt,2);
});
test('second decision wrong, retry and reveal all branches',async()=>{
 const a=start(book('L33'),{random:()=>0});
 await a.submit('h5h7');
 assert.equal((await a.submit('g3g4')).status,'wrong');
 assert.equal(a.solved,0);assert.equal(a.retry().fen,book('L33').fen);
 assert.equal(a.reveal().routes.length,2);
 assert.equal((await a.submit('h5h7')).status,'inactive');
});
test('both replies and underpromotion',async()=>{
 for(const t of books)for(const route of t.routes){
  const a=start(t,{random:()=>route===t.routes[0]?0:0.99});
  for(let i=0;i<route.moves.length;i+=2){
   const r=await a.submit(route.moves[i]);
   if(i+1<route.moves.length)assert.equal(r.reply,route.moves[i+1],t.id);
   else assert(['alternative','best'].includes(r.status),t.id);
  }
  assert.equal(a.view().result.note,route.note);
 }
});
test('different plan receives its own explanation',async()=>{
 for(const t of plans){
  const a=start(t),r=t.routes[1],out=await a.submit(r.moves[0]);
  assert.equal(out.status,'alternative');assert.equal(out.note,r.note);
 }
});
test('defense has its own continuation and rejects the original blunder',async()=>{
 const t=defenses.find(t=>t.routes.length>1),a=start(t),[u,v,w]=t.routes[1].moves;
 assert.equal((await a.submit(t.played)).status,'wrong');
 a.retry();a.ready();assert.equal((await a.submit(u)).reply,v);
 assert.equal((await a.submit(w)).status,'alternative');
});
const different=t=>new Chess(t.fen).moves({verbose:true}).find(m=>m.lan!==t.played&&!t.lines.some(x=>x[0]===m.lan)).lan;
test('unlisted defense, unavailable engine, timing and perspective',async()=>{
 const t=defenses[0],u=different(t);let time=0;
 const a=start(t,{now:()=>time,evaluate:async fen=>{
  time+=50;return {cp:-t.cp,best:new Chess(fen).moves({verbose:true})[0].lan};
 }});
 time=12;assert.equal((await a.submit(u)).status,'alternative');assert.equal(a.elapsed(),12);
 const b=start(t);assert.equal((await b.submit(u)).status,'unverified');assert(!b.view().done);
});
test('late response cannot finish a fresh attempt',async()=>{
 let resolve;const t=defenses[0],a=start(t,{evaluate:()=>new Promise(r=>resolve=r)});
 const req=a.submit(different(t));a.retry();resolve(null);
 assert.equal((await req).status,'stale');assert(!a.view().done);
});
test('unresolved items return before the next cycle',async()=>{
 const a=trainer([book('C11'),book('L33')],{random:()=>0});
 a.next();a.ready();for(const u of ['h5h7','g3h3','h3h8'])await a.submit(u);
 assert.equal(a.solved,1);a.next();assert.equal(a.current.id,'book-C11');
 a.ready();for(const u of ['h3h7','f3h3','h3h8'])await a.submit(u);
 assert.equal(a.solved,2);a.next();assert.equal(a.current.id,'book-L33');
});
test('catalog filtering, personal priority and defensive attribution',async t=>{
 t.mock.method(globalThis,'fetch',async url=>({ok:true,json:()=>JSON.parse(fs.readFileSync(url))}));
 const rows=await catalog({level:6,source:'lichess',multi:true});
 assert.equal(rows.length,1000);
 assert(matches(plans[0],{kind:'strategy'}));
 const fork={...rows[0],tags:['fork']};
 assert(related({...fork,defense:true}).includes('fork'));
 assert.equal(shuffle([{...fork,tags:[]},fork],[{cause:'missedFork'}],()=>.5)[0],fork);
});
test('a broken personal continuation is truncated before play',()=>{
 const t=book('C11'),best='h3h7';
 const a=fromPersonal({...t,best,pv:[best,'g8h7','a1a1'],ply:2,cause:'missedForcedMate'});
 assert.deepEqual(a.routes[0].moves,[best]);
});
test('mixed selection never teaches the punishment before its defense',async t=>{
 t.mock.method(globalThis,'fetch',async url=>({ok:true,json:()=>JSON.parse(fs.readFileSync(url))}));
 const {pool}=await selection({filters:{source:['lichess','reverse']}});
 const ids=new Set(pool.map(t=>t.id));
 assert.equal(ids.size,10000);
 for(const d of defenses){
  assert(ids.has(d.id));
  assert(!ids.has('li-'+d.id.slice(4)));
 }
 const normal=await selection({filters:{kind:'strategy'}});
 assert.equal(normal.pool.length,69);
 assert(normal.pool.every(t=>t.kind==='strategy'));
});
