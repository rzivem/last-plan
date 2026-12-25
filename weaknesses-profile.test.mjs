import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareWeaknesses,renderWeaknesses,weaknessCacheKey,catalogFingerprint,mergeWeaknessCache} from './weaknesses-profile.js';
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
