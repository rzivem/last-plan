// Run with node build-openings.mjs <directory containing a.tsv through e.tsv>.
// CC0 https://github.com/lichess-org/chess-openings/tree/48a8c0e733facfdc9a3723fe882e51ec28014074
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from './vendor/chess.js';
const records = {};
for (const volume of 'abcde') {
  const file = readFileSync((process.argv[2] || '.') + '/' + volume + '.tsv','utf8');
  for (const row of file.trim().split(/\r?\n/).slice(1)) {
    const [eco,name,pgn] = row.split('\t');
    const board = new Chess();
    for (const san of pgn.replace(/\d+\.\s*/g,'').split(/\s+/)) board.move(san);
    const key = board.fen().split(' ').slice(0,4).join(' ');
    if (records[key]) throw Error('Duplicate position: '+row);
    records[key] = [eco,name];
  }
}
writeFileSync('opening-names.json',JSON.stringify(records).replaceAll('],','],\n')+'\n');
console.log(Object.keys(records).length);
