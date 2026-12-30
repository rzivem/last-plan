import {CAUSES} from './weaknesses.js?v=8';
import {referenceV8} from './detector-v8.js?v=1';

// One row per player-game. The same scoring function is used for the
// reference cohort and individual players. Never pool players for recurrence.
export const families={
  awareness:'Тактическая внимательность',tactics:'Реализация тактики',
  position:'Развитие, активность и структура',material:'Размены, материал и эндшпиль',king:'Безопасность короля'
};
const merge={opening:'position',activity:'position',pawns:'position',ending:'material'};
export const family=e=>e.cause==='endError'?'unknown':merge[e.group]||e.group;
const bands=Object.keys(referenceV8).map(Number);
const familyRates=Object.fromEntries(Object.keys(families).map((k,i)=>[k,bands.map(b=>referenceV8[b][i])]));
const awarenessRates=familyRates.awareness;
const mean=awarenessRates.reduce((s,v)=>s+v,0)/awarenessRates.length;
const slope=awarenessRates.reduce((s,v,i)=>s+(i-3)*(v-mean),0)/28;
export const reference={
  version:3,detector:8,clock:'600',games:700,playerSides:1400,perBand:100,range:[600,1299],cap:4,
  method:'Descriptive v8 rates from 700 rated Chess.com rapid 10+0 games. Practical primary-cause weight, probable material explanations contribute 0.5; cap 4 per family per side, per 100 decisions. Fitted awareness trend across seven equal-weight bands. Research sample not independent.',
  awareness:{mean,slope,rates:awarenessRates},familyRates
};
// The closest measured group can differ from the fitted trend when band
// means fluctuate. Do not extrapolate beyond the researched interval.
export function nearestAwareness(observed){
  if(!Number.isFinite(observed)||observed<0)return null;
  const {awareness:{rates,mean,slope},range}=reference;
  const rows=rates.map((value,i)=>{
    const band=range[0]+100*i;
    return {band,mean:value,delta:Math.abs(observed-value),fitted:mean+(band/100-9)*slope};
  });
  const min=Math.min(...rows.map(r=>r.delta));
  const nearest=rows.filter(r=>Math.abs(r.delta-min)<1e-8).map(({band,mean,delta})=>({band,mean,delta}));
  const fitted=rows.reduce((best,row)=>Math.abs(row.fitted-observed)<Math.abs(best.fitted-observed)?row:best);
  const scope=observed<Math.min(...rates)?'below':observed>Math.max(...rates)?'above':'within';
  return {nearest,trendBand:fitted.band,scope};
}
const tips={
  ignoredThreat:'После хода соперника проверь, какая фигура осталась под ударом.',
  hanging:'Перед ходом проверь, может ли соперник выгодно взять фигуру на новом поле.',
  fork:'Перед ходом проверь двойные удары соперника, особенно шах с нападением на фигуру.',
  pin:'Проверь, сможет ли защитник двигаться после связки.',
  skewer:'Проверь, какие фигуры стоят за королём или ферзём на одной линии.',
  discovery:'Проверь, какие линии откроются после отхода фигуры соперника.',
  missedMaterial:'Проверь все взятия и досчитай размен до конца.',
  awareness:'После намеченного хода найди самый опасный шах, взятие и угрозу соперника.',
  tactics:'Перед спокойным ходом рассмотри свои шахи, взятия и двойные удары.',
  king:'Проверь форсированные шахи соперника и свободные поля для короля.',
  material:'Сравни остаток материала и активность фигур после размена.',
  position:'Сравни активность фигур и защищённость пешек после двух ходов-кандидатов.'
};
const zero=()=>Object.fromEntries(Object.keys(families).map(k=>[k,0]));
export function scores(rows){
  const sums=zero(),critical={defense:0,advantage:0};
  let decisions=0;
  for(const item of rows){
    const row=item.row??item, factor=item.factor??1;
    decisions+=factor*row.decisions;
    const game=zero();
    for(const e of row.errors){
      if(Object.hasOwn(critical,e.critical))critical[e.critical]++;
      const k=family(e);
      if(Object.hasOwn(game,k))game[k]+=e.realization.practicalWeight*(e.detectorV8?.share??1);
    }
    for(const k in sums)sums[k]+=factor*Math.min(reference.cap,game[k]);
  }
  const rates=Object.fromEntries(Object.entries(sums).map(([k,v])=>[k,decisions?100*v/decisions:null]));
  return {playerGames:rows.length,decisions,critical,rates};
}

