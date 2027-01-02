import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../vendor/chess.js';
import {reviewPosition,legacyCheck} from './review-position.js';
test('review adapter is identical to direct board checks for white and black, with bounded cache',()=>{
  const board=new Chess(),positions=[board.fen()];
  for(const u of ['f2f3','e7e5','g2g4','d8h4'])positions.push(board.move(u).after);
  positions.push('4k3/8/8/8/8/8/4R3/4K3 b - - 0 1');
  const a=reviewPosition({capacity:3}),b=reviewPosition({legacy:true});
  for(const fen of [...positions,...positions.slice().reverse()]){
    assert.equal(a.check(fen),legacyCheck(fen));assert.equal(b.check(fen),legacyCheck(fen));
  }
  assert.ok(a.stats().entries<=3);assert.ok(a.stats().hits>0);assert.equal(b.stats().entries,0);
  assert.equal(a.check(positions.at(-1)),'black');assert.equal(a.check(positions.at(-2)),'white');
  a.clear();assert.equal(a.stats().entries,0);
});
test('incompatible core falls back without inventing evidence or editing the game',()=>{
  const fen=new Chess().fen(),core={position(){throw Error('version')},stats:()=>({entries:0}),clear(){}};
  assert.equal(reviewPosition({core}).check(fen),false);
  assert.throws(()=>reviewPosition({core}).check('not a position'));
});
