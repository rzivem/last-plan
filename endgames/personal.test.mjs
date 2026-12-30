import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chess} from '../vendor/chess.js';
import {loadTables} from './core.js';
import {lookup,readLines} from './advanced.js';
import {library,identify,related,replay} from './personal.js';
const get=f=>readFileSync(new URL(f,import.meta.url));
const lib=library([...JSON.parse(get('lessons.json')),...JSON.parse(get('advanced.json'))],await loadTables(new Response(get('three.bin'))),await readLines(new Response(get('lines.bin'))));
test('black perspective, exact named positions and related material',async()=>{
 const t=lib.byId.get('adv-lucena'),c=new Chess(t.positions[2]);
 const entry=lookup(c,lib.lines);
 const g={color:'black',moves:[entry[0]]};
 const e=identify(c,g,0,lib);
 assert.ok(e.direct);assert.equal(e.topic.id,t.id);assert.equal(e.before,'win');
 assert.equal(identify(c,{...g,color:'white'},0,lib),null);
 assert.notEqual(related('3K4/3P4/8/8/2R2k2/8/1r6/8 w - - 0 1','win'),'adv-lucena');
 assert.equal(related('8/8/8/8/3k4/p4b2/8/K7 w - - 0 1','draw'),'adv-wrong');
 const r=await replay(e,lib,true,new AbortController().signal,()=>assert.fail('network'));
 assert.equal(r.view().side,'b');assert.equal(r.view().goal,'win');
});
test('explicit replay verifies the goal independently, never uploads games',async()=>{
 const f=lib.byId.get('adv-reti').positions[0],entry=lookup(new Chess(f),lib.lines);
 const event={fen:f,replay:true,game:{nick:'private'},before:'win'};
 let calls=0;
 const remote=async (fen,signal)=>{assert.equal(fen,f);assert.equal(signal.aborted,false);calls++;return entry};
 const r=await replay(event,{...lib,lines:{}},false,new AbortController().signal,remote);
 assert.equal(calls,1);assert.equal(r.view().goal,'draw');
 await r.play(entry[0]);assert.equal(calls,1);
 await assert.rejects(replay({...event,replay:false},lib,false,new AbortController().signal,remote));
});

import {freePlay} from './free.js';
test('free replay supports engine replies, hints, undo and cancellation',async()=>{
 const initial=new Chess().fen();
 let stopped=false;
 const run=freePlay(initial,{async evaluate(fen,hard){
   assert.equal(hard,true);
   return {best:new Chess(fen).moves({verbose:true})[0].lan,cp:30};
 },cancel(){stopped=true}},true);
 assert.equal((await run.hint()).lan.length,4);
 assert.ok(run.play('e2e4').pending);
 assert.equal((await run.reply()).pending,false);
 assert.equal(run.undo().fen,initial);
 const pending=run.hint();run.abort();await assert.rejects(pending);
 assert.ok(stopped);
});
