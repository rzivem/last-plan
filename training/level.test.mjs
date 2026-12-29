import test from 'node:test';
import assert from 'node:assert/strict';
import {exam,practice,readLevel} from './level.js';
import {filtersFor} from '../puzzle-screen.js';
import fs from 'node:fs';
const pool=Array.from({length:10},(_,i)=>JSON.parse(fs.readFileSync(new URL('./bank/level'+(i+1)+'.json',import.meta.url)))).flat();
test('ten levels, four different exercises and ceiling',()=>{
 const a=exam(pool);
 for(let l=1;l<=10;l++){
  const ids=new Set();
  for(let i=1;i<=4;i++){
   assert.equal(a.current.level,l);assert.equal(a.number,i);
   ids.add(a.current.id);a.answer('best');
  }
  assert.equal(ids.size,4)
 }
 assert(a.done);assert.equal(a.rating,10);
});
test('errors accumulate across levels, solution and skip count once',()=>{
 const a=exam(pool);
 for(const status of ['best','alternative','best','wrong','revealed','skipped'])a.answer(status);
 assert(a.done);assert.equal(a.errors,3);assert.equal(a.rating,1);
 a.answer('wrong');assert.equal(a.errors,3);
});
test('only different tasks on selected difficulty at or above estimate raise the level',()=>{
 let r={rating:4,ids:[],level:0};
 for(let i=0;i<10;i++)r=practice(r,{id:i,level:2},'best',2);
 assert.equal(r.rating,4);
 for(let i=0;i<8;i++)r=practice(r,{id:1,level:4},'best',4);
 assert.equal(r.ids.length,1);
 r=practice(r,{id:1,level:4},'wrong',4);
 assert.equal(r.ids.length,0);
 for(let i=0;i<8;i++)r=practice(r,{id:i,level:4},'alternative',4);
 assert.equal(r.rating,5);
 assert.deepEqual(readLevel({getItem:()=>JSON.stringify(r)},'test'),r);
});
test('combined mode and exam isolation',()=>{
 assert(filtersFor('tactic').source.includes('reverse'));
 assert.equal(filtersFor('exam','king','9','end',true).level,'all');
});
