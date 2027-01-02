import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NEUTRAL_TEXTS } from '../neutral-texts.js';
import { neutralNotes, neutralCommentCard } from '../review-comments.js';
import { MOTIFS } from '../game-export.js';
const ev=(...ids)=>ids.map(id=>({id}));

test('exact detector comment coverage, no placeholder notes',()=>{
  assert.equal(Object.keys(NEUTRAL_TEXTS).length,467);
  assert.deepEqual(Object.keys(NEUTRAL_TEXTS).sort(),Object.keys(MOTIFS).sort());
  for(const [id,value] of Object.entries(NEUTRAL_TEXTS)){
    assert.equal(value.length,2,id);
    assert.ok(value.every(s=>typeof s==='string'&&s.trim().length>0),id);
    assert.deepEqual(neutralNotes(ev(id)),[{id,title:value[0],body:value[1]}]);
  }
});
test('stable ordering, error precedence, deduplication and fallback',()=>{
  const events=ev('12.1','14.11','15.1','1.1','28.13','28.13','29.99');
  const a=neutralNotes(events,'blunder');
  assert.equal(a[0].id,'28.13');
  assert.equal(a.filter(x=>['14.11','15.1'].includes(x.id)).length,1);
  assert.deepEqual(a,neutralNotes([...events].reverse(),'blunder'));
  assert.equal(neutralNotes(ev('1.34','7.10','13.3'),'best')[0].id,'7.10');
  assert.equal(neutralNotes(ev('1.38','6.1'),'best')[0].id,'6.1');
  assert.deepEqual(neutralNotes(ev('29.99'),'best'),[]);
});
test('safe HTML, compact card, move belongs to the correct color and no stale empty note',()=>{
  const html=neutralCommentCard(ev('6.1','15.7'),'best',33,'Rd8#');
  assert.match(html,/Белые · 17\. Rd8#/);
  assert.match(html,/data-motif="6.1"/);
  assert.match(html,/Другие ситуации \(1\)/);
  assert.ok(html.includes(NEUTRAL_TEXTS['6.1'][1]));
  const black=neutralCommentCard(ev('11.1','11.2'),'best',2,'<img onerror="">',true);
  assert.match(black,/Чёрные · 1…/);
  assert.match(black,/<details class="rv-more-notes" open>/);
  assert.doesNotMatch(black,/<img/);
  assert.equal(neutralCommentCard([],null,1,'e4'),'');
  assert.equal(neutralCommentCard(ev('6.1'),'best',0,''),'');
});
test('comments remain above the board, with tabbed summary below the board',()=>{
  const h=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.ok(h.indexOf('id="rvSummary"')>h.indexOf('id="rboard"'));
  assert.match(h,/data-panel="rvSummary"/);
  assert.ok(h.indexOf('id="rvComments"')<h.indexOf('id="rboard"'));
});
