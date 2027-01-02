import {Chess} from '../vendor/chess.js';
import {createAnalysis} from './analysis.js';

// The board needs only the color of a checked king, not decision or repetition
// evidence. FEN-only history is deliberately unknown; no game data is modified.
export function legacyCheck(fen){
  const board=new Chess(fen);
  return board.inCheck()?(board.turn()==='w'?'white':'black'):false;
}
export function checkColor(position){
  return position.check?(position.turn==='w'?'white':'black'):false;
}
// Per-review cache; callers own the game, UI, navigation and lifecycle.
export function reviewPosition({capacity=128,legacy=false,core=createAnalysis({capacity})}={}){
  return Object.freeze({
    check(fen){
      if(!legacy){
        try{return checkColor(core.position({fen}))}catch{/* use established path */}
      }
      return legacyCheck(fen);
    },
    stats:()=>core.stats(),
    clear:()=>core.clear()
  });
}
