import {experiment,enrich,comparison} from './realization.js?v=2';
import {personal,scores,reference,families} from './priorities.js?v=5';
// The profile layer owns caching and presentation. Analyses and the game
// history remain authoritative; the cache can always be regenerated.
import {WEAKNESS_VERSION,GROUPS,CAUSES,scanWeaknesses,summarizeWeaknesses} from './weaknesses.js?v=8';

import {detectSide,validDetails,applyDetails} from './main-detector.js?v=1';

const CACHE_VERSION=3;
const finite=Number.isFinite;
const own=(o,k)=>Object.hasOwn(o,k);
// Two independent 32-bit checksums plus length. This is a cache identity,
// not a security or authentication mechanism.
function fingerprint(value){
  const s=JSON.stringify(value);let a=2166136261,b=0x9e3779b9;
  for(let i=0;i<s.length;i++){
    const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,0x85ebca6b);
  }
  return s.length+':'+(a>>>0).toString(36)+':'+(b>>>0).toString(36);
}
export const catalogFingerprint=catalog=>catalog?fingerprint(catalog):'unavailable';
export function weaknessCacheKey(g,catalogKey){
  const a=g?.analysis,n=g?.moves?.length;
  if(!(a?.v>=3)||!Array.isArray(g.moves)||!n||!['white','black'].includes(g.color)||
    ![a.whiteCp,a.best,a.mpv].every(x=>Array.isArray(x)&&x.length===n+1))return null;
  return [CACHE_VERSION,WEAKNESS_VERSION,catalogKey,fingerprint([g.id??null,g.color,g.moves,a.v,a.whiteCp,a.best,a.mpv,a.pv,a.depth,a.mpvDepths,a.engineBest,a.audit])].join('/');
}
function validResult(g,r){
  if(!r||r.version!==WEAKNESS_VERSION||r.gameId!==(g.id??null)||r.color!==g.color||
    !Number.isInteger(r.decisions)||r.decisions<0||r.decisions>Math.ceil(g.moves.length/2)||
    !r.counts||typeof r.counts!=='object'||!Array.isArray(r.errors)||r.errors.length>r.decisions)return false;
  for(const [k,n] of Object.entries(r.counts))if(!own(CAUSES,k)||!Number.isInteger(n)||n<0||n>r.decisions)return false;
  const seen=new Set(), measured={};
  for(const e of r.errors){
    if(!e||!Number.isInteger(e.ply)||e.ply<0||e.ply>=g.moves.length||e.ply%2!==(g.color==='white'?0:1)||
      g.moves[e.ply]!==e.played||seen.has(e.ply)||!own(CAUSES,e.cause)||CAUSES[e.cause][0]!==e.group||
      !finite(e.loss)||e.loss<2||e.loss>100||!finite(e.weight)||e.weight<=0||
      !Array.isArray(e.allocations)||!e.allocations.length)return false;
    let sum=0;const parts=new Set();
    for(const p of e.allocations){
      if(!p||!own(CAUSES,p.cause)||CAUSES[p.cause][0]!==p.group||!finite(p.fraction)||
        p.fraction<=0||p.fraction>1||parts.has(p.cause))return false;
      parts.add(p.cause);sum+=p.fraction;
    }
    if(!parts.has(e.cause)||Math.abs(sum-1)>1e-8)return false;
    if(e.measured)measured[e.cause]=(measured[e.cause]||0)+1;
    seen.add(e.ply);
  }
  return Object.entries(measured).every(([k,n])=>n<=(r.counts[k]||0));
}
function matches(g,cache,catalogKey){
  const key=weaknessCacheKey(g,catalogKey);
  return !!key&&!!cache&&cache.catalog===catalogKey&&cache.key===key&&validResult(g,cache.result)&&validDetails(cache.result,cache.detectorV8);
}
function legacyResult(g,cache,catalogKey){
  if(cache?.catalog!==catalogKey||!validResult(g,cache.result))return null;
  const a=g.analysis;
  const key=[2,WEAKNESS_VERSION,catalogKey,fingerprint([g.id??null,g.color,g.moves,a.v,a.whiteCp,a.best,a.mpv,a.pv])].join('/');
  return cache.key===key?cache.result:null;
}
// Called inside a single read/write transaction; never restore deleted games
// and never overwrite concurrently changed analysis or annotations.
export function mergeWeaknessCache(current,cache){
  return current&&cache&&matches(current,cache,cache.catalog)?{...current,wc:cache}:null;
}
export async function prepareWeaknesses(games,{catalog=null,username='',rating=null,active=()=>true,onProgress=()=>{},persist=async()=>{}}={}){
  if(!active())return null;
  const catalogKey=catalogFingerprint(catalog),results=[];
  let last=performance.now();
  for(const g of games){
    if(!active())return null;
    let result=null,details=null;
    try{
      const key=weaknessCacheKey(g,catalogKey);
      if(key&&matches(g,g.wc,catalogKey)){result=g.wc.result;details=g.wc.detectorV8;}
      else if(key){
        result=legacyResult(g,g.wc,catalogKey)??await scanWeaknesses(g,{catalog,active});
        if(!active())return null;
        if(result&&validResult(g,result)){
          try{details=await detectSide(g,result,catalog,active);}catch(e){console.warn('detector v8',e);}
          if(!active())return null;
          if(validDetails(result,details)){
            g.wc={key,catalog:catalogKey,result,detectorV8:details};
            try{await persist(g);}catch(e){console.warn('weakness cache',e);}
          }else details=null;
        }else result=null;
      }
    }catch(e){console.warn('weakness analysis',e);}
    if(!active())return null;
    results.push(result?enrich(g,details?applyDetails(result,details):result):null);onProgress(results.length,games.length);
    if(performance.now()-last>12){await new Promise(resolve=>setTimeout(resolve,0));last=performance.now();}
  }
  if(!active())return null;
  const rows=results.filter(Boolean),summary=summarizeWeaknesses(results);
  const nick=String(username||'').trim().toLowerCase();
  const entries=games.map((g,i)=>{
    const side=g.color==='white'?'w':'b',other=side==='w'?'b':'w';
    const ownRating=g.elo?.[side],opponentRating=g.elo?.[other]??g.opp?.elo;
    return {id:g.id??g.url??i,date:g.date||0,row:results[i],rating:ownRating,opponentRating,
      eligible:g.source==='chesscom'&&g.clock==='10+0'&&g.rated!==false&&finite(ownRating)&&finite(opponentRating)};
  }).filter((_,i)=>games[i].source!=='chesscom'||!nick||games[i].nick?.toLowerCase()===nick);
  summary.realization=comparison(rows);
  summary.player=personal(entries,rating);
  const recent=entries.filter(x=>x.row).sort((a,b)=>b.date-a.date).slice(0,100);
  summary.training=scores(recent.map(x=>x.row));
  const confidence={};
  for(const row of rows)for(const e of row.errors){
    const c=e.detectorV8?.confidence??'legacy';
    confidence[c]=(confidence[c]||0)+1;
  }
  summary.detectorV8={version:8,covered:rows.filter(r=>r.detectorVersion===8).length,confidence};
  summary.method={experiment,reference,families,detector:'v8; confirmed material evidence shares 1, probable shares 0.5, hypotheses share 0; existing v6 reasons are retained with review flags.',ratingWeight:'Prior 100 Elo band fills to 10 from nearest 10-point bins. Weight = 2^(-ceil(distance/10)/5), applied to both family weight and decisions. Last 100 analyzed games; at most 20 matched. Periods of 10 independent consecutive analyzed games.'};
  return {results,summary};
}

