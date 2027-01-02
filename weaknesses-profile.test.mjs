import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareWeaknesses,renderWeaknesses,weaknessCacheKey,catalogFingerprint,mergeWeaknessCache,errorEvidenceLines} from './weaknesses-profile.js';
import {makeProfileExport} from './profile-data.js';
import catalog from './opening-names.json' with {type:'json'};
function fixture(){
  const moves=['e2e4','e7e5','d1h5','g8f6','a2a3','b8c6'];
  const best=['e2e4','e7e5','d1h5','g8f6','h5e5','f6h5','h5e5'];
  const whiteCp=[0,0,0,0,0,-900,0];
  return {id:3,date:10,opp:{name:'Example'},moves,san:['e4','e5','Qh5','Nf6','a3','Nc6'],color:'white',result:'l',
    analysis:{v:4,best,whiteCp,mpv:best.map((u,i)=>[[u,i%2?-whiteCp[i]:whiteCp[i]]])}};
}
test('cache persists completed games, is reused after reload and invalidates after score or catalogue changes',async()=>{
  const g=fixture();let writes=0;
  const options={catalog,persist:async()=>{writes++}};
  const first=await prepareWeaknesses([g],options);assert.equal(writes,1);assert.equal(first.summary.errors,1);
  const restored=structuredClone(g);
  assert.deepEqual(await prepareWeaknesses([restored],options),first);assert.equal(writes,1);
  restored.analysis.whiteCp[5]=0;restored.analysis.mpv[5][0][1]=0;
  const second=await prepareWeaknesses([restored],options);assert.equal(second.summary.errors,0);assert.equal(writes,2);
  await prepareWeaknesses([restored],{...options,catalog:null});assert.equal(writes,3);
  await prepareWeaknesses([restored],{...options,catalog:{}});assert.equal(writes,4);
  assert.equal(weaknessCacheKey({...g,analysis:null},catalogFingerprint(catalog)),null);
});
test('cache merge does not replace changed analysis, notes or the game record',async()=>{
  const g=fixture();await prepareWeaknesses([g],{catalog});
  const live={...fixture(),notes:{shapes:[{orig:'a1',dest:'a2'}]}};
  const merged=mergeWeaknessCache(live,g.wc);
  assert.deepEqual(merged.notes,live.notes);assert.equal(merged.analysis,live.analysis);assert.deepEqual(merged.wc,g.wc);
  live.analysis.whiteCp[0]=10;
  assert.equal(mergeWeaknessCache(live,g.wc),null);
  assert.equal(mergeWeaknessCache(null,g.wc),null);
});
test('cancel and damaged cache never appear as error-free games',async()=>{
  const g=fixture();await prepareWeaknesses([g],{catalog});const bad=structuredClone(g);
  bad.wc.result.errors[0].ply=99;
  const fresh=await prepareWeaknesses([bad],{catalog});assert.equal(fresh.results[0].errors[0].ply,4);
  assert.equal(await prepareWeaknesses([g],{catalog,active:()=>false}),null);
  g.analysis=null;
  const r=await prepareWeaknesses([g],{catalog});assert.equal(r.summary.analyzedGames,0);assert.equal(r.summary.skipped,1);
});
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.style={};this.open=false}
  append(child){this.children.push(child)}
  replaceChildren(){this.children=[];this.textContent=''}
  get all(){return [this,...this.children.flatMap(c=>c.all)]}
}
test('collapsed groups, correct frequency, opens the original game and exact halfmove',async()=>{
  const g=fixture(),data=await prepareWeaknesses([g],{catalog}),node=new Element('div'),calls=[];
  const original=globalThis.document;globalThis.document={createElement:tag=>new Element(tag)};
  try{
    renderWeaknesses(node,data,[g],(game,ply)=>calls.push([game.id,ply]));
    assert.ok(node.all.some(e=>e.textContent==='Тактическая внимательность'));
    assert.ok(node.all.some(e=>e.textContent==='100%'));
    // Build the example buttons only after the cause is expanded.
    const cause=node.all.find(e=>e.tag==='details'&&e.className==='weak-cause');
    cause.open=true;cause.ontoggle();
    const button=node.all.find(e=>e.tag==='button'&&e.className==='weak-example');
    assert.ok(button);button.onclick();assert.deepEqual(calls,[[3,5]]);
    assert.ok(node.all.some(e=>e.textContent.includes('1 из 1')));
  }finally{globalThis.document=original}
});
test('export keeps event indices associated with history and includes skipped games',async()=>{
  const g=fixture(),unplayed={...fixture(),id:5,analysis:null};
  const weaknesses=await prepareWeaknesses([g,unplayed],{catalog});
  const p=makeProfileExport({cfg:{},games:[g,unplayed],weaknesses});
  assert.equal(p.weaknesses.summary.errors,1);
  assert.equal(p.weaknesses.summary.skipped,1);
  assert.equal(p.weaknesses.games[0].historyIndex,0);
  assert.equal(p.weaknesses.games[0].errors[0].ply,4);
  assert.equal(p.weaknesses.games[1],null);
  assert.equal(p.history[0].analysisVersion,4);
  assert.equal(makeProfileExport({cfg:{},games:[]}).weaknesses,null);
});
test('profile integration defines the section, review start ply and complete snapshot',()=>{
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
  assert.match(html,/id="weaknessStats"/);assert.match(app,/async function openReview\(g, back, startPly/);
  assert.match(app,/profileSnapshot=\{[^\n]*weaknesses/);
});

test('practical profile survives export, filters other accounts and invalidates on new PV',async()=>{
 const g={...fixture(),source:'chesscom',nick:'Tester',elo:{w:820,b:843},clock:'10+0'};
 const a=await prepareWeaknesses([g],{catalog,username:'tester'});
 assert.equal(a.summary.player.benchmark.band,800);
 assert.equal(a.summary.player.reason,'sample');
 assert.equal(a.summary.realization.total.observed,1);
 const b=await prepareWeaknesses([g],{catalog,username:'another'});
 assert.equal(b.summary.player.games,0);
 const key=weaknessCacheKey(g,'abc');
 g.analysis.pv=[['e2e4']];
 assert.notEqual(weaknessCacheKey(g,'abc'),key);
 const out=makeProfileExport({cfg:{},games:[g],weaknesses:a});
 assert.equal(out.weaknesses.summary.method.experiment.version,2);
 assert.equal(out.weaknesses.games[0].errors[0].realization.version,2);
});

test('benchmark uses only same-band Chess.com 10+0 games',async()=>{
 const good={...fixture(),source:'chesscom',nick:'Tester',elo:{w:820,b:843},clock:'10+0',rated:true};
 const games=[good,{...good,id:4,elo:{w:820,b:901}},{...good,id:5,rated:false},{...good,id:6,clock:'15+10'},{...good,id:7,source:'bot'}];
 const {summary}=await prepareWeaknesses(games,{catalog,username:'Tester',rating:830});
 assert.equal(summary.player.games,5);
 assert.equal(summary.player.benchmark.games,1);
 assert.equal(summary.player.benchmark.decisions,summary.decisions/5);
});
test('training panel renders priorities, matched rating guide and navigable examples',async()=>{
 const games=Array.from({length:10},(_,i)=>({...fixture(),id:i+10,date:i+1,source:'chesscom',nick:'Tester',elo:{w:820,b:843},clock:'10+0'}));
 const data=await prepareWeaknesses(games,{catalog,username:'Tester',rating:830});
 assert.equal(data.summary.player.priorities[0].games,10);
 // Ensure the benchmark rendering is tested separately from the sample threshold.
 data.summary.player.reason='focus';
 const {nearestAwareness}=await import('./priorities.js');
 Object.assign(data.summary.player.benchmark,{ready:true,observed:5,currentMean:6.36,currentDelta:-1.36,awarenessMatch:nearestAwareness(5),
   focus:data.summary.player.priorities[0]});
 const node=new Element('div'),calls=[];
 const original=globalThis.document;globalThis.document={createElement:tag=>new Element(tag)};
 try {
  renderWeaknesses(node,data,games,(g,p)=>calls.push([g.id,p]));
  assert.ok(node.all.some(e=>e.textContent==='Что тренировать'));
  assert.ok(node.all.some(e=>e.textContent==='900–999'));
  assert.ok(node.all.some(e=>e.textContent==='800–899'));
  assert.ok(node.all.some(e=>e.textContent==='6,36'));
  assert.ok(node.all.some(e=>e.textContent.includes('ниже среднего текущей сотни')));
  assert.ok(node.all.some(e=>e.textContent==='Практическая значимость'));
  assert.ok(node.all.some(e=>e.textContent==='Все группы · 800–899'));
  assert.ok(node.all.some(e=>e.textContent==='Ближайшая сотня по внимательности'));
  assert.ok(node.all.some(e=>e.textContent.includes('По сглаженному тренду ближе 1100–1199')));
  assert.ok(node.all.some(e=>e.textContent==='Сумма по пяти группам'));
  const detail=node.all.find(e=>e.className==='weak-priority');
  const btn=detail.all.find(e=>e.className==='weak-example');btn.onclick();
  assert.equal(calls[0][1],5);
  assert.ok(games.some(g=>g.id===calls[0][0]));
 }finally{globalThis.document=original}
});

test('actual group mean, fitted next target and minimum coverage stay distinct',async()=>{
 const {personal,reference}=await import('./priorities.js');
 const rows=Array.from({length:10},(_,i)=>({id:i,date:i,rating:820,opponentRating:843,eligible:true,row:{decisions:20,errors:[]}}));
 const a=personal(rows,830).benchmark;
 assert.equal(a.currentMean,reference.awareness.rates[2]);assert.equal(a.observed,0);
 assert.equal(a.ready,true);assert.equal(a.currentDelta,-6.36);
 assert.notEqual(a.current,a.currentMean);assert.ok(a.next<a.current);
 const highest=personal(rows.map(x=>({...x,rating:1250,opponentRating:1250})),1250);
 assert.equal(highest.reason,'upperBound');assert.equal(highest.benchmark.currentMean,5.03);
 assert.equal(highest.benchmark.next,null);assert.equal(highest.benchmark.ready,true);
 const few=personal(rows.slice(0,2),830).benchmark;
 assert.equal(few.ready,false);assert.equal(few.currentDelta,null);assert.equal(few.currentMean,6.36);
 const noGames=personal([],830).benchmark;
 assert.equal(noGames.games,0);assert.equal(noGames.observed,null);assert.equal(noGames.currentMean,6.36);
 assert.equal(personal(rows,1300).reason,'outside');
});
test('highest studied band still displays the current group, without a new target',async()=>{
 const games=[{...fixture(),source:'chesscom',nick:'Tester',elo:{w:1230,b:1250},clock:'10+0'}];
 const data=await prepareWeaknesses(games,{catalog,username:'Tester',rating:1230});
 const node=new Element('div');
 const original=globalThis.document;globalThis.document={createElement:tag=>new Element(tag)};
 try {
  renderWeaknesses(node,data,games,()=>{});
  assert.ok(node.all.some(e=>e.textContent==='1200–1299'));
  assert.ok(node.all.some(e=>e.textContent==='5,03'));
  assert.ok(node.all.some(e=>e.textContent.includes('1300–1399 пока нет')));
  assert.ok(node.all.some(e=>e.textContent==='Мало данных'));
 } finally {globalThis.document=original;}
});

test('nearest attention cohort distinguishes actual observations from fitted trend',async()=>{
 const {nearestAwareness,reference}=await import('./priorities.js');
 const m=nearestAwareness(5);
 assert.deepEqual(m.nearest.map(r=>r.band),[1200]);
 assert.equal(m.nearest[0].mean,5.03);
 assert.equal(m.trendBand,1100);
 assert.equal(nearestAwareness(0).scope,'below');
 assert.equal(nearestAwareness(20).scope,'above');
 assert.equal(nearestAwareness(null),null);
 assert.deepEqual(reference.familyRates.awareness,reference.awareness.rates);
});
test('all five family comparisons and total use the current band and matched sample',async()=>{
 const {personal,reference,scores,families}=await import('./priorities.js');
 const entries=Array.from({length:10},(_,i)=>({id:i,date:i,rating:820,opponentRating:843,eligible:true,row:{decisions:20,errors:[
  {cause:'fork',group:'awareness',realization:{practicalWeight:1}},
  {cause:'unknown',group:'unknown',realization:{practicalWeight:20}}
 ]}}));
 const a=personal(entries,830).benchmark;
 assert.equal(a.ready,true);assert.equal(a.awarenessMatch.nearest[0].band,1200);
 assert.equal(a.families.awareness.observed,5);
 assert.equal(a.families.awareness.mean,6.36);
 assert.equal(a.families.tactics.mean,5.51);
 assert.equal(a.families.position.mean,2.37);
 assert.equal(a.families.material.mean,2.32);
 assert.equal(a.families.king.mean,1.00);
 for(const k of Object.keys(families))assert.equal(a.families[k].observed,scores(entries.map(e=>e.row)).rates[k]);
 assert.equal(a.total.observed,5);
 assert.equal(a.total.mean, Object.values(reference.familyRates).reduce((s,r)=>s+r[2],0));
 assert.ok(Object.values(a.families).every(v=>!Object.hasOwn(v,'next')));
 const few=personal(entries.slice(0,2),830).benchmark;
 assert.equal(few.awarenessMatch,null);assert.equal(few.total.delta,null);
 assert.ok(Object.values(few.families).every(r=>r.delta===null));
});


test('evidence and punishment are distinct, including uncertain and legacy records',()=>{
 const allocation={cause:'giveaway',fraction:.5},e={weight:2,detectorV8:{confidence:'probable'},realization:{status:'immediate',practicalWeight:.8,retained:0}};
 const copy=structuredClone(e);
 const labels=errorEvidenceLines(e,allocation);
 assert.ok(labels.includes('Вероятная причина · v8'));
 assert.ok(labels.some(x=>x.startsWith('Практический вес')&&x.endsWith(' / 1 объективного')));
 assert.ok(labels.some(x=>x.includes('Сохранилось 0%')));
 assert.ok(labels.includes('Учтено 50% веса хода'));
 assert.deepEqual(e,copy);
 assert.ok(errorEvidenceLines(e,{...allocation,cause:'unknown'})[0].includes('не установлена'));
 const old={weight:1,realization:{status:'unobserved',practicalWeight:1,retained:null}};
 const l=errorEvidenceLines(old,{cause:'fork',fraction:1});
 assert.ok(l[0].includes('старый анализ'));assert.ok(l.some(x=>x.includes('Последствия не установлены')));
 assert.ok(!l.some(x=>x.includes('Сохранилось')));
});
