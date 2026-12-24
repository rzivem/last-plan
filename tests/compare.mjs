// node tests/compare.mjs /path/to/verified-original-app.js
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fixture} from './fixture.mjs';
import {Chess} from '../vendor/chess.js';
import * as S from '../style-v4.js';
const src=process.argv[2]?readFileSync(process.argv[2],'utf8'):execFileSync('git',['show','b22318e:app.js'],{encoding:'utf8'});
const old=Function('Chess','VAL','wpc','posKey',src.slice(src.indexOf('function isSacrifice'),src.indexOf('function phaseOf'))+
 src.slice(src.indexOf('const STYLE_V'),src.indexOf('function closestChar'))+';return gameStyleCounts')(
 Chess,S.VAL,cp=>100/(1+Math.exp(-.00368208*Math.max(-1000,Math.min(1000,cp)))),fen=>fen.split(' ').slice(0,4).join(' '));
const g=fixture();delete g.sc;
console.log('V3',old(g).me);
const t=performance.now();S.gameStyleCounts(g);const cold=performance.now()-t;
const warm=performance.now();S.gameStyleCounts(g);
console.log('ms',cold,performance.now()-warm);
console.table(S.playerTraits([g])._detail);
console.table(g.sc.me.rows.map(({i,k,id,w,d})=>({i,k,id,w,d})));
