import test from 'node:test';
import assert from 'node:assert/strict';
import {positions,queueFor,progress,structures,update} from './repertoire-study.js?v=2';
import {add,inspect,root,session,key,replay,fresh,readBackup} from './repertoire.js?v=2';

const p='e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5 e1g1 e8g8'.split(' ');
const graph=(...lines)=>{const g={};for(const l of lines)add(g,l);return g};
const game=(moves,color='white')=>({color,moves});
const day=86400000;
function record(g,path,color='white'){
  const s=session(g,color,[],'learn');
  for(const u of path)s.play(u);
  const {start,hits,tested,events,decisions}=s;
  return {date:123,mode:'learn',policy:'strict',bot:'',label:'',color,start,hits,tested,events,decisions,path:s.path};
}
test('coverage uses player turns and excludes games shorter than threshold',async()=>{
  const games=[game(p),game(p.slice(0,5)),game(p.slice(0,2)),game(['d2d4',...p.slice(1,5)]),game(p,'black')];
  const d=await inspect(games,'white',graph(p));
  assert.deepEqual(d.coverage.map(x=>[x.covered,x.total]),[[2,3],[1,1],[0,0],[0,0]]);
  assert.equal(d.misses[0].count,1);assert.equal(d.gaps.length,0);
  assert.equal(d.counts.get(root).get('e2e4'),3);
  const b=await inspect(games.concat(game(p.slice(0,5),'black')),'black',graph(p));
  assert.equal(b.coverage[0].total,1);
});
test('opponent deviation is a gap and not a personal miss',async()=>{
  const d=await inspect([game('e2e4 c7c5 g1f3 d7d6 c2c4'.split(' '))],'white',graph(p));
  assert.equal(d.gaps.length,1);assert.equal(d.misses.length,0);assert.equal(d.coverage[0].covered,0);
});
test('one card after transposition, side-specific',async()=>{
  const a='d2d4 g8f6 c2c4 e7e6 g1f3 d7d5 e2e3'.split(' ');
  const b='g1f3 g8f6 c2c4 e7e6 d2d4 d7d5 e2e3'.split(' ');
  const g=graph(a,b);
  const cards=await positions(g,'white');
  assert.equal(cards.size,6);assert.ok(cards.has(key(replay(a.slice(0,6)))));
  assert.ok(!(await positions(g,'black')).has(root));
});
test('spaced reviews do not accelerate with repeats on the same day',async()=>{
  const cards=await positions(graph(p),'white'),a=cards.get(root);
  update(a,true,0);update(a,true,10);assert.equal(a.due,day);
  update(a,true,day);assert.equal(a.due,4*day);
  update(a,false,day+2);assert.equal(a.due,day+600002);
  assert.ok(!queueFor(cards,day+3).includes(a));
  assert.equal(queueFor(cards,day+600002)[0],a);
  update(a,true,2*day);update(a,true,3*day);assert.equal(a.due,6*day);
  assert.equal(queueFor(cards,3*day,'weak').length,0);
});
test('single attempt after wrong answer and retry, import preserves progress',async()=>{
  const g=graph(p),h=record(g,['d2d4',...p]);
  const data=readBackup({format:'last-plan-repertoire-1',book:{...fresh('test'),white:g},history:[h]});
  const cards=await progress(await positions(data.book.white,'white'),data.history,'white');
  assert.equal(cards.get(root).attempts,1);assert.equal(cards.get(root).hits,0);
  assert.equal(queueFor(cards,1000,'weak').length,1);
  h.decisions[0].k='no';assert.throws(()=>readBackup({format:'last-plan-repertoire-1',book:data.book,history:[h]}));
});
test('new answers reset only the affected position, reordering does not',async()=>{
  const g=graph(p,['d2d4']),h=record(g,p);
  g[root].moves.reverse();
  assert.equal((await progress(await positions(g,'white'),[h],'white')).get(root).hits,1);
  add(g,['c2c4']);
  const cards=await progress(await positions(g,'white'),[h],'white');
  assert.equal(cards.get(root).hits,0);
  assert.equal(cards.get(key(replay(p.slice(0,2)))).hits,1);
});
test('old records count only verifiable attempts',async()=>{
  const g=graph(p),h=record(g,p);delete h.decisions;
  const cards=await progress(await positions(g,'white'),[h,{...h,tested:1}],'white');
  assert.equal(cards.get(root).attempts,1);
});
test('pawn patterns from positions, no initial tags',()=>{
  const tags=s=>structures(key(replay(s.split(' '))));
  assert.deepEqual(structures(root),[]);
  assert.deepEqual(tags('e2e4 e7e6 d2d4 d7d5 e4e5'),['Цепь французского типа','Закрытый центр']);
  assert.ok(tags('d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c4d5 e6d5 e2e3 c7c6').includes('Карлсбадская структура'));
  assert.ok(tags('e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g7g6 c2c4').includes('Центр Мароци'));
});
test('notes include opponent turns and endpoints without creating extra reviews',async()=>{
  const g=graph(p.slice(0,2)),notes=[];
  for(const node of Object.values(g))node.note='plan';
  const cards=await positions(g,'white',()=>true,notes);
  assert.equal(cards.size,1);assert.equal(notes.length,3);
});
