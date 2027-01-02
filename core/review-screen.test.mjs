import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chess} from '../vendor/chess.js';
import {createReviewProvider} from './review-provider.js';
import {LocalAnalysisProvider} from './provider.js';
// Exercise the production goto handler with a small DOM/Chessground stand-in.
// Full site, browser rendering and native IndexedDB remain separate checks.
const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const body=src.slice(src.indexOf('function goto(p) {'),src.indexOf("\n$('rvMoves').onclick"));
const make=(position)=>{
 const moves=['f2f3','e7e5','g2g4','d8h4'],b=new Chess(),fens=[b.fen()],san=[];
 for(const u of moves){const m=b.move(u);san.push(m.san);fens.push(m.after)}
 const board=[],rv={position,g:{moves,san},a:{fens,cls:['best','best','best','best'],whiteCp:[0,0,0,0,-100000],best:[]}};
 const dummy={style:{},classList:{add(){},remove(){},toggle(){}}};dummy.querySelector=()=>dummy;
 const deps={rv,$:()=>dummy,CLS:{best:{g:'',name:'Лучший'}},neutralCommentCard:()=>'',cfg:{ui:{comments:true}},
   rvUserShapes:()=>[],rcg:{set(x){board.push(x)},setAutoShapes(){}},lessonAtMove(){},wpc:()=>50,reviewUI:{move(){}}};
 const goto=Function(...Object.keys(deps),body+'\nreturn goto')(...Object.values(deps));
 return {goto,board,fens,rv};
};
test('real review navigation preserves immediate legacy board and provider checks',async()=>{
 const old=make(createReviewProvider());old.goto(4);
 assert.equal(old.board[0].check,'white');assert.equal(old.board[0].fen,old.fens[4]);
 old.goto(0);assert.equal(old.board.at(-1).check,false);
 const x=make(createReviewProvider({mode:'provider'}));x.goto(4);
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.deepEqual(x.board,[{fen:x.fens[4],lastMove:['d8','h4'],check:'white'}]);
 x.goto(0);await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(x.board.at(-1).check,false);
});
test('actual goto drops an obsolete asynchronous display and renders latest board',async()=>{
 const provider=new LocalAnalysisProvider(),pending=[];
 const x=make(createReviewProvider({mode:'provider',provider:{run:(input,opts)=>new Promise(resolve=>pending.push(async()=>resolve(await provider.run(input,opts))))}}));
 x.goto(4);x.goto(0);await pending[1]();await pending[0]();
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.deepEqual(x.board,[{fen:x.fens[0],lastMove:undefined,check:false}]);
 assert.match(src,/rv = \{ position:createReviewProvider/);
});
