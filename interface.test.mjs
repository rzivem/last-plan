import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {graphY,graphPly,eventsAt} from './timeline.js';
import {radar,face,rememberRating} from './interface.js';
test('white advantage always rises on both scales',()=>{
  assert.deepEqual([0,50,100].map(x=>graphY(x)),[100,50,0]);
  assert.deepEqual([-100000,-100,0,100,100000].map(x=>graphY(x,true)),[100,55,50,45,0]);
});
test('scrubbing is bounded by the initial and final positions',()=>{
  assert.deepEqual([-.1,0,.49,.5,.75,1,1.3].map(x=>graphPly(x,80)),[0,0,39,40,60,80,80]);
  assert.equal(graphPly(1,0),0);
});
test('events refer to positions after each move',()=>{
  const game={key:[0,3],a:{cls:['blunder','best','great','mistake']}};
  assert.deepEqual(eventsAt(game,false),[1,4]);assert.deepEqual(eventsAt(game,true),[1,3,4]);
});
test('no neutral placeholder value for unobserved style',()=>{
  const chart=radar({aggr:7,press:5});
  assert.equal(chart.match(/<circle/g).length,2);
  assert.ok(!chart.includes('NaN'));assert.ok(chart.includes('Риск —'));
});
test('approved portraits are distinct and Maia is a vector',()=>{
  assert.equal(new Set(['tal','carlsen','capablanca','karpov','korchnoi'].map(face)).size,5);
  assert.match(face('plain'),/svg/);
});
test('rating snapshots deduplicate and never mix accounts',()=>{
  const cfg={ccNick:'one'},save=n=>rememberRating(cfg,{ratings:{rapid:{rating:n}}});
  save(700);save(700);save(712);assert.deepEqual(cfg.trends.rapid,[700,712]);
  cfg.ccNick='two';save(800);assert.deepEqual(cfg.trends.rapid,[800]);
});
test('unique markup, stable navigation order and no custom editor',()=>{
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
  assert.deepEqual(ids.slice(-5),['openProfile','openBots','openGames','openPuzzles','openRep']);
  assert.doesNotMatch(html,/Свой бот|>Свои</);
});