function repeatStats(list){
  const recent=list.slice(0,20),causes=new Map(),mid=Math.ceil(recent.length/2);
  for(const [index,{row,id,factor=1}] of recent.entries()){
    const hits=new Map();
    for(const e of row.errors){
      const k=family(e);
      if(!Object.hasOwn(families,k)||e.detectorV8?.confidence==='probable')continue;
      if(!hits.has(e.cause)||hits.get(e.cause).realization.practicalWeight<e.realization.practicalWeight)hits.set(e.cause,e);
    }
    for(const [cause,e] of hits){
      const k=family(e);
      if(!causes.has(cause))causes.set(cause,{cause,family:k,label:CAUSES[cause][1],tip:tips[cause]||tips[k],
        games:0,recent:0,older:0,score:0,examples:[]});
      const p=causes.get(cause);
      p.games++;p[index<mid?'recent':'older']++;
      const severity=Math.min(reference.cap,e.realization.practicalWeight);
      p.score+=factor*severity*2**(-index/10);
      p.examples.push({id,ply:e.ply,severity});
    }
  }
  for(const p of causes.values()){
    p.support=p.games>=3&&p.recent&&p.older?'persistent':p.games>=2&&p.recent?'emerging':'isolated';
    p.examples.sort((a,b)=>b.severity-a.severity);
  }
  return [...causes.values()].filter(p=>p.games>=2&&p.recent).sort((a,b)=>
    Number(b.support==='persistent')-Number(a.support==='persistent')||b.score-a.score);
}

export function periodsOf(list){
  const periods=[];
  for(let i=0;i<list.length;i+=10){
    const group=list.slice(i,i+10),stats=scores(group.map(x=>x.row));
    const total=group.reduce((sum,x)=>sum+x.row.errors.reduce((v,e)=>v+e.realization.practicalWeight,0),0);
    periods.push({games:group.length,complete:group.length===10,start:group.at(-1).date,end:group[0].date,
      decisions:stats.decisions,families:stats.rates,per100:stats.decisions?100*total/stats.decisions:null});
  }
  for(const [i,p] of periods.entries()){
    const older=periods[i+1];
    if(p.complete&&older?.complete&&p.per100!==null&&older.per100!==null){
      p.delta=p.per100-older.per100;
      p.familyDeltas=Object.fromEntries(Object.keys(families).map(k=>[k,p.families[k]-older.families[k]]));
    }
  }
  return periods;
}
export function ratingSample(list,band){
  const timed=list.filter(x=>x.eligible&&Number.isFinite(x.opponentRating));
  const current=timed.filter(x=>x.opponentRating>=band&&x.opponentRating<band+100).slice(0,20);
  const supplement=timed.filter(x=>x.opponentRating>=band-100&&x.opponentRating<band)
    .map(x=>({...x,step:Math.ceil((band-x.opponentRating)/10)})).sort((a,b)=>a.step-b.step||b.date-a.date)
    .slice(0,Math.max(0,10-current.length)).map(x=>({...x,factor:2**(-x.step/5)}));
  return {current,supplement,matched:[...current,...supplement]};
}
export function personal(entries,rating=null){
  const seen=new Set(),all=entries.filter(x=>x.row&&x.row.decisions>0).sort((a,b)=>b.date-a.date)
    .filter(x=>x.id==null||(!seen.has(x.id)&&seen.add(x.id)));
  const list=all.slice(0,100),recent=list.slice(0,20);
  const out={games:recent.length,priorities:repeatStats(recent),benchmark:null,reason:'control',periods:periodsOf(all)};
  const timed=list.filter(x=>x.eligible&&Number.isFinite(x.rating));
  const knownRating=Number.isFinite(rating)?rating:timed[0]?.rating;
  if(!Number.isFinite(knownRating))return out;
  const band=Math.floor(knownRating/100)*100;
  if(!(band>=600&&band<=1200))return {...out,reason:'outside'};
  const {current:own,supplement,matched}=ratingSample(list,band);
  const sample=scores(matched);
  const trend=reference.awareness;
  const current=trend.mean+(band/100-9)*trend.slope,next=band<1200?current+trend.slope:null;
  const currentMean=trend.rates[(band-reference.range[0])/100];
  const ready=matched.length>=10&&sample.decisions>=150;
  const observed=sample.rates.awareness;
  const b={band,games:matched.length,currentGames:own.length,decisions:sample.decisions,
    effectiveGames:matched.reduce((n,x)=>n+(x.factor??1),0),
    supplement:supplement.map(({id,opponentRating,factor})=>({id,rating:opponentRating,factor})),
    current,next,observed,currentMean,ready,currentDelta:ready?observed-currentMean:null,referenceGames:reference.perBand};
  const idx=(band-reference.range[0])/100;
  b.families=Object.fromEntries(Object.keys(families).map(k=>{
    const mean=reference.familyRates[k][idx],value=sample.rates[k];
    return [k,{mean,observed:value,delta:ready?value-mean:null}];
  }));
  const totalMean=Object.values(b.families).reduce((sum,r)=>sum+r.mean,0);
  const totalObserved=sample.decisions?Object.values(sample.rates).reduce((sum,v)=>sum+v,0):null;
  b.total={mean:totalMean,observed:totalObserved,delta:ready?totalObserved-totalMean:null};
  b.awarenessMatch=ready?nearestAwareness(observed):null;
  out.benchmark=b;
  const ratedOrder=[...matched].sort((a,b)=>b.date-a.date);
  if(ready){
    out.games=matched.length;out.priorities=repeatStats(ratedOrder);out.priorityScope='rating';
  }
  out.reason=next===null?'upperBound':!ready?'sample':b.observed<=next?'within':'noRepeat';
  if(out.reason==='noRepeat'){
    const focus=out.priorities.find(p=>p.family==='awareness'&&p.support==='persistent');
    if(focus){out.reason='focus';b.focus=focus;}
  }
  return out;
}
