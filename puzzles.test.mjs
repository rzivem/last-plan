import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from './vendor/chess.js';
import {collectPuzzles,session,solution,judge,families} from './puzzles.js';
import {prepareWeaknesses} from './weaknesses-profile.js';
function game(){
 const moves=['e2e4','e7e5','d1h5','g8f6','a2a3','b8c6'];
 const best=['e2e4','e7e5','d1h5','g8f6','h5e5','f6h5','h5e5'];
 const whiteCp=[0,0,0,0,0,-900,0];
 return {id:3,date:10,source:'chesscom',nick:'Me',moves,color:'white',
  analysis:{v:4,best,whiteCp,mpv:best.map((u,i)=>[[u,i%2?-whiteCp[i]:whiteCp[i]]])}};
}
const g=game(),weaknesses=await prepareWeaknesses([g]);
const [task]=await collectPuzzles({games:[g],weaknesses},'me');
test('real detector positions are before the error, unique, and account specific',async()=>{
 assert.equal(task.ply,4);assert.equal(task.group,'awareness');assert.equal(task.defense,true);
 assert.equal(new Chess(task.fen).get('h5').type,'q');
 assert.equal(solution(task).original,'a3');assert.equal(solution(task).line[0],'Qxe5+');
 const snap={games:[g,g],weaknesses:{results:[weaknesses.results[0],weaknesses.results[0]]}};
 assert.equal((await collectPuzzles(snap,'me')).length,1);
 assert.equal((await collectPuzzles(snap,'other')).length,0);
 assert.equal(await collectPuzzles(snap,'me',()=>false),null);
});
test('legal alternatives outside MultiPV are searched from opponent POV, hanging queen rejected',async()=>{
 const search=async fen=>{assert.equal(new Chess(fen).turn(),'b');return {cp:5,best:'b8c6'};};
 assert.equal((await judge(task,'h5e5')).status,'best');
 assert.equal((await judge(task,'h5d1',search)).status,'alternative');
 assert.equal((await judge(task,'b2b3',search)).status,'wrong');
 assert.equal((await judge(task,'a2a3')).status,'wrong');
 assert.equal((await judge(task,'e1e8')).status,'illegal');
 await assert.rejects(judge(task,'h5d1',async()=>null));
});
test('saved alternative uses cached score, mate in one requires mate',async()=>{
 const t={...task,lines:[...task.lines,['h5d1',-12]]};
 assert.equal((await judge(t,'h5d1')).status,'alternative');
 assert.equal((await judge({...t,defense:false,cause:'missedMate'},'h5d1')).status,'wrong');
});
test('black to move, exact mate and underpromotion',async()=>{
 const c=new Chess();for(const u of ['f3','e5','g4'])c.move(u);
 const t={...task,fen:c.fen(),best:'d8h4',played:'a7a5',cause:'missedMate',defense:false};
 assert.equal((await judge(t,'d8h4')).san,'Qh4#');
 const promo={...t,fen:'8/P6k/8/8/8/8/8/K7 w - - 0 1',best:'a7a8n',played:'a7a8q',pv:null};
 assert.equal(solution(promo).line[0],'a8=N');
 assert.equal((await judge(promo,'a7a8n')).status,'best');
 assert.equal((await judge(promo,'a7a8')).status,'illegal');
});
test('five groups, no repeats in solved passes or at pass boundary',async()=>{
 const pool=Object.keys(families).map((group,i)=>({...task,id:i,group}));
 assert.equal(pool.length,5);
 for(const t of pool)assert.equal(session(pool,t.group).current,t);
 const r=session(pool,'all',()=>.5);
 let last=null;
 for(let pass=0;pass<4;pass++){
  const ids=new Set();
  for(let i=0;i<pool.length;i++){
   assert.notEqual(last,r.current.id);last=r.current.id;ids.add(last);
   await r.submit(task.best);r.next();
  }
  assert.equal(ids.size,pool.length);
 }
 assert.equal(session([]).current,null);
});
test('wrong, revealed, and skipped return later; retry and async cancellation',async()=>{
 const r=session([task,{...task,id:'second'}],'all',()=>.5);
 await r.submit(task.played);assert.equal(r.result.status,'wrong');
 r.retry();assert.equal(r.result,null);
 r.reveal();assert.equal(r.result.status,'shown');r.next();
 assert.equal(r.current.id,'second');await r.submit(task.best);r.next();assert.equal(r.current,task);
 let finish;
 const pending=r.submit('h5d1',()=>new Promise(resolve=>{finish=resolve}));
 assert.equal(await r.submit(task.best),null);
 r.retry();finish({cp:0,best:'b8c6'});assert.equal(await pending,null);assert.equal(r.result,null);
 assert.equal((await r.submit(task.best)).status,'best');
});
test('a different defense can concede evaluation while preventing the material loss',async()=>{
 const answer=await judge(task,'h5d1',async()=>({cp:38,best:'b8c6'}));
 assert.ok(answer.loss>2);assert.equal(answer.status,'alternative');
 assert.equal(solution(task).punishment,'Nxh5');
});
test('screen selects groups, handles an empty pool and supports solution / retry',async()=>{
 const {createTrainer}=await import('./puzzle-screen.js');
 const nodes=new Map();
 const $=id=>{
   if(!nodes.has(id))nodes.set(id,{options:[],add(x){this.options.push(x)},replaceChildren(){this.options=[]}});
   return nodes.get(id);
 };
 const oldWindow=globalThis.window,oldOption=globalThis.Option;
 let config,back=false;
 try{
  globalThis.window={scrollTo(){}};
  globalThis.Option=class{constructor(label,value){this.label=label;this.value=value}};
  const trainer=createTrainer({$,show(){},cancel(){},back(){back=true},Chessground(node,initial){
    config=initial;return {set(x){config=x},setAutoShapes(){},cancelMove(){},destroy(){}};
  }});
  await trainer.open({games:[g],weaknesses},'Me');
  assert.equal($('puzzleGroup').options.length,6);
  assert.equal(config.fen,task.fen);
  assert.equal($('puzzleNext').textContent,'Пропустить');
  await config.movable.events.after('a2','a3');
  assert.match($('puzzleFeedback').textContent,/не решена/);
  assert.equal($('puzzleFeedback').className,'puzzle-wrong');
  $('puzzleShow').onclick();assert.match($('puzzleFeedback').textContent,/Qxe5/);
  $('puzzleRetry').onclick();assert.equal(config.fen,task.fen);
  await config.movable.events.after('h5','e5');assert.match($('puzzleFeedback').textContent,/Лучший/);
  assert.equal($('puzzleNext').textContent,'Следующая задача');
  $('puzzleNext').onclick();assert.equal(config.fen,task.fen);
  $('puzzleGroup').value='king';$('puzzleGroup').onchange();
  assert.ok($('puzzleBoard').hidden);assert.ok($('puzzleNext').disabled);
  $('leavePuzzles').onclick();assert.equal(back,true);
 }finally{globalThis.window=oldWindow;globalThis.Option=oldOption}
});
