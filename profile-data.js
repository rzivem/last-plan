// Data helpers shared between the profile screen and the machine-readable export.
export const displayNumber = value => Number.isFinite(value) ? value : null;
const cleanNick = value => typeof value === 'string' ? value.trim().slice(0,40) : '';
const key = value => cleanNick(value).toLowerCase();

export function migrateIdentity(cfg) {
  const cc = cleanNick(cfg.ccNick), local = cleanNick(cfg.nick);
  cfg.ccNick = cc;
  cfg.nick = cc || local || 'Игрок';
  if (cfg.ccRating && key(cfg.ccRating.username) !== key(cc)) delete cfg.ccRating;
  return cfg;
}
export function setIdentity(cfg, input) {
  const nick = cleanNick(input);
  const changed = key(nick) !== key(cfg.ccNick);
  if (changed) {
    cfg.ccLast = 0;
    cfg.ccChecked = 0;
    delete cfg.ccRating;
  }
  cfg.ccNick = nick;
  cfg.nick = nick || 'Игрок';
  if (changed) cfg.importNick = nick || null;
  return changed;
}

export const RATING_MODES = [['rapid','Рапид'],['blitz','Блиц'],['bullet','Пуля']];
export function ratingSnapshot(username, raw, fetchedAt=Date.now()) {
  const ratings = {};
  for (const mode of ['rapid','blitz','bullet','daily']) {
    const row = raw?.['chess_'+mode], last = row?.last;
    ratings[mode] = {
      rating: displayNumber(last?.rating),
      lastRatedGameAtUnixSec: displayNumber(last?.date),
      bestRating: displayNumber(row?.best?.rating)
    };
  }
  return {source:'chess.com/published-data-api',username, fetchedAtUnixMs:fetchedAt,ratings};
}
export function currentRating(cfg) {
  const snapshot = cfg.ccRating;
  return cfg.ccNick && snapshot && key(snapshot.username)===key(cfg.ccNick) ? snapshot : null;
}
export function summarizeAccuracy(games) {
  const accs=games.map(g=>g.analysis?.acc?.[g.color==='white'?'w':'b']).filter(Number.isFinite);
  return {meanPercent:accs.length?accs.reduce((a,b)=>a+b,0)/accs.length:null,analyzedGames:accs.length};
}
export function summarizeLengths(games,endKind) {
  const by={mate:[],stalemate:[],time:[]};
  for (const g of games) {
    const k=endKind(g);
    if (by[k]) by[k].push(Math.ceil(g.moves.length/2));
  }
  const summarize=a=>({games:a.length,meanMoves:a.length?a.reduce((x,y)=>x+y,0)/a.length:null});
  return {...summarize(Object.values(by).flat()),byTermination:Object.fromEntries(Object.entries(by).map(([k,a])=>[k,summarize(a)]))};
}
export function resultOf(g) {
  if (g.resultRaw==='*'||g.text==='Партия не завершена') return 'unfinished';
  return {w:'win',l:'loss',d:'draw'}[g.result]||'unknown';
}
export function summarizeResults(games) {
  const counts={total:games.length,wins:0,losses:0,draws:0,unfinished:0,unknown:0};
  for(const game of games) counts[({win:'wins',loss:'losses',draw:'draws',unfinished:'unfinished',unknown:'unknown'})[resultOf(game)]]++;
  const finished=counts.wins+counts.losses+counts.draws;
  return {...counts,finished,winRatePercent:finished?100*counts.wins/finished:null};
}
export function makeProfileExport({cfg,games,accuracy,length,style,near,openings,weaknesses,now=Date.now()}) {
  const history=games.map((g,i)=>{
    const side=g.color==='white'?'w':'b';
    const a=g.analysis, phase=a?.ph;
    return {dateUnixMs:displayNumber(g.date),player:g.nick||null,color:g.color,source:g.source||'bot',
      opponent:{name:g.opp?.name||null,rating:displayNumber(g.opp?.elo),type:g.opp?.profile||null},
      clock:g.clock||null,result:resultOf(g),rawResult:g.resultRaw||null,termination:g.termination||g.text||null,
      ratingAtGame:displayNumber(g.elo?.[side]),opponentRatingAtGame:displayNumber(g.elo?.[side==='w'?'b':'w']),
      opening:openings?.gameOpenings?.[i]||null,accuracyPercent:displayNumber(a?.acc?.[side]),
      accuracyByPhasePercent:{opening:displayNumber(phase?.[side+'open']),middlegame:displayNumber(phase?.[side+'mid']),endgame:displayNumber(phase?.[side+'end'])},
      analysisVersion:displayNumber(a?.v),sourceUrl:g.url||null,moveCount:Math.ceil(g.moves.length/2),movesUci:g.moves};
  });
  const counts=summarizeResults(games);
  return {
    schema:'last-plan.player-profile.v1',exportedAt:new Date(now).toISOString(),
    profile:{username:cfg.nick,chessComUsername:cfg.ccNick||null,chessComRating:currentRating(cfg)},
    methodology:{accuracy:'Last Plan Stockfish analysis: mean of player-side game accuracy (0–100); phase accuracy uses saved phase scores.',
      openings:'Most recent named position in the first 20 plies while opening phase applies; grouped by color and family. Win rate counts completed games including draws.',
      style:'STYLE_V4: relative observed choices among acceptable alternatives; 1–10 scale, 5 neutral, null = insufficient data. Comparisons use paired game intervals.',
      styleAxes:{aggr:'aggression',risk:'risk taking',press:'pressure',simpl:'simplification',greed:'material seeking',stub:'persistence'},
      rating:'Chess.com public last-rating snapshot, separate time controls; null means unavailable.',
      history:'All local games, UCI moves from the standard starting position; incomplete games are excluded from win rate.',
      averageGameLength:'Full moves (rounded up per game), only games ending by mate, stalemate or time.',
      weaknesses:'Weakness v8 on top of v6. See summary.method for practical weights, reference and uncertainty. Confirmed material causes contribute the full weight, probable causes half, hypotheses none; baseline v6 causes stay unchanged. Personal repeats cover up to 20 recent analyzed games, one hit per cause per game. The rating benchmark includes the observed mean of the current band (currentMean), the fitted next-band target (next), and currentDelta when the personal sample is sufficient. The benchmark includes descriptive current-band means and personal values for all five training families, plus their sum (excluding unknown and theory), and the nearest measured tactical-awareness band and fitted trend band. The rating benchmark uses Chess.com 10+0 games versus the current opponent rating hundred, supplemented to ten by the closest tens of the preceding hundred at progressively lower weight; both players must have a known rating and explicitly unrated games are excluded. Periods of ten analyzed games show practical weights per 100 decisions. Older imported games may have unknown rated status. Objective scores: player decisions with loss >= 2 percentage points on the engine evaluation-derived win-chance scale. Weight = (loss/10)^1.3. Shares include unknown reasons; attributions are heuristic. Conditional rate = measuredErrors/opportunities, not total errors/opportunities. Missing analysis is null, not zero; ply is zero-based. Reply is engine-recommended, not necessarily played.'},
    statistics:{...counts,accuracy,averageGameLength:length},
    style:style?{version:4,axes:Object.fromEntries(['aggr','risk','press','simpl','greed','stub'].map(k=>[k,{score:style[k]??null,
      observations:style._cnt?.[k]??0,detail:style._detail?.[k]??null,comparisons:style._compare?.[k]??null}])),
      gamesWithObservations:style._used,nearestBotCharacter:near?.name||null}:null,
    openings:openings?{unknownGames:openings.unknown,byColorAndFamily:openings.rows.map(({sum,...r})=>r)}:null,
    weaknesses:weaknesses?{summary:weaknesses.summary,games:games.map((g,i)=>{
      const r=weaknesses.results[i];return r?{...r,historyIndex:i}:null;
    })}:null,
    settings:{boardTheme:cfg.theme,analysisDepth:cfg.depth||'normal',evaluationBar:!!cfg.evalBar,bot:cfg.opp,clock:cfg.clock,color:cfg.color,customBotStyle:cfg.custom},
    history
  };
}

