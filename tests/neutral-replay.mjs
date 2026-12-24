// Reproducible robustness/timing exercise, NOT labeled chess accuracy.
// Synthetic root scores/classes deliberately exercise branches in both directions.
import assert from 'node:assert/strict';
import {Chess} from '../vendor/chess.js';
import {neutralReview} from '../neutral.js';
let seed=13;
const seen=new Set(), times=[];
for(let j=0;j<20;j++){
  const c=new Chess(), moves=[], fens=[c.fen()], mpv=[], cls=[];
  for(let i=0;i<100&&!c.isGameOver();i++){
    const all=c.moves({verbose:true}), cap=all.filter(m=>m.captured);
    const candidates=cap.length&&i%3===0?cap:all;
    seed=seed*16807%2147483647;
    const m=candidates[seed%candidates.length];
    c.move(m.lan);
    moves.push(m.lan); fens.push(c.fen());
    mpv.push([[m.lan,0],...all.slice(0,4).map(x=>[x.lan,0])]);
    cls.push(i%5?'good':'blunder');
  }
  const at=neutralReview({moves},{fens,mpv,cls});
  for(let i=0;i<moves.length;i++){
    const start=performance.now();
    const events=at(i);
    times.push(performance.now()-start);
    assert.equal(new Set(events.map(e=>e.key)).size,events.length);
    for(const e of events){
      assert.equal(e.move,moves[i]);
      assert.equal(e.key,'neutral:'+e.id);
      seen.add(e.id);
    }
    assert.equal(at(i),events);
  }
}
times.sort((a,b)=>a-b);
const quantile=q=>times[Math.floor(times.length*q)];
console.log(JSON.stringify({plies:times.length,distinct:seen.size,medianMs:quantile(0.5),
  p95Ms:quantile(0.95),maxMs:times.at(-1),ids:[...seen]}));
