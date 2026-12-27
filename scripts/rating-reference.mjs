// Rebuild the descriptive reference from the research v8 exports.
// Input: JSON lines, each line a full game or an array of the 50 games of a band.
// Reuse the saved positions, v6 pawn-line fallback and v2 realization weights.
import {createInterface} from 'node:readline';
import {lineEvidence,CAUSES} from '../weaknesses.js';
import {enrich} from '../realization.js';
import {scores,families,reference} from '../priorities.js';
const groups=new Map(),players=new Set(),gameIds=new Set();
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  const input=JSON.parse(line);
  for(const g of Array.isArray(input)?input:[input]){
    const band=Math.floor(g.players[0].rating/100)*100;
    if(g.clock!=='600'||Math.floor(g.players[1].rating/100)*100!==band||gameIds.has(g.id))throw Error('Unexpected game in reference');
    gameIds.add(g.id);
    for(const [i,s] of g.sides.entries()){
      const player=g.players[i].name;
      if(players.has(player))throw Error('Repeated player in reference');
      players.add(player);
      const a=g.analysis,row=s.weaknesses;
      if(row.version!==5)throw Error('Expected the original v5 classification');
      for(const e of row.errors)if(e.cause==='unknown'){
        const j=e.ply,sign=1-2*i;
        const x=lineEvidence({...e,fen:e.position+' 0 1',lines:a.mpv[j],
          cp:a.whiteCp[j]*sign,value:a.mpv[j].find(x=>x[0]===e.played)?.[1]??a.whiteCp[j+1]*sign,
          bestLine:a.pv?.[j],replyLine:a.pv?.[j+1]});
        if(x?.cause){e.cause=x.cause;e.group=CAUSES[x.cause][0];e.allocations=[{cause:e.cause,group:e.group,fraction:1}];}
        e.critical=x?.critical;
      }
      if(!groups.has(band))groups.set(band,[]);
      groups.get(band).push(enrich(g,row));
    }
  }
}
if(gameIds.size!==reference.games||players.size!==reference.players)throw Error('Wrong sample size');
const bands=Array.from({length:7},(_,i)=>reference.range[0]+i*100);
const summaries=bands.map(b=>{
 const rows=groups.get(b);
 if(rows?.length!==2*reference.perBand)throw Error('Wrong band size: '+b);
 return scores(rows);
});
const rates=Object.fromEntries(Object.keys(families).map(k=>[k,summaries.map(s=>Number(s.rates[k].toFixed(2)))]));
if(rates.awareness.some((v,i)=>v!==reference.awareness.rates[i]))throw Error('Reference awareness values do not match previous calibration');
console.log(JSON.stringify({rates,decisions:summaries.map(s=>s.decisions)},null,2));
