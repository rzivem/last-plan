import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../vendor/chess.js';
import {detectNeutral,neutralReview} from '../neutral.js';
import {fixture} from './fixture.mjs';
import {readFileSync} from 'node:fs';

const counts=[48,17,7,8,10,16,17,10,8,10,24,14,40,38,14,13,15,16,21,8,18,15,35,28,24,19,10,15,5];
const ids=(...args)=>detectNeutral(...args).map(x=>x.id);
function review(g){
 const c=new Chess();
 return neutralReview(g,{...g.analysis,fens:[c.fen(),...g.moves.map(u=>c.move(u).after)]});
}
function check(fen,u,yes,no=[],ctx={}){
 const c=new Chess(fen);assert.equal(c.move(u).lan,u);
 const list=ids(fen,u,ctx);
 for(const id of yes) assert.ok(list.includes(id),u+' missing '+id+' / '+list);
 for(const id of no) assert.ok(!list.includes(id),u+' unexpected '+id+' / '+list);
}
test('Notion section bounds and no neutral prose in the result',()=>{
 assert.equal(counts.reduce((a,b)=>a+b),523);
 const rules=readFileSync(new URL('../neutral.js',import.meta.url),'utf8').match(/\b\d+\.\d+\b/g);
 for(const id of rules){
  const [a,b]=id.split('.').map(Number);
  assert.ok(b>=1&&b<=counts[a-1],id);
 }
 const g=fixture(),before=JSON.stringify(g),a=review(g),b=review(g);
 for(let i=g.moves.length-1;i>=0;i--){
  const events=a(i);
  assert.equal(new Set(events.map(e=>e.id)).size,events.length);
  assert.ok(events.every(e=>e.move===g.moves[i]&&!e.comment&&!e.text&&e.facts));
 }
 g.moves.forEach((_,i)=>assert.deepEqual(a(i),b(i)));
 assert.equal(JSON.stringify(g),before);
 assert.deepEqual(a(-1),[]);assert.deepEqual(a(g.moves.length),[]);
});
test('Morphy vs Duke and Count, observed deflection, development and queen offer',()=>{
 const g=fixture(),events=review(g),at=i=>events(i).map(e=>e.id);
 assert.ok(!at(0).includes('16.1'));
 assert.ok(at(2).includes('11.11'));
 assert.ok(at(5).includes('1.24'));
 assert.ok(at(22).includes('11.5'));
 assert.ok(at(30).includes('7.10'));
 assert.ok(!at(31).includes('9.7'));
 assert.ok(at(32).includes('6.1'));
 g.moves.length=31;
 assert.ok(!review(g)(30).some(e=>e.id==='7.10'));
});
test('mirrored knight forks, absolutely pinned knight and discovered check',()=>{
 check('3q3k/8/8/4N3/8/8/8/K7 w - - 0 1','e5f7',['1.1']);
 check('k7/8/8/8/4n3/8/8/3Q3K b - - 0 1','e4f2',['1.1']);
 check('5r2/8/8/3q3r/8/3N4/8/k4K2 w - - 0 1','d3f4',[],['1.3']);
 check('4k3/8/8/8/8/8/4B3/K3R3 w - - 0 1','e2b5',['1.40','1.44']);
 check('8/8/8/R2pP2k/8/8/8/K7 w - d6 0 1','e5d6',['1.40']);
});
test('new pin and existing pin are distinct',()=>{
 check('4k3/4n3/8/8/8/8/8/K2R4 w - - 0 1','d1e1',['1.23','1.28','1.39']);
 check('4k3/4n3/8/8/8/8/8/K3R3 w - - 0 1','a1a2',[],['1.23','1.28']);
});
test('mate, promotion, stalemate alternative and missed mate without engine',()=>{
 check('7k/P7/7K/8/8/8/8/8 w - - 0 1','a7a8q',['8.2','8.3']);
 check('8/k1P5/2K5/8/8/8/8/8 w - - 0 1','c7c8r',['8.5','8.7','19.7']);
 check('7k/8/5KQ1/8/8/8/8/8 w - - 0 1','g6g7',['6.10'],['28.13']);
 check('7k/8/5KQ1/8/8/8/8/8 w - - 0 1','g6g5',['28.13']);
});
test('trade requires actual legal recapture and sacrifices need evidence',()=>{
 const fen='3rk3/8/8/8/8/8/P7/3RK3 w - - 0 1';
 check(fen,'d1d8',['26.1'],[],{next:'e8d8'});
 check(fen,'d1d8',[],['26.1'],{next:'a1a8'});
 const offer='4k3/5p2/8/6N1/8/8/8/K7 w - - 0 1';
 check(offer,'g5f7',[],['7.9','24.6'],{next:'e8f7'});
 check(offer,'g5f7',[],['7.9','24.6'],{next:'e8f7',lines:[['g5h3',0],['g5f7',-500]]});
});
test('rook file, passed pawn, pawn shield, opposition, mirror',()=>{
 check('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1','h2h3',['16.1']);
 check('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1','a1d1',['14.11','15.1']);
 check('7k/8/3p4/2P5/8/8/8/K7 w - - 0 1','c5d6',['19.3','13.20']);
 check('7K/8/8/8/2p5/3P4/8/k7 b - - 0 1','c4d3',['19.3','13.20']);
 check('8/8/4k3/8/8/4K3/P7/8 w - - 0 1','e3e4',['19.10','23.17']);
});
test('invalid move, missing clock and illegal continuation never create a story',()=>{
 const c=new Chess();assert.deepEqual(ids(c.fen(),'a1a8'),[]);
 check(c.fen(),'e2e4',['12.1'],['16.1','27.1','27.10','21.1','7.1'],{next:'e7e1'});
});
test('unique defense requires all legal alternatives, scores from side to move',()=>{
 const fen='7k/8/8/8/8/4K3/P7/8 b - - 0 1';
 const lines=[['h8g7',0],['h8g8',-300],['h8h7',-400]];
 check(fen,'h8g7',['10.1'],[],{lines});
 check(fen,'h8g7',[],['10.1'],{lines:lines.slice(0,2)});
 check(fen,'h8g7',[],['10.1'],{lines:[...lines.slice(0,2),null,['a1a2',-400]]});
 check(fen,'h8g7',[],['10.1'],{lines:[...lines,['h8g8',10]]});
});
test('rook endgame patterns require pawn, king and rook geometry',()=>{
 check('r7/8/8/8/4pk2/8/7R/4K3 w - - 0 1','h2h3',['19.13','23.6','23.8']);
 check('r7/8/8/8/4pk2/8/7R/2K5 w - - 0 1','h2h3',[],['19.13','23.8']);
 check('4K3/4P3/r6k/8/8/8/8/5R2 w - - 0 1','f1f4',['19.14','23.7']);
 check('4K3/8/r3P2k/8/8/8/8/5R2 w - - 0 1','f1f4',[],['19.14','23.7']);
});
test('castling rights and scored alternatives, no unsupported refusals',()=>{
 check('6k1/5ppp/8/8/8/8/5PPP/4K2R w K - 0 1','e1d1',['16.3']);
 check('6k1/5ppp/8/8/8/8/5PPP/4K2R w - - 0 1','e1d1',[],['16.3']);
 const c=new Chess();c.move('e4');c.move('e5');
 check(c.fen(),'g1f3',[],['11.13']);
 check(c.fen(),'g1f3',['11.13'],[],{lines:[['g1f3',30],['d1h5',10]]});
});
test('time control alone does not establish a flag or time pressure',()=>{
 const g=fixture();g.moves=['e2e4'];g.clock='10+0';g.result='w';
 assert.ok(!review(g)(0).some(e=>e.id.startsWith('27.')));
 g.text='У соперника кончилось время. Ты выиграл.';
 assert.ok(review(g)(0).some(e=>e.id==='27.10'&&e.facts.flag==='b'));
});
test('king fork requires legal captures on both targets',()=>{
 check('7k/8/8/2n1n3/8/3K4/8/8 w - - 0 1','d3d4',['1.12']);
 check('7k/8/3p4/2n1n3/8/3K4/8/8 w - - 0 1','d3d4',[],['1.12','14.20']);
});
test('existing rook support is not recreated by pushing the passer',()=>{
 check('7k/8/8/8/P7/8/8/R5K1 w - - 0 1','a4a5',[],['14.14','19.12']);
 check('7k/8/8/8/P7/8/8/1R4K1 w - - 0 1','b1a1',['14.14','19.12']);
});
test('an unrelated move does not create an existing mate threat',()=>{
 check('7k/1p6/5KQ1/8/8/8/P7/8 w - - 0 1','a2a3',['28.13'],['18.7']);
});
