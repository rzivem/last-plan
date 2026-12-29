import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chess} from '../vendor/chess.js';
import {practice,material,options,outcome,loadTables,uci} from './core.js';
import {patterns,evidenceFor,progress,collect} from './history.js';
const file=f=>readFileSync(new URL(f,import.meta.url));
const lessons=JSON.parse(file('lessons.json')),ids=patterns(lessons);
const table=await loadTables(new Response(file('three.bin')));
const lesson=id=>lessons.find(x=>x.id===id);
const session=(id,i=0)=>practice(lesson(id).positions[i],lesson(id).goal,table,{hard:true,random:()=>0});
test('all lessons, positions, color flips and demonstrations agree with table',()=>{
 assert.equal(lessons.length,31);
 assert.equal(new Set(lessons.map(l=>l.id)).size,31);
 assert.equal(new Set(lessons.flatMap(l=>l.positions)).size,93);
 for(const l of lessons){
   assert.ok(l.note.length>65);
   assert.equal(l.positions.length,3);
   for(const f of l.positions){
     const c=new Chess(f),r=outcome(c,table);
     assert.equal(r.winner,l.goal==='win'?c.turn():null,l.id);
     assert.ok(!r.finish);
     assert.equal(options(c,table)[0].r.winner,r.winner,l.id);
   }
   assert.equal(material(l.positions[0]).index,material(l.positions[2]).index);
   const c=new Chess(l.positions[0]),r=outcome(c,table);
   for(const m of l.demo){c.move(uci(m));assert.equal(outcome(c,table).winner,r.winner,l.id+' '+m)}
 }
});
test('each of 93 positions can be completed against hard defense',()=>{
 for(const t of lessons)for(let i=0;i<3;i++){
   const s=session(t.id,i);
   for(let j=0;j<65&&!s.view().done;j++){
     const v=s.play(s.hint().lan);
     assert.ok(!v.paused,t.id);
     s.reply();
   }
   assert.ok(s.view().success,t.id+' '+i);
 }
});
test('accepts multiple wins, rook promotion and alternative king moves',()=>{
 for(const u of ['c7c8r','c6d7'])assert.ok(!session('under').play(u).paused);
 for(const u of ['e6d6','e6f6'])assert.ok(!session('sixth').play(u).paused);
 for(const u of ['c7c8q','c7c8b','c7c8n']){
   const s=session('under');assert.ok(s.play(u).paused);
   assert.ok(s.resume().done);assert.ok(!s.view().success);
 }
});
test('loss of a draw, return and continuation',()=>{
 const s=session('opposition');
 assert.ok(s.play('e7e8').paused);assert.equal(s.undo().errors,1);
 assert.ok(s.play('e7d7').pending);s.reply();
 assert.equal(s.undo().fen,lesson('opposition').positions[0]);
 assert.ok(s.play('e7e8').paused);assert.ok(s.resume().pending);
 assert.ok(!s.reply().pending);
});
test('mate has priority over 50 moves, repetitions are counted',()=>{
 const c=new Chess(lesson('contact').positions[0].replace('0 1','99 1'));
 assert.equal(outcome(c,table).winner,'w');
 c.move('Qg7#');assert.equal(outcome(c,table).finish,'Мат');
 const b=new Chess(lesson('approach').positions[0]);
 for(let i=0;i<2;i++)for(const u of ['e4d4','g7h7','d4e4','h7g7'])b.move(uci(u));
 assert.match(outcome(b,table).finish,/Повторение/);
 const n=new Chess(lesson('escort').positions[0].replace('0 1','99 1'));
 assert.equal(outcome(n,table).winner,null);
});
test('practice and saved data never certify real play',()=>{
 const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
 const p=progress(storage,'Tester');p.mark('contact');assert.equal(p.status('contact'),'Изучено');
 for(const i of [0,1,2,2])p.mark('contact',i);
 assert.equal(p.passed('contact'),3);
 assert.equal(progress(storage,'tester').status('contact'),'Пройдено');
 assert.equal(progress(storage,'other').status('contact'),'');
 assert.equal(p.status('contact',new Map([['contact',true]])),'Закреплено');
 assert.equal(p.status('contact',new Map()),'Пройдено');
});
const win={color:'white',source:'chesscom',result:'w',moves:'f2f3 b7b6 f3f4 g8h6 b1c3 f7f5 g1f3 c7c5 h2h3 c5c4 a2a4 e8f7 f3e5 f7f6 e5c4 f6f7 c4b6 d8b6 c3e4 b6b2 c1b2 f5e4 b2g7 f8g7 a1a2 f7e6 f4f5 e6f5 a4a5 c8a6 d1b1 a6e2 f1e2 h8g8 b1b8 a8b8 a2a1 g7a1 g2g4 g8g4 h3g4 h6g4 e2g4 f5g4 h1h7 a1f6 h7e7 f6e7 e1f1 g4f5 f1g2 a7a6 g2f1 f5e5 f1f2 e7a3 f2g2 b8b4 g2f1 e5d5 d2d3 e4d3 c2d3 a3c1 f1g1 d5d4 g1h2 d4d3 h2g2 b4b7 g2f1 d7d5 f1f2 b7b1 f2g2 b1b6 a5b6 c1h6 g2g1 h6c1 g1g2 c1d2 g2h1 d3c3 h1g2 d2c1 g2f2 c1e3 f2e3 c3b3 e3d3 b3b2 b6b7 b2b3 b7b8r b3a4 d3e3 d5d4 e3d4 a4a5 b8c8 a5b4 c8h8 a6a5 h8g8 b4a3 d4e3 a3b2 g8g5 b2c1 g5a5 c1d1 a5c5 d1e1 c5c1'.split(' ')};
const draw={color:'white',source:'chesscom',result:'d',moves:'c2c3 c7c5 h2h3 f7f5 c3c4 e7e5 a2a4 d8c7 e2e3 b8c6 g2g3 a8b8 f1e2 d7d5 c4d5 h7h5 d5c6 b7c6 e2h5 h8h5 d1h5 e8d8 h5f5 b8b2 f5e5 c7e5 c1b2 e5b2 d2d4 b2b1 a1b1 c5d4 e3d4 c8h3 g1h3 a7a5 b1b5 c6b5 a4b5 g8f6 h3g5 f6e8 e1f1 d8c8 h1g1 f8a3 g5f3 e8c7 f1g2 c7b5 g1e1 b5d4 f3d4 a3c5 d4b3 c5f2 b3a5 f2g3 g2g3 c8d7 g3f3 g7g6 f3e2 g6g5 e2d2 d7d6 e1e6 d6e6 d2d1 e6f6 a5c4 f6g7 c4a5 g7g8 a5c4 g8f7 d1c2 f7f8 c4b6 g5g4 b6c4 f8g7 c4d6 g7g8 c2b2 g8h7 b2b3 g4g3 b3c2 h7h8 c2d1 g3g2 d1e2 g2g1q d6e4 g1g2 e2e3 g2e4 e3e4'.split(' ')};
test('credit from complete games follows the mover and actual result',async()=>{
 const found=await collect([win,draw],lessons,table,()=>true);
 assert.equal(found.get('rookmate')?.ply,win.moves.length-1);
 assert.equal(found.get('loose')?.ply,draw.moves.length-1);
 for(const edit of [{source:'training'},{mode:'endgame'},{color:'black'},{training:true},{practice:true},{termination:'won on time'},{resultRaw:'*'},{moves:[...win.moves,'a1a2']}])
   assert.deepEqual(evidenceFor({...win,...edit},ids,table),[]);
 assert.deepEqual(evidenceFor({...draw,result:'w'},ids,table),[]);
 assert.equal((await collect([],lessons,table,()=>true)).size,0);
});
