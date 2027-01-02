import test from 'node:test';
import assert from 'node:assert/strict';
import {known,nonLosing,profitableSee,losing} from './see-result.js';
import {see} from './style-v4.js';
test('unknown is neither a loss nor a safe exchange',()=>{
 for(const [v,a,b,c,d] of [[null,0,0,0,0],[undefined,0,0,0,0],[NaN,0,0,0,0],[-1,1,0,0,1],[0,1,1,0,0],[1,1,1,1,0]])
  assert.deepEqual([known,nonLosing,profitableSee,losing].map(fn=>+fn(v)),[a,b,c,d]);
 assert.equal(see('7k/8/2N1n3/1N3n2/3p4/1N3n2/2N1n3/K7 w - - 0 1','c6d4'),null);
});
import {judge} from './puzzles.js';
test('unknown reply cannot certify a defense',async()=>{
 const task={fen:'7k/8/2N1n3/1N3n2/3p4/1N3n2/2N1n3/K7 b - - 0 1',reply:'c6d4',defense:true,cp:0,lines:[['h8g8',0]],ply:1};
 for(const cause of ['fork','hanging'])
  await assert.rejects(judge({...task,cause},'h8g8'),/размен/);
});
