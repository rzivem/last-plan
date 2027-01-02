import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../vendor/chess.js';
import {LocalAnalysisProvider} from './provider.js';
import {legacyCheck} from './review-position.js';
import {createReviewProvider} from './review-provider.js';
test('review provider direct and JSON exchange match legacy board behavior without persistence',async()=>{
 const game=new Chess(),positions=[game.fen()];
 for(const move of ['f2f3','e7e5','g2g4','d8h4'])positions.push(game.move(move).after);
 positions.push('4k3/8/8/8/8/8/4R3/4K3 b - - 0 1');
 let calls=0;
 const provider=new LocalAnalysisProvider(),runner={run(...args){calls++;return provider.run(...args)}};
 const a=createReviewProvider({mode:'provider',provider:runner}),b=createReviewProvider({mode:'provider',json:false});
 for(const fen of positions){
   assert.equal(await a.check(fen),legacyCheck(fen));assert.equal(await b.check(fen),legacyCheck(fen));
 }
 assert.equal(await a.check(positions.at(-1)),'black');assert.equal(calls,positions.length);
 let sync=false;createReviewProvider().display(positions[0],null,v=>{sync=true;assert.equal(v,false)});assert.ok(sync);
});
test('abort, stale navigation, malformed response, retry and fallback do not overwrite a later view',async()=>{
 const fen=new Chess().fen(),white='4k3/8/8/8/8/8/4r3/4K3 w - - 0 1';
 let finish;
 const blocked={run:()=>new Promise(resolve=>{finish=resolve})};
 const first=createReviewProvider({mode:'provider',provider:blocked}),controller=new AbortController(),seen=[];
 const pending=first.display(fen,controller.signal,x=>seen.push(x));controller.abort();
 const next=createReviewProvider({mode:'provider',provider:{run:async()=>({status:'partial',result:{before:{fen:white,turn:'w',check:false}}})}});
 await next.display(white,null,x=>seen.push(x));
 finish({status:'cancelled',result:null});await pending;
 assert.deepEqual(seen,['white']);
 const fallback=createReviewProvider({mode:'provider',provider:{run:async()=>{throw Error('offline')}}});
 assert.equal(await fallback.check(white),'white');
 assert.equal(await fallback.check(white,controller.signal),null);
 assert.equal(await fallback.check(white),'white');
});
