import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Chess} from '../vendor/chess.js';
import {families} from '../puzzles.js?v=3';
const read=n=>JSON.parse(fs.readFileSync(new URL('./bank/'+n+'.json',import.meta.url)));
test('every line replays legally from its actual starting position',()=>{
 const ids=new Set(),positions=new Set();
 for(const entry of read('index')){
  const rows=read(entry.name);
  assert.equal(rows.length,entry.count);
  for(const t of rows){
   const key=t.fen.split(' ').slice(0,4).join(' ');
   assert(!ids.has(t.id)&&!positions.has(key),t.id);
   ids.add(t.id);positions.add(key);
   assert(t.routes.length&&families[t.group]&&entry.source===t.source&&entry.levels.includes(t.level));
   if(t.kind==='strategy')assert(t.routes.length>=2);
   for(const {moves,note} of t.routes){
    const c=new Chess(t.fen);
    assert(moves.length%2===1);
    if(t.kind==='strategy')assert(note);
    else assert(moves.length>1||t.level<=2);
    if(t.defense)assert.notEqual(moves[0],t.played);
    for(const u of moves){
     assert(!c.isDrawByFiftyMoves()&&!c.isInsufficientMaterial()&&!c.isThreefoldRepetition(),t.id);
     assert.equal(c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]}).lan,u,t.id);
    }
    if(t.mateIn)assert(c.isCheckmate());
   }
   if(t.defense){
    const c=new Chess(t.fen);
    for(const u of [t.played,...t.punishment])c.move(u);
   }
  }
 }
});
