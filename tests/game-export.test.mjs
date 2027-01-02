import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chess} from '../vendor/chess.js';
import {fixture} from './fixture.mjs';
import {neutralReview} from '../neutral.js';
import {exportGame,exportGames,MOTIFS} from '../game-export.js';

function review(g){
  const c=new Chess();
  const a={...g.analysis,fens:[c.fen(),...g.moves.map(u=>c.move(u).after)]};
  return {g,a,neutralAt:neutralReview(g,a)};
}

test('complete code map for the implemented neutral IDs only',()=>{
  const src=readFileSync(new URL('../neutral.js',import.meta.url),'utf8');
  assert.deepEqual(new Set(Object.keys(MOTIFS)),new Set(src.match(/\b\d+\.\d+\b/g)));
  assert.equal(Object.keys(MOTIFS).length,467);
  assert.ok(Object.values(MOTIFS).every(v=>/^[a-z0-9_]+$/.test(v)));
});

test('one game, both colors, all events, no names, annotations or cache leakage',async()=>{
  const g=fixture();
  g.nick=g.opp.name=g.text=g.url=g.notes.brush=g.san[0]='private';
  g.sc={comments:['private']};
  const snapshot=structuredClone(g),r=review(g);
  r.neutralAt(30);
  const x=await exportGame(r);
  assert.equal(x.moves.length,33);
  assert.equal(x.moves[0].san,'e4');
  assert.equal(x.moves[1].color,'b');
  assert.equal(x.moves[32].san,'Rd8#');
  assert.equal(x.result,'1-0');
  assert.deepEqual(x.moves[32].stockfish.after,{mateWinner:'w',mateMoves:0});
  assert.ok(x.moves[30].events.some(e=>e.id==='7.10'&&e.code==='queen_mate_sac'&&e.facts.follow==='d1d8'));
  assert.ok(x.moves[32].events.some(e=>e.code==='back_rank_mate'));
  assert.deepEqual(x.moves.map(m=>m.events.map(e=>e.id)),g.moves.map((_,i)=>r.neutralAt(i).map(e=>e.id)));
  assert.doesNotMatch(JSON.stringify(x),/private|comment|notes|[а-яё]/i);
  assert.deepEqual(g,snapshot);
  assert.deepEqual(x,await exportGame(review(g)));
});
test('Stockfish root, position, mate and terminal scores use White POV',async()=>{
  const g={moves:['f2f3','e7e5','g2g4','d8h4'],color:'black',result:'w',
    analysis:{whiteCp:[20,-13,-10,-99900,-100000],mpv:[[['f2f3',-12]],[['e7e5',17]],[],[['d8h4',99900]],[]]}};
  const x=await exportGame(review(g));
  assert.equal(x.player,'b');assert.equal(x.result,'0-1');
  const second=x.moves[1].stockfish;
  assert.equal(second.before.cp,-13);assert.equal(second.after.cp,-10);
  assert.deepEqual(second.multiPV,[{uci:'e7e5',cp:-17}]);
  const final=x.moves.at(-1).stockfish;
  assert.deepEqual(final.before,{mateWinner:'b',mateMoves:1});
  assert.deepEqual(final.multiPV,[{uci:'d8h4',mateWinner:'b',mateMoves:1}]);
  assert.deepEqual(final.after,{mateWinner:'b',mateMoves:0});
});
test('missing scores, timeout, cancellation, unfinished game and empty events',async()=>{
  const r=review({moves:['e2e4'],resultRaw:'*',result:'d',analysis:{whiteCp:[0],mpv:[[]]}});
  r.neutralAt=()=>[];
  const x=await exportGame(r);
  assert.equal(x.result,'*');assert.deepEqual(x.moves[0].events,[]);
  assert.deepEqual(x.moves[0].stockfish,{before:null,after:null,best:null,multiPV:[],depth:null,pv:null,engineBest:null});
  assert.equal(await exportGame(r,()=>false),null);
  r.a.fens[1]='invalid';await assert.rejects(exportGame(r),/mismatch/);
});

test('batch contains only selected game exports, preserves order and supports cancellation',async()=>{
  const first=fixture(),second={...fixture(),color:'black',result:'l'};
  const x=await exportGames([first,second],review);
  assert.equal(x.schema,'last-plan.games.v1');
  assert.deepEqual(x.games,[await exportGame(review(first)),await exportGame(review(second))]);
  let active=true,prepared=0;
  assert.equal(await exportGames([first,second],g=>{prepared++;return review(g)},()=>active,()=>{active=false}),null);
  assert.equal(prepared,1);
});