const number=(x,d=1)=>finite(x)?Number(x.toFixed(d)).toLocaleString('ru-RU',{maximumFractionDigits:d}):'—';
const percent=x=>finite(x)?number(x)+'%':'—';
const date=x=>finite(x)?new Date(x).toLocaleDateString('ru-RU'):'';
const phases={open:'Дебют',mid:'Миттельшпиль',end:'Эндшпиль'};
// Display evidence separately from the estimated consequences. This is presentation only:
// no change to allocations, practical multipliers, cache versions, or puzzle eligibility.
const evidenceLabels={
  confirmed:'Причина подтверждена при углублении · v8',
  baseline:'Причина установлена прежним детектором · v8',
  review:'Прежняя причина · требует проверки',
  probable:'Вероятная причина · v8',
  hypothesis:'Гипотеза · недостаточно доказательств',
  unknown:'Причина не установлена',
  legacy:'Уровень доказательства неизвестен · старый анализ'
};
export function errorEvidenceLines(e,p){
  const confidence=e.detectorV8?.confidence??'legacy';
  const lines=[p.cause==='unknown'||p.cause==='endError'
    ? 'Причина этой доли не установлена'
    : evidenceLabels[confidence]??evidenceLabels.legacy];
  const r=e.realization;
  if(r&&finite(r.practicalWeight)&&finite(e.weight)&&finite(p.fraction))
    lines.push('Практический вес '+number(r.practicalWeight*p.fraction,2)+' / '+number(e.weight*p.fraction,2)+' объективного');
  if(r?.status==='unobserved'||!finite(r?.retained))
    lines.push('Последствия не установлены · без наблюдаемого ответа');
  else if(r.retained>=0&&r.retained<=1)
    lines.push('Сохранилось '+percent(100*r.retained)+' оценочной потери (до 3 ответов)');
  if(finite(p.fraction)&&p.fraction<1)
    lines.push('Учтено '+percent(p.fraction*100)+' веса хода');
  return lines;
}
export function renderWeaknesses(node,data,games,onMove){
  node.replaceChildren();
  const add=(parent,tag,text='',cls='')=>{
    const e=document.createElement(tag);e.textContent=text;
    if(cls)e.className=cls;parent.append(e);return e;
  };
  const s=data?.summary;
  if(!s?.analyzedGames){
    add(node,'p',games.length?'Нужен полный разбор партий с вариантами Stockfish.':'Слабости появятся после разбора партий.','weak-note');
    return;
  }
  add(node,'p',s.analyzedGames+' из '+games.length+' партий · '+s.decisions+' решений · '+s.errors+' ошибок','weak-coverage');
  if(s.skipped)add(node,'p','Пропущено партий: '+s.skipped+' (без пригодного разбора).','weak-note');
  if(!s.decisions){add(node,'p','Пока недостаточно ходов с выбором.','weak-note');return;}
  if(!s.errors)add(node,'p','В этих разборах нет ходов с потерей от 2 п. п.','weak-note');
  const player=s.player,b=player?.benchmark;
  if(player?.games){
    const panel=add(node,'section','','weak-panel');
    add(panel,'h3','Что тренировать','weak-heading');
    add(panel,'p',player.priorityScope==='rating'?'Рейтинговая подборка · '+player.games+' партий':'Последние '+player.games+' разобранных партий','weak-note');
    for(const p of player.priorities.slice(0,3)){
      const detail=add(panel,'details','','weak-priority');
      const head=add(detail,'summary','','weak-cause-head');
      add(head,'span',p.label);
      add(head,'b',p.games+' / '+player.games);
      add(detail,'p',p.support==='persistent'?'Устойчивый повтор в обеих половинах выборки.':'Повтор замечен, нужна дополнительная практика для проверки.','weak-note');
      add(detail,'p',p.tip,'weak-tip');
      for(const ex of p.examples.slice(0,3)){
        const g=games.find(x=>x.id===ex.id);
        if(!g)continue;
        const btn=add(detail,'button','','weak-example');
        btn.type='button';
        add(btn,'b','Ход '+(1+Math.floor(ex.ply/2))+(ex.ply%2?'… ':'. ')+(g.san?.[ex.ply]||g.moves?.[ex.ply]||''));
        add(btn,'small',[g.opp?.name||'Соперник',date(g.date)].filter(Boolean).join(' · '));
        btn.onclick=()=>onMove(g,ex.ply+1);
      }
    }
    if(!player.priorities.length)add(panel,'p','Пока нет повторяющихся причин в разных партиях.','weak-note');
    const target=add(node,'section','','weak-panel');
    add(target,'h3','Рейтинговые ориентиры','weak-heading');
    add(target,'p','Chess.com · 10+0 · тактическая внимательность','weak-note');
    if(b){
      const values=add(target,'div','','weak-metrics weak-metrics-compare');
      const currentLabel=b.band+'–'+(b.band+99);
      const nextLabel=(b.band+100)+'–'+(b.band+199);
      for(const [name,value,hint] of [
        ['Твой вес',b.ready?b.observed:null,b.ready?b.games+' парт.':'Мало данных'],
        [currentLabel,b.currentMean,'Среднее группы'],
        [nextLabel,b.next,b.next==null?'Нет выборки':'Ориентир роста']
      ]){
        const cell=add(values,'div','','weak-metric');
        add(cell,'small',name);add(cell,'strong',number(value,2));add(cell,'small',hint,'weak-metric-hint');
      }
      add(target,'p','Вес на 100 решений, меньше — лучше. По '+b.referenceGames+' партий на сотню.','weak-note');
      if(b.supplement?.length)add(target,'p','Своя сотня: '+b.currentGames+' · добор: '+b.supplement.length+' · с поправкой на рейтинг: '+number(b.effectiveGames,2)+' экв. партий.','weak-note');
      if(b.ready){
        const delta=b.currentDelta;
        const desc=Math.abs(delta)<.005?'Твой вес совпадает со средним текущей сотни.':
          'Твой вес на '+number(Math.abs(delta),2)+(delta>0?' выше':' ниже')+' среднего текущей сотни.';
        add(target,'p',desc,'weak-compare-result');
        if(b.awarenessMatch){
          const m=b.awarenessMatch,range=k=>k+'–'+(k+99);
          const match=add(target,'div','','weak-match');
          add(match,'small','Ближайшая сотня по внимательности');
          add(match,'strong',m.nearest.map(r=>range(r.band)).join(' / '));
          add(match,'p','Средний вес '+m.nearest.map(r=>number(r.mean,2)).join(' / ')+'.','weak-note');
          if(m.scope!=='within')add(match,'p',m.scope==='below'?'Твой вес ниже всех средних в исследовании.':'Твой вес выше всех средних в исследовании.','weak-note');
          if(!m.nearest.some(r=>r.band===m.trendBand))add(match,'p','По сглаженному тренду ближе '+range(m.trendBand)+'.','weak-note');
          add(match,'p','Сходство по одному показателю, не оценка твоего общего рейтинга.','weak-note');
        }
        if(b.focus){
          add(target,'p',b.focus.label,'weak-tip');
          add(target,'p',b.focus.tip,'weak-note');
        }else if(b.next!=null) add(target,'p',player.reason==='within'?'По этому показателю ты уже в пределах ориентира следующей сотни.':'Устойчивого повтора конкретной причины пока нет.','weak-note');
      }else add(target,'p','Подходящих партий '+b.games+' из 10, взвешенных решений '+number(b.decisions)+' из 150. Нужен рапид 10+0 против текущей или предыдущей сотни.','weak-note');
      if(b.families){
        const section=add(target,'section','','weak-peer-compare');
        add(section,'h4','Все группы · '+currentLabel,'weak-heading');
        const grid=add(section,'div','','weak-peer-table');
        const head=add(grid,'div','','weak-peer-row weak-peer-header');
        for(const label of ['Группа','Ты','Среднее'])add(head,'span',label);
        for(const [label,row] of Object.entries(b.families).map(([k,v])=>[families[k],v]).concat([['Сумма по пяти группам',b.total]])){
          const item=add(grid,'div','','weak-peer-row');
          add(item,'span',label);
          const yours=add(item,'b',number(b.ready?row.observed:null,2));
          if(b.ready&&Math.abs(row.delta)>=.005)yours.className=row.delta<0?'weak-peer-low':'weak-peer-high';
          add(item,'span',number(row.mean,2),'weak-peer-mean');
        }
        add(section,'p','По 100 решений, одинаковый расчёт для тебя и группы. Сумма исключает теорию и неустановленные причины.','weak-note');
        add(section,'p','Для остальных четырёх групп это описательное сравнение со своей сотней.','weak-note');
      }
      if(b.next==null)add(target,'p','Для сравнения с 1300–1399 пока нет выборки.','weak-note');
      const detail=add(target,'details','','weak-explain');
      add(detail,'summary','Как сравниваются рейтинги','weak-cause-head');
      add(detail,'p','Среднее текущей сотни взято непосредственно из исследования. Ориентир следующей сотни использует сглаженный тренд по 700 партиям и не гарантирует повышения рейтинга. Если партий текущей сотни меньше 10, добираются ближайшие десятки предыдущей. Вес добора уменьшается вдвое за 50 Elo. Нормы предварительные. Статус рейтинговой игры у старых импортов может быть неизвестен.','weak-note');
    }else if(player.reason==='outside')add(target,'p','Рейтинг вне изученного диапазона 600–1299.','weak-note');
    else add(target,'p','Нужны разобранные партии Chess.com 10+0 с известным рейтингом обоих игроков.','weak-note');
  }
  if(s.training&&s.realization){
    const box=add(node,'section','','weak-panel');
    add(box,'h3','Практическая значимость','weak-heading');
    add(box,'p','Последние '+s.training.playerGames+' разобранных партий · все соперники','weak-note');
    const t=s.realization.total,max=Math.max(1,...Object.values(s.training.rates).filter(finite));
    const rateRows=Object.entries(s.training.rates).sort((a,b)=>(b[1]??0)-(a[1]??0));
    for(const [k,v] of rateRows){
      const metric=add(box,'div','','weak-family');
      const title=add(metric,'div','','weak-family-head');
      add(title,'span',families[k]);add(title,'b',number(v,2));
      const track=add(metric,'div','','weak-track');
      add(track,'i').style.width=(finite(v)?100*v/max:0)+'%';
    }
    if(s.realization.groups.unknown?.errors){
      add(box,'p','Полностью или частично не установлена причина у '+s.realization.groups.unknown.errors+' ошибок · '+number(100*s.realization.groups.unknown.practicalShare)+'% практического веса.','weak-note');
    }
    const more=add(box,'details','','weak-explain');
    add(more,'summary','Как считается вес','weak-cause-head');
    add(more,'p','Вес учитывает последствия на протяжении до трёх ответов соперника. Суммарный вес до и после поправки: '+number(t.objectiveWeight)+' → '+number(t.practicalWeight)+'.','weak-note');
    add(more,'p','Ошибка — потеря оценки в момент хода; наказание — сколько этой потери сохранилось после ответов соперника. Без наблюдений вес не уменьшается.','weak-note');
    add(more,'p','Баллы на 100 решений, максимум 4 на группу за партию. Теория и неизвестные причины исключены из тренировочных направлений.','weak-note');
  }
  if(player?.periods?.length){
    const panel=add(node,'details','','weak-panel weak-explain');
    add(panel,'summary','Динамика ошибок · по 10 партий','weak-cause-head');
    add(panel,'p','От новых к старым. Практический вес на 100 решений; меньше — лучше. Соперники всех рейтингов. Неполные периоды не сравниваются.','weak-note');
    for(const p of player.periods){
      const detail=add(panel,'details','','weak-explain');
      const head=add(detail,'summary','','weak-cause-head');
      add(head,'span',date(p.start)+' – '+date(p.end)+(p.complete?'':' · '+p.games+'/10'));
      add(head,'b',number(p.per100,2)+(finite(p.delta)?' ('+(p.delta>0?'+':'')+number(p.delta,2)+')':''));
      const grid=add(detail,'div','','weak-peer-table');
      const header=add(grid,'div','','weak-peer-row weak-peer-header');
      for(const label of ['Группа','Вес','Изменение'])add(header,'span',label);
      for(const [k,v] of Object.entries(p.families)){
        const line=add(grid,'div','','weak-peer-row');
        add(line,'span',families[k]);add(line,'b',number(v,2));
        const d=p.familyDeltas?.[k];
        add(line,'span',finite(d)?(d>0?'+':'')+number(d,2):'—',finite(d)&&d!==0?(d<0?'weak-peer-low':'weak-peer-high'):'weak-peer-mean');
      }
    }
  }
  const audit=add(node,'details','','weak-audit');
  const auditHead=add(audit,'summary','','weak-summary');
  add(auditHead,'span','Подробная классификация','weak-label');
  add(audit,'p','Доли исходного веса по причинам. Практический вес учитывает ответы соперника.','weak-note');
  // Count each example once per assigned cause. Generate example buttons on
  // demand to avoid rendering thousands of moves at profile load.
  const examples=new Map();
  for(let i=0;i<data.results.length;i++){
    const r=data.results[i],g=games[i];if(!r||!g||r.gameId!==(g.id??null))continue;
    for(const e of r.errors)for(const p of e.allocations){
      if(!examples.has(p.cause))examples.set(p.cause,[]);
      examples.get(p.cause).push({g,e,p});
    }
  }
  const keys=Object.keys(GROUPS).sort((a,b)=>s.groups[b].weight-s.groups[a].weight);
  for(const k of keys){
    const row=s.groups[k];
    if(!row.errors&&!row.opportunities)continue;
    const group=add(audit,'details','','weak-group');
    const sum=add(group,'summary','','weak-summary');
    const label=add(sum,'div','','weak-label');
    add(label,'b',GROUPS[k]);
    add(label,'small',row.errors+' ош. · '+row.games+' парт.','weak-note');
    add(sum,'strong',percent(row.sharePercent),'weak-share');
    const track=add(group,'div','','weak-track');
    const bar=add(track,'i');bar.style.width=Math.max(0,Math.min(100,row.sharePercent))+'%';
    const causes=Object.keys(CAUSES).filter(c=>CAUSES[c][0]===k&&(s.causes[c].errors||s.causes[c].opportunities))
      .sort((a,b)=>s.causes[b].weight-s.causes[a].weight);
    if(!causes.length){add(group,'p','Нет установленных ошибок этой группы.','weak-note weak-empty');continue;}
    add(group,'p','Вес '+number(row.weight,2)+' · средняя потеря '+number(row.meanLoss)+' п. п.','weak-note');
    for(const c of causes){
      const m=s.causes[c],detail=add(group,'details','','weak-cause');
      const head=add(detail,'summary','','weak-cause-head');
      add(head,'span',CAUSES[c][1]);add(head,'b',percent(m.sharePercent));
      add(detail,'p',m.errors+' ош. · '+m.games+' парт. · вес '+number(m.weight,2),'weak-note');
      const practical=s.realization?.causes[c];
      if(practical)add(detail,'p','Практический вес '+number(practical.practicalWeight,2)+' · '+number(100*practical.practicalShare)+'% общего веса','weak-note');
      if(finite(m.meanLoss))add(detail,'p','Средняя потеря '+number(m.meanLoss)+' п. п.','weak-note');
      if(m.opportunities){
        add(detail,'p','Частота в измеримых ситуациях: '+m.measuredErrors+' из '+m.opportunities+' ('+percent(m.ratePercent)+'), '+m.opportunityGames+' парт.','weak-note');
      }else add(detail,'p','Частота: недостаточно данных о возможностях.','weak-note');
      const list=examples.get(c)||[];
      if(!list.length)continue;
      let shown=0,loaded=false;
      const box=add(detail,'div','','weak-examples');
      function more(){
        const end=Math.min(shown+8,list.length);
        while(shown<end){
          const {g,e,p}=list[shown++],button=add(box,'button','','weak-example');
          button.type='button';
          const move=(Math.floor(e.ply/2)+1)+(e.ply%2?'… ':'. ')+(g.san?.[e.ply]||e.played);
          add(button,'b',move+' · −'+number(e.loss)+' п. п.');
          add(button,'small',[g.opp?.name||'Соперник',date(g.date),phases[e.phase],e.opening?.label].filter(Boolean).join(' · '));
          for(const label of errorEvidenceLines(e,p))add(button,'small',label);
          button.onclick=()=>onMove(g,e.ply+1);
        }
        next.hidden=shown>=list.length;next.textContent='Показать ещё ('+(list.length-shown)+')';
      }
      const next=add(detail,'button','Показать ещё','weak-more');next.type='button';next.hidden=true;next.onclick=more;
      detail.ontoggle=()=>{
        if(detail.open&&!loaded){loaded=true;list.sort((a,b)=>b.e.weight*b.p.fraction-a.e.weight*a.p.fraction);more();}
      };
    }
  }
  add(audit,'p','Причины определяются по сохранённым оценкам и признакам позиции. Одна ошибка может иметь несколько причин с распределённым весом.','weak-note weak-foot');
}

