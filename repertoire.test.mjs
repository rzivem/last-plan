import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {key,root,fresh,replay,add,reachable,readBackup,decode,category,inspect,session,policyMove} from './repertoire.js';
const moves=s=>s.split(' ');
const a=moves('d2d4 g8f6 c2c4 e7e6 g1f3');
const b=moves('g1f3 g8f6 c2c4 e7e6 d2d4');
const simple=moves('e2e4 e7e5 g1f3 b8c6 f1c4');
function graph(...paths){const g={};for(const p of paths)add(g,p);return g}
test('all catalog lines match site positions',()=>{
  const keys=Object.keys(JSON.parse(fs.readFileSync('opening-names.json')));
  const codes=JSON.parse(fs.readFileSync('repertoire-lines.json')).lines.split(' ');
  assert.equal(codes.length,keys.length);
  for(const [i,s] of codes.entries())assert.equal(key(replay(decode(s))),keys[i]);
});
test('types',()=>{
  assert.equal(category(simple),'Открытые');
  assert.equal(category(a),'Полузакрытые');
  assert.equal(category(b),'Фланговые');
});
test('shared descendant survives pruning',()=>{
  const g=graph([...a,'d7d5'],b,a);
  assert.equal(key(replay(a)),key(replay(b)));
  g[root].moves.shift();const remaining=reachable(g);
  assert.deepEqual(remaining[key(replay(b))].moves,['d7d5']);
  assert.ok(!remaining[key(replay(a.slice(0,1)))]);
});
test('no partial edit on illegal input',()=>{
  const g={};assert.throws(()=>add(g,['e2e4','e7e4']));assert.deepEqual(g,{});
});
test('accept alternatives and stop exactly at leaf',()=>{
  const s=session(graph(a,b),'white');
  b.forEach(u=>s.play(u));assert.equal(s.hits,3);assert.equal(s.tested,3);assert.ok(s.done);
});
test('learn counts first attempt only',()=>{
  const s=session(graph(simple),'white',[],'learn');
  assert.equal(s.play('d2d4'),false);assert.equal(s.path.length,0);
  s.play('e2e4');s.play('e7e5');s.hint();s.play('g1f3');s.play('b8c6');s.play('f1c4');
  assert.equal(s.tested,3);assert.equal(s.hits,1);assert.ok(s.done);
});
test('five player moves plus replies after opponent leaves',()=>{
  const s=session(graph(simple),'white');
  for(const u of moves('e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 f1e2 e7e5')){
    assert.ok(!s.done);s.play(u);
  }
  assert.equal(s.outside,5);assert.ok(s.done);assert.equal(s.tested,1);
});
test('own deviation is a miss, then five more decisions for Black',()=>{
  const s=session(graph(simple),'black');
  for(const u of moves('e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 f1e2 e7e5 d4b3')){
    assert.ok(!s.done);s.play(u);
  }
  assert.equal(s.outside,5);assert.ok(s.done);assert.equal(s.tested,1);assert.equal(s.hits,0);
});
test('return after deviation resets countdown',()=>{
  const s=session(graph([...a,'d7d5']),'white');
  b.forEach(u=>s.play(u));assert.equal(s.outside,null);assert.ok(!s.done);
  s.play('d7d5');assert.ok(s.done);
});
test('mate ends practice early',()=>{
  const s=session(graph(a),'black');
  moves('f2f3 e7e5 g2g4 d8h4').forEach(u=>s.play(u));assert.ok(s.done);
});
test('policy selection',()=>{
  const s=session(graph(simple),'black');
  assert.equal(policyMove(s,'strict'),'e2e4');assert.equal(policyMove(s,'free'),null);
  assert.equal(policyMove(s,'mixed',()=>.1),null);assert.equal(policyMove(s,'mixed',()=>.9),'e2e4');
});
test('backup preserves notes, rejects corrupt moves and does not reuse id',()=>{
  const book={...fresh('Один'),id:'original',white:graph(a,b)};
  book.white[root].note='Ход';const backup={format:'last-plan-repertoire-1',book,history:[]};
  const copy=readBackup(backup);assert.equal(copy.book.id,undefined);assert.equal(copy.book.white[root].note,'Ход');
  book.white[root].moves.push('a1a8');assert.throws(()=>readBackup(backup));
});
test('missing opponent branch grouped by color and position',async()=>{
  const g=graph(simple),w={color:'white',moves:moves('e2e4 c7c5 g1f3')};
  const data=await inspect([w,w,{...w,color:'black'}],'white',g);
  assert.deepEqual(data.gaps,[{path:w.moves.slice(0,2),count:2}]);
});
test('target directs recorded replies, preserves alternative user moves',()=>{
  const s=session(graph(simple,moves('e2e4 c7c5')),'white');
  s.play('e2e4');assert.equal(policyMove(s,'strict',()=>0,['e2e4','c7c5']),'c7c5');
});
test('find missing answer after a terminal player move',async()=>{
  const g=graph(['e2e4']),game={color:'white',moves:simple};
  assert.deepEqual((await inspect([game],'white',g)).gaps,[{path:simple.slice(0,2),count:1}]);
});
