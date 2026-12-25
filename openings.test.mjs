import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from './opening-names.json' with {type:'json'};
import {Chess} from './vendor/chess.js';
import {openingLine,openingStats} from './openings.js';
import {neutralReview} from './neutral.js';
import {neutralCommentCard} from './review-comments.js';
import {exportGame} from './game-export.js';

function game(san) {
  const board=new Chess(), fens=[board.fen()];
  const moves=san.split(' ').map(s=>{
    const m=board.move(s);
    fens.push(m.after);
    return m.lan;
  });
  return {moves,fens,color:'white',result:'w'};
}
const italian=game('e4 e5 Nf3 Nc6 Bc4');
test('Italian, transposition, no lookahead and parity with replay',()=>{
  const line=openingLine(italian,catalog);
  assert.equal(line[0].eco,'B00');
  assert.equal(line[4].family,'Italian Game');
  assert.deepEqual(line,openingLine(italian,catalog,italian.fens));
  assert.deepEqual(openingLine(game('Nf3 Nc6 e4 e5 Bc4'),catalog).at(-1),line[4]);
});
test('same family across variants, distinct colors, incomplete and unanalyzed games',async()=>{
  const g=game('e4 c5'), analysis={ph:{wopen:80,bopen:40}};
  const {rows}=await openingStats([{...g,analysis},{...game('e4 c5 Nf3 d6'),result:'d',analysis:{ph:{wopen:100}}},
    {...g,result:'l'},{...g,resultRaw:'*',result:'d'},{...g,color:'black',analysis}],catalog);
  assert.equal(rows.length,2);
  assert.equal(rows[0].games,4);
  assert.equal(rows[0].accuracy,90);
  assert.equal(rows[0].winRate,100/3);
  assert.equal(rows[1].accuracy,40);
  assert.equal(rows[1].winRate,100);
});
test('unknown, missing data, cancellation and malformed input',async()=>{
  const g={...italian,resultRaw:'*'};
  const {rows,unknown}=await openingStats([g,{...g,moves:['e2e5']}],catalog);
  assert.equal(unknown,1);
  assert.equal(rows[0].accuracy,null);
  assert.equal(rows[0].winRate,null);
  assert.equal(await openingStats([g],catalog,()=>false),null);
  assert.deepEqual(openingLine(g,null),[]);
});
test('neutral motifs preserved, standalone card, export, no midgame label',async()=>{
  const g=game('e4 c5'), a={fens:g.fens,whiteCp:[20,10,20]};
  const at=neutralReview(g,a,()=>true,catalog);
  assert.deepEqual(at(1),neutralReview(g,a,()=>true)(1));
  assert.match(neutralCommentCard([], 'book',2,'c5',false,at.openingAt(1)),/Сицилианская/);
  assert.match(neutralCommentCard([{id:'1.1'}],'book',2,'c5',false,at.openingAt(1)),/data-motif="1.1"/);
  assert.equal((await exportGame({g,a,neutralAt:at})).moves[1].opening.eco,'B20');
  const long=game('e4 e5 '+'Nf3 Nc6 Ng1 Nb8 '.repeat(5).trim());
  assert.equal(openingLine(long,catalog).length,20);
  assert.equal(neutralReview(long,{fens:long.fens},null,catalog).openingAt(20),null);
});
test('castling rights distinguish positions, London groups both move orders',()=>{
  const g=game('d4 d5 Bf4');
  assert.equal(openingLine(g,catalog).at(-1).family,'London System');
  assert.equal(openingLine(game('d4 Nf6 Bf4'),catalog).at(-1).family,'London System');
  const fens=g.fens.map(f=>f.replace(' KQkq ',' - '));
  assert.equal(openingLine(g,catalog,fens).at(-1),null);
});
