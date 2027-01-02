import {applyBoardTheme,boardThemeButtons} from './board-themes.js?v=1';
import {initIcons,icon,gradeIcon,face,avatarInto,historyView,catalog as setupBots,preferences,identity,statistics,rememberRating,radar} from './interface.js?v=6.7';
import {timeline} from './timeline.js?v=6.2';
import { openingCatalog, showOpenings, phaseOf } from './openings.js?v=4';
import { migrateIdentity, setIdentity, ratingSnapshot, currentRating, RATING_MODES,
  summarizeAccuracy, summarizeLengths, summarizeResults, resultOf, makeProfileExport } from './profile-data.js?v=6';
import { prepareWeaknesses, renderWeaknesses, mergeWeaknessCache } from './weaknesses-profile.js?v=7';
import { inspectSide,planProbe,recordPass,assessProbe } from './main-detector.js?v=1';
import { neutralCommentCard } from './review-comments.js?v=4';
import { exportGame, exportGames } from './game-export.js?v=4';
import { neutralReview } from './neutral.js?v=5';
import { createReviewProvider } from './core/review-provider.js?v=1';
import { cached as styleCache, prepare as prepareStyle, playerTraits, commentInfo as styleComment } from './style-v4.js?v=4';
import { Chessground } from './vendor/chessground.min.js';
import { Chess, SQUARES } from './vendor/chess.js';
import { Maia3 } from './vendor/maia3/index.web.js';
const $ = id => document.getElementById(id);
const rnd = Math.random;

// ================= Конфигурация =================
// Уровни — в рейтинге Chess.com (рапид). Maia обучена на блице Lichess, поэтому
// рейтинг переводится через опорные точки ChessGoals (июль 2026): игроки с рейтингом
// на обоих сайтах, Chess.com рапид → Lichess блиц. Ниже 820 — линейное продолжение.
const CC2MAIA = [[500, 850], [700, 1000], [820, 1090], [910, 1160], [1005, 1225], [1095, 1290], [1185, 1360],
  [1280, 1425], [1370, 1490], [1420, 1555], [1580, 1685], [1730, 1820], [1870, 1950]];
function maiaElo(cc) {
  const a = CC2MAIA;
  if (cc <= a[0][0]) return a[0][1];
  for (let i = 1; i < a.length; i++) if (cc <= a[i][0]) {
    const [x0, y0] = a[i - 1], [x1, y1] = a[i];
    return Math.round(y0 + (y1 - y0) * (cc - x0) / (x1 - x0));
  }
  return a[a.length - 1][1];
}
// Как часто бот «замечает» собственный зевок (проверка Stockfish). Внизу почти не замечает:
// Maia и так играет на низких уровнях сильнее людей своего рейтинга.
const GUARD = [[500, .05], [700, .15], [900, .3], [1100, .42], [1300, .52], [1500, .62], [1650, .7], [1800, .78]];
function guardFor(cc) {
  if (cc <= GUARD[0][0]) return GUARD[0][1];
  for (let i = 1; i < GUARD.length; i++) if (cc <= GUARD[i][0]) {
    const [x0, y0] = GUARD[i - 1], [x1, y1] = GUARD[i];
    return y0 + (y1 - y0) * (cc - x0) / (x1 - x0);
  }
  return GUARD[GUARD.length - 1][1];
}
const CC_LEVELS = [500, 700, 900, 1100, 1300, 1500, 1650, 1800];
const LEVELS = CC_LEVELS.map(elo => ({
  id: 'lvl' + elo, name: `Maia ${elo}`, elo, maia: maiaElo(elo), profile: 'plain', guard: guardFor(elo),
}));

// Характеристики 1–10 (5 — нейтрально). Из них считаются веса бота.
const TRAITS = [
  { k: 'aggr',  name: 'Агрессия',  hint: 'шахи и ходы к чужому королю' },
  { k: 'risk',  name: 'Риск',      hint: 'жертвы ради инициативы' },
  { k: 'press', name: 'Давление',  hint: 'тихие ходы, отнимающие у соперника ходы' },
  { k: 'simpl', name: 'Упрощение', hint: 'тяга к разменам' },
  { k: 'greed', name: 'Жадность',  hint: 'берёт материал, который можно взять' },
  { k: 'stub',  name: 'Упорство',  hint: 'избегает повторений, не сдаётся' },
];
// Observed player style. Bot sliders retain their existing explanations.
const STYLE_HINT = {
  aggr: 'Усиление атаки на короля, вскрытие линий и выбор активных ходов при допустимой спокойной альтернативе.',
  risk: 'Новые уязвимости и предложения материала с признаками компенсации, либо выбор более защищённой позиции.',
  press: 'Воздействие на слабости и ограничение безопасных ответов при возможности выбрать другой план.',
  simpl: 'Добровольные размены, их предложения и переходы к менее сложной позиции, либо сохранение фигур.',
  greed: 'Локальный выигрыш материала при допустимой альтернативе и отказ от него ради другой наблюдаемой цели.',
  stub: 'Повторное усиление атаки, сохранение давления на одну цель и продолжение игры в трудной позиции.',
};
const CHAR_DEF = {
  tal:        { name: 'Таль',       title: 'Атакующий жертвователь', T: 1.15,
                desc: 'Шахи, ходы к королю, жертвы ради инициативы. Риск — его стихия.',
                st: { aggr: 10, risk: 10, press: 2, simpl: 1, greed: 2, stub: 5 } },
  karpov:     { name: 'Карпов',     title: 'Удав', T: .8,
                desc: 'Тихие ходы, отнимает у тебя пространство и ходы, ждёт ошибки.',
                st: { aggr: 2, risk: 1, press: 10, simpl: 8, greed: 5, stub: 6 } },
  capablanca: { name: 'Капабланка', title: 'Упроститель-техник', T: .7,
                desc: 'Меняет фигуры, переводит в выигранный эндшпиль, без лишних осложнений.',
                st: { aggr: 3, risk: 2, press: 5, simpl: 10, greed: 4, stub: 2 } },
  carlsen:    { name: 'Карлсен',    title: 'Выжиматель', T: .7,
                desc: 'Не соглашается на ничью, избегает повторений, давит в «равных» позициях.',
                st: { aggr: 4, risk: 2, press: 7, simpl: 6, greed: 6, stub: 10 } },
  korchnoi:   { name: 'Корчной',    title: 'Материалист', T: .9,
                desc: 'Берёт всё, что дают, принимает жертвы и потом упорно защищается.',
                st: { aggr: 4, risk: 7, press: 4, simpl: 2, greed: 10, stub: 8 } },
};
function weightsFrom(st, T) {
  const x = k => (st[k] - 5) / 5;               // −0.8 … +1
  const w = { T };
  w.check = 1.0 * x('aggr'); w.nearKing = .7 * x('aggr');
  if (x('risk') > 0) w.sacTolerance = .3 * x('risk'); else w.dropPenalty = 3 * -x('risk');
  w.quiet = .5 * x('press'); w.squeeze = .05 * Math.max(0, x('press'));
  w.tradeAhead = 1.0 * x('simpl'); w.tradeEven = .3 * x('simpl');
  w.captureValue = .25 * x('greed');
  w.repetition = -2.5 * x('stub');
  if (st.stub >= 8) w.dropPenalty = Math.max(w.dropPenalty || 0, 2 + 2 * x('stub'));
  return w;
}
const PROFILES = { plain: { T: 1.0 } };
for (const [k, d] of Object.entries(CHAR_DEF)) PROFILES[k] = { ...d, ...weightsFrom(d.st, d.T) };
const CHAR_LEVELS = [700, 1100, 1500];
const CHARACTERS = Object.entries(PROFILES).filter(([k]) => k !== 'plain').flatMap(([k, p]) =>
  CHAR_LEVELS.map(elo => ({ id: k + elo, name: `${p.name} ${elo}`, elo, maia: maiaElo(elo), profile: k, guard: guardFor(elo) })));
const CUSTOMS = LEVELS.map(l => ({ id: 'custom' + l.elo, name: `Свой бот ${l.elo}`, elo: l.elo, maia: l.maia, profile: 'custom', guard: l.guard }));
const OPPONENTS = [...LEVELS, ...CHARACTERS];

const CLOCKS = [
  { label: '1+0',  min: 1,  inc: 0,  kind: 'Пуля' },
  { label: '3+0',  min: 3,  inc: 0,  kind: 'Блиц' },
  { label: '3+2',  min: 3,  inc: 2,  kind: 'Блиц' },
  { label: '5+0',  min: 5,  inc: 0,  kind: 'Блиц' },
  { label: '5+3',  min: 5,  inc: 3,  kind: 'Блиц' },
  { label: '10+0', min: 10, inc: 0,  kind: 'Рапид' },
  { label: '10+5', min: 10, inc: 5,  kind: 'Рапид' },
  { label: '15+10',min: 15, inc: 10, kind: 'Рапид' },
  { label: '∞',    min: 0,  inc: 0,  kind: 'Без часов' },
];

// ================= Сохранённый выбор =================
const cfg = Object.assign({ opp: 'lvl700', clock: '10+0', color: 'random', evalBar: true, nick: 'Игрок', theme: 'classic' },
  JSON.parse(localStorage.getItem('chessCfg2') || '{}'));
if (!OPPONENTS.find(o => o.id === cfg.opp)) cfg.opp = 'lvl700';
if (!CLOCKS.find(c => c.label === cfg.clock)) cfg.clock = '10+0';
const MID_ST = { aggr: 5, risk: 5, press: 5, simpl: 5, greed: 5, stub: 5 };
cfg.custom = Object.assign({ ...MID_ST }, cfg.custom || {});
const save = () => localStorage.setItem('chessCfg2', JSON.stringify(cfg));
migrateIdentity(cfg); save();
const opp = () => OPPONENTS.find(o => o.id === cfg.opp);
const clk = () => CLOCKS.find(c => c.label === cfg.clock);

// ================= Maia =================
const maia = new Maia3({
  variant: '5m',
  url: 'https://cdn.jsdelivr.net/npm/maia3-js@0.2.0/models/maia3_5m.onnx',
  wasmPaths: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/',
  numThreads: 1,
  onProgress: (l, t) => {
    $('maiaLoad').textContent = t ? `Скачивание нейросети… ${Math.round(100 * l / t)}% (~22 МБ, один раз)`
                                  : `Скачивание нейросети… ${(l / 1048576).toFixed(1)} МБ`;
  },
});
try { navigator.storage?.persist?.(); } catch {}
let maiaReady = false;
const setStart = () => { const b = $('start'); b.disabled = !maiaReady; b.textContent = maiaReady ? 'Играть' : 'Нейросеть загружается…'; };
setStart();
$('maiaLoad').textContent = 'Подготовка нейросети…';
maia.load().then(() => {
  maiaReady = true; setStart(); $('maiaLoad').classList.add('ok');
  // Stockfish lanes initialize on demand.
}).catch(err => {
  console.error(err);
  $('maiaLoad').innerHTML = 'Не удалось загрузить нейросеть: ' + err.message + '<br>Закрой другие вкладки и нажми сюда, чтобы перезагрузить.';
  $('maiaLoad').onclick = () => location.reload();
  $('maiaLoad').classList.add('err');
});

// ================= Экраны и меню =================
function traitBars(st, extra) {
  return `<div class="traits">${TRAITS.map(t => {
    const v = st[t.k];
    return `<div class="trait" title="${t.hint}"><span>${t.name}</span>${v == null
      ? '<i class="bar empty"></i><b class="muted">—</b>'
      : `<i class="bar"><em style="width:${v * 10}%"></em></i><b>${Number.isInteger(v) && !extra ? v : v.toFixed(1)}</b>`}</div>`;
  }).join('')}</div>`;
}
let endings;
let pane='homePane',activeScreen='',anchor='homePane';
const scrollMemory=new Map();
function locationKey(){return activeScreen==='profile'?pane:activeScreen}
function show(id,next=pane){
  const before=locationKey(),target=id==='profile'?next:id;
  if(before!==target)scrollMemory.set(before,window.scrollY);
  if(activeScreen==='review'&&id!=='review'){reviewUI.stop();rv?.positionPending?.abort()}
  if(activeScreen==='puzzleScreen'&&id!=='puzzleScreen')trainer?.close();
  if(activeScreen==='endgames'&&id!=='endgames'){endings?.close();endings=null}
  if(id==='profile')pane=next;
  activeScreen=id;
  document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('active',s.id===id));
  for(const name of ['homePane','tab-history','tab-settings'])$(name).hidden=name!==pane;
  const selected=id==='menu'?'openBots':(id==='rep'||id==='endgames')?'openRep':id==='puzzleScreen'?'openPuzzles':pane==='tab-history'?'openGames':'openProfile';
  document.body.dataset.screen=id;
  for(const b of $('dock').children){
    if(b.id===selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }
  if(before!==target)window.scrollTo(0,scrollMemory.get(target)||0);
  if(id==='profile'&&pane==='homePane'&&before!==target)refreshEndgames();
}
function visit(next){
  const already=locationKey()===next;
  if(already){window.scrollTo(0,0);return}
  if(next==='menu')return show('menu');
  const reload=activeScreen!=='profile'&&!profileSnapshot;
  show('profile',next);
  if(reload)openProfile(true);
}
function refreshPanels(){
  const snap=profileSnapshot;
  document.body.classList.toggle('noPriority',!cfg.ui.priorities);
  if(!snap)return;
  statistics(cfg,snap.games,summarizeResults(snap.games),snap.accuracy,snap.length);
  if(snap.style)renderStyle(snap.games,snap.accuracy,snap.length,snap.style,snap.near);
  if(!$('repProgress').hidden)repertoireSummary();else $('openRep').dataset.due='';
}
let resumeToken=0;
async function repertoireSummary(){
  const token=++resumeToken,node=$('repResume');
  try{
    const {storage}=await import('./repertoire-store.js?v=6');
    const db=await storage();
    try{
      const list=await db.list(),b=list.find(x=>x.id===localStorage.getItem('lpRep'))||list[0];
      if(!b){node.textContent='Создай первый репертуар в разделе «Дебюты».';return}
      const {positions,progress,queueFor}=await import('./repertoire-study.js?v=2');
      let n=0,seen=0,due=0;
      for(const color of ['white','black']){
        const cards=await positions(b[color],color);
        await progress(cards,await db.attempts(b.id,color),color);
        n+=cards.size;seen+=[...cards.values()].filter(a=>a.attempts).length;
        due+=queueFor(cards).length;
      }
      if(token!==resumeToken)return;
      node.textContent=b.name+' · проверено '+seen+' / '+n+' · к повторению '+due;
      const bar=document.createElement('progress');bar.max=n||1;bar.value=seen;node.append(bar);
      $('openRep').dataset.due=due?String(due):'';
    }finally{db.close?.()}
  }catch{node.textContent='Не удалось прочитать репертуар.'}
}
const BOTS = [
  { k: 'plain', name: 'Maia', title: 'Человеческий бот',
    desc: 'Нейросеть, обученная на партиях живых людей: играет и ошибается как человек своего рейтинга. Уровни — в рейтинге Chess.com (рапид). Все характеристики ровно на 5 — точка отсчёта для остальных ботов.',
    st: MID_ST, list: LEVELS },
  ...Object.keys(CHAR_DEF).map(k => [k, PROFILES[k]]).map(([k, p]) =>
    ({ k, name: p.name, title: p.title, desc: p.desc, st: p.st, list: CHARACTERS.filter(c => c.profile === k) })),
];
cfg.lvl = cfg.lvl || {};
const curOpp = opp();
if (curOpp) cfg.lvl[curOpp.profile] = curOpp.id;
function botOpp(b) { return b.list.find(o => o.id === cfg.lvl[b.k]) || b.list[Math.floor((b.list.length - 1) / 2)]; }
initIcons();
setupBots(BOTS,cfg,save,botOpp,CLOCKS,startGame);
const populateHistory=historyView(Chess,resultOf);

// ================= Stockfish: проверка ходов и шкала =================
const SF_WASM = 'https://unpkg.com/stockfish@19.0.2/bin/stockfish-19-lite-single.wasm';
// The primary lane is shared with play and puzzles. Only game reviews use a second worker.
function stockfishLane() {
  let sf = null, sfQueue = Promise.resolve(), sfKind = null, sfSearching = false, cancel = null;
  function discardSf(w) {
    if (sf === w) sf = null;
    // Messages queued by a dead worker must never reach the next position.
    w.onmessage = w.onerror = null;
    try { w.terminate(); } catch {}
  }
  function sfStop() { if (sfKind === 'review') { cancel?.(); return; } if (sf && sfSearching) { try { sf.postMessage('stop'); } catch {} } }
  // One worker/one search. A false result means no trustworthy completed search.
  // A cold worker gets time to load its WASM before starting the search timer.
  function sfRun(kind, cmds, onLine, timeoutMs, accept = () => true, active = () => true) {
    if (kind !== 'eval' && sfKind === 'eval') sfStop();
    const p = sfQueue.then(() => new Promise(res => {
      if (!active()) { res(false); return; }
      const cold = !sf;
      let w;
      try { w = sf ||= new Worker('vendor/sf19.js#' + encodeURIComponent(SF_WASM)); }
      catch { res(false); return; }
      sfKind = kind;
      let done = false, started = false, timer, grace;
      const fin = ok => {
        if (done) return;
        done = true; clearTimeout(timer); clearTimeout(grace);
        cancel = null; sfKind = null; sfSearching = false;
        if (!ok) discardSf(w);
        else {
          w.onmessage = null;
          w.onerror = () => discardSf(w);
        }
        res(ok);
      };
      cancel = () => fin(false);
      const search = () => {
        if (done || started) return;
        started = true; sfSearching = true; clearTimeout(timer);
        timer = setTimeout(() => {
          try { w.postMessage('stop'); } catch { fin(false); return; }
          grace = setTimeout(() => fin(false), 800);
        }, timeoutMs);
        try { cmds.forEach(c => w.postMessage(c)); } catch { fin(false); }
      };
      w.onerror = () => fin(false);
      w.onmessage = e => {
        if (done || sf !== w || typeof e.data !== 'string') return;
        const l = e.data;
        if (!started) { if (l.trim() === 'readyok') search(); return; }
        try {
          onLine(l);
          if (l.startsWith('bestmove')) fin(accept(l));
        } catch { fin(false); }
      };
      if (cold) {
        timer = setTimeout(() => fin(false), 25000);
        try {
          w.postMessage('uci'); w.postMessage('setoption name Hash value 16'); w.postMessage('isready');
        } catch { fin(false); }
      } else search();
    }));
    sfQueue = p.catch(() => {});
    return p;
  }

  return {run:sfRun,stop:sfStop,get kind(){return sfKind;},get queue(){return sfQueue;},
    release(){cancel?.();if(sf)discardSf(sf);}};
}
const primarySF=stockfishLane(), helperSF=stockfishLane(), sfRun=primarySF.run;
function sfStop(){primarySF.stop();helperSF.release();}

// Оценка списка ходов: возвращает Map uci -> cp (с точки зрения ходящего)
let guardJob = 0;
async function scoreMoves(fen, moves, depth) {
  const job = ++guardJob, scores = new Map();
  const ok = await sfRun('guard', [
    'setoption name MultiPV value ' + moves.length,
    'position fen ' + fen,
    `go depth ${depth} movetime 700 searchmoves ${moves.join(' ')}`,
  ], line => {
    if (job !== guardJob || !line.startsWith('info') || !line.includes(' pv ')) return;
    const m = line.match(/score (cp|mate) (-?\d+)/), pv = line.match(/ pv (\S+)/);
    if (m && pv) scores.set(pv[1], m[1] === 'mate' ? (+m[2] > 0 ? 10000 - +m[2] : -10000 - +m[2]) : +m[2]);
  }, 3000);
  return ok ? scores : new Map();
}
const winP = cp => 1 / (1 + Math.exp(-0.00368 * cp));

let evalFen = null, evalQueued = false;
function askEval() {
  if (!cfg.evalBar) return;
  evalFen = chess.fen();
  if (primarySF.kind === 'eval') sfStop();
  if (evalQueued) return;
  evalQueued = true;
  primarySF.queue.then(() => {
    evalQueued = false;
    const fen = evalFen, stm = fen.split(' ')[1];
    if (!fen) return;
    sfRun('eval', ['setoption name MultiPV value 1', 'position fen ' + fen, 'go depth 14 movetime 1500'], line => {
      if (!line.startsWith('info') || !line.includes(' score ') || fen !== chess.fen()) return;
      const m = line.match(/score (cp|mate) (-?\d+)/); if (!m) return;
      const v = +m[2] * (stm === 'w' ? 1 : -1);
      setEval(m[1] === 'mate' ? { mate: v } : { cp: v });
    }, 2500);
  });
}
function setEval(e) {
  let pct, txt;
  if (e.mate !== undefined) { pct = e.mate > 0 ? 100 : 0; txt = (e.mate > 0 ? '+M' : '-M') + Math.abs(e.mate); }
  else { pct = 100 * winP(e.cp); txt = (e.cp >= 0 ? '+' : '−') + (Math.abs(e.cp) / 100).toFixed(2); }
  $('evalfill').style.width = (game.player === 'black' ? 100 - pct : pct) + '%';
  $('evaltext').textContent = txt;
}

// ================= Выбор хода ботом =================
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const posKey = fen => fen.split(' ').slice(0, 4).join(' ');
// Дебютная база: позиции из открытого справочника дебютов Lichess (CC0), хранятся как хэши «расстановка + очередь хода»
let BOOK = null, bookP = null;
const bookHash = fen => { const s = fen.split(' ').slice(0, 2).join(' '); let x = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x.toString(36); };
function bookReady() {
  if (!bookP) bookP = fetch('book.json').then(r => r.json()).then(d => { BOOK = new Set(d.p.split(',')); return BOOK; }).catch(e => { console.warn('book', e); bookP = null; return null; });
  return bookP;
}
bookReady();

function features(fen, uci, seen) {
  const c = new Chess(fen);
  const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const enemyK = c.board().flat().find(x => x && x.type === 'k' && x.color === c.turn());
  const dist = enemyK ? Math.max(Math.abs(enemyK.square.charCodeAt(0) - m.to.charCodeAt(0)), Math.abs(+enemyK.square[1] - +m.to[1])) : 9;
  const capV = m.captured ? VAL[m.captured] : 0;
  return {
    check: m.san.includes('+') || m.san.includes('#'),
    capture: !!m.captured, capV,
    trade: !!m.captured && m.piece !== 'p' && capV >= VAL[m.piece] - .5,
    nearKing: dist <= 2 && m.piece !== 'k',
    quiet: !m.captured && !m.san.includes('+'),
    oppMob: c.moves().length,
    repeat: seen.has(posKey(c.fen())),
  };
}

async function botMove(position = chess, o = opp()) {
  const chessBoard = position, P = PROFILES[o.profile];
  const fen = chessBoard.fen();
  const legal = chessBoard.moves({ verbose: true });
  if (legal.length === 1) return legal[0].lan || (legal[0].from + legal[0].to + (legal[0].promotion || ''));

  // 1) Maia: распределение «человеческих» ходов для заданного эло
  const priorMoves = chessBoard.history({ verbose: true }).map(m => m.from + m.to + (m.promotion || ''));
  const [res] = await maia.predictBatch([{ fen, selfElo: o.maia, oppoElo: o.maia, priorMoves: priorMoves.slice(-8).length ? priorMoves : undefined }], { topK: 0 });
  let cands = [...res.moves.entries()].sort((a, b) => b[1] - a[1]);
  let cum = 0, top = [];
  for (const [u, p] of cands) { top.push({ uci: u, p }); cum += p; if ((cum > .97 && top.length >= 2) || top.length >= 8) break; }

  // 2) Stockfish оценивает кандидатов
  const depth = o.maia >= 1500 ? 10 : 8;
  const scores = await scoreMoves(fen, top.map(t => t.uci), depth);
  const best = Math.max(...top.map(t => scores.get(t.uci) ?? -99999));
  const bestW = winP(best);

  // 3) Характер + проверка зевков
  const seen = new Set(chessBoard.history({ verbose: true }).map(m => posKey(m.before)));
  const mobAvg = [];
  for (const t of top) {
    t.f = features(fen, t.uci, seen);
    t.drop = scores.has(t.uci) ? Math.max(0, bestW - winP(scores.get(t.uci))) : .5;
    mobAvg.push(t.f.oppMob);
  }
  const mob = mobAvg.reduce((a, b) => a + b, 0) / mobAvg.length;
  for (const t of top) {
    const f = t.f; let b = 0;
    if (P.check && f.check) b += P.check;
    if (P.nearKing && f.nearKing) b += P.nearKing;
    if (P.capture && f.capture) b += P.capture;
    if (P.captureValue && f.capture) b += P.captureValue * f.capV;
    if (P.quiet && f.quiet) b += P.quiet;
    if (P.squeeze) b -= P.squeeze * (f.oppMob - mob);
    if (P.tradeAhead && f.trade && bestW > .62) b += P.tradeAhead;
    if (P.tradeEven && f.trade && bestW <= .62) b += P.tradeEven;
    if (P.repetition && f.repeat && bestW > .4) b += P.repetition;
    if (P.dropPenalty) b -= P.dropPenalty * t.drop;
    let w = Math.pow(t.p, 1 / P.T) * Math.exp(b);
    if (t.drop > .2) {                                 // зевок
      const attacking = P.sacTolerance && (f.check || f.nearKing) && t.drop < P.sacTolerance + .1;
      w *= 1 - o.guard * (attacking ? .3 : 1);
    }
    t.w = w;
  }
  // 4) Сэмплирование
  const total = top.reduce((a, t) => a + t.w, 0);
  let r = rnd() * total;
  for (const t of top) { r -= t.w; if (r <= 0) return t.uci; }
  return top[0].uci;
}

// ================= Партия =================
const chess = new Chess();
const game = { active: false, player: 'white', clock: null, time: {}, last: 0, timer: null, token: 0 };
const turnColor = () => chess.turn() === 'w' ? 'white' : 'black';
const botSide = () => game.player === 'white' ? 'black' : 'white';

const cg = Chessground($('board'), {
  animation: { enabled: true, duration: 260 },
  movable: { free: false, showDests: true, events: { after: onUserMove } },
  draggable: { showGhost: false, distance: 3 },
  coordinates: true,
  addPieceZIndex: false,
  premovable: { enabled: false },
  highlight: { lastMove: true, check: true },
});

function dests() {
  const map = new Map();
  for (const s of SQUARES) {
    const ms = chess.moves({ square: s, verbose: true });
    if (ms.length) map.set(s, ms.map(m => m.to));
  }
  return map;
}

function startGame() {
  if (batch.running) batch.stop = true, rvJob++;
  if (!maiaReady) return;
  game.token++;
  game.player = cfg.color === 'random' ? (rnd() < .5 ? 'white' : 'black') : cfg.color;
  const c = clk();
  game.clock = c.min ? c : null;
  game.time = { white: c.min * 60000, black: c.min * 60000 };
  game.active = true;
  chess.reset();
  sfStop();
  const o = opp();
  $('oppName').textContent = o.name;
  $('opponentFace').innerHTML=face(o.profile);
  avatarInto($('playerFace'),cfg);
  $('opponentSide').textContent=game.player==='white'?'Чёрные':'Белые';
  $('playerSide').textContent=game.player==='white'?'Белые':'Чёрные';
  $('game').dataset.player=game.player;
  $('timeControl').textContent=c.min?c.label:'Без часов';
  $('resultFace').innerHTML=face(o.profile);
  $('myName').textContent = cfg.nick;
  game.opp = o; game.clockLabel = c.label; game.started = Date.now();
  $('evalrow').classList.toggle('hidden', !cfg.evalBar);
  $('evalbar').classList.toggle('flip', false);
  $('evalfill').style.background = game.player === 'black' ? '#403d39' : '#f0f0f0';
  $('evalbar').style.background = game.player === 'black' ? '#f0f0f0' : '#403d39';
  setEval({ cp: 20 });
  $('over').classList.add('hidden');
  show('game');
  cg.set({ orientation: game.player, fen: chess.fen(), lastMove: undefined, check: false });
  cg.redrawAll();
  sync(); startTimer(); askEval();
  if (turnColor() !== game.player) setTimeout(runBot, 500);
}

async function runBot() {
  if (!game.active || turnColor() === game.player) return;
  const token = game.token, fen = chess.fen();
  const t0 = performance.now();
  let uci;
  try { uci = await botMove(); } catch (e) { console.error(e); $('status').textContent = 'Ошибка бота: ' + e.message; return; }
  // «человеческая» пауза, но с оглядкой на часы
  let want = 500 + rnd() * 900;
  const wait = Math.max(0, want - (performance.now() - t0));
  await new Promise(r => setTimeout(r, wait));
  if (token !== game.token || !game.active || chess.fen() !== fen) return;
  const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
  if (move) { if (!move.promotion && !move.flags.includes('e')) cg.move(move.from, move.to); afterMove(move, true); }
}

function onUserMove(from, to) {
  if (!game.active) return;
  const p = chess.get(from);
  const promo = p && p.type === 'p' && (to[1] === '8' || to[1] === '1');
  let move;
  try { move = chess.move({ from, to, promotion: promo ? 'q' : undefined }); } catch { sync(); return; }
  afterMove(move, false);
}

function afterMove(move, byBot) {
  if (game.clock) { tick(); if ((move.color === 'w') === (game.player === 'white')) game.time[game.player] += game.clock.inc * 1000; }
  sync(); askEval();
  if (checkEnd()) return;
  if (!byBot) setTimeout(runBot, 50);
}

function sync() {
  const hist = chess.history({ verbose: true });
  const last = hist[hist.length - 1];
  const mine = game.active && turnColor() === game.player;
  cg.set({
    fen: chess.fen(), turnColor: turnColor(),
    check: chess.inCheck() ? turnColor() : false,
    lastMove: last ? [last.from, last.to] : undefined,
    movable: { color: game.player, dests: mine ? dests() : new Map() },
  });
  $('moves').innerHTML=hist.map((m,i)=>
    (i%2?'':'<b>'+String(i/2+1)+'.</b>')+'<span class="'+(i===hist.length-1?'last':'')+'">'+m.san+'</span>'
  ).join('')||'<span class="startHint">Начальная позиция</span>';
  $('moves').scrollLeft=$('moves').scrollWidth;
  $('game').dataset.turn=game.active?(mine?'player':'bot'):'over';
  $('status').textContent=game.active?((mine?'Твой ход':'Бот думает')+(chess.inCheck()?' · Шах':'')):'';
  $('undo').disabled=!game.active||hist.length<=(game.player==='black'?1:0);
  renderClocks();
}

// ================= Часы =================
function startTimer() {
  clearInterval(game.timer);
  game.last = performance.now();
  if (game.clock) game.timer = setInterval(() => { tick(); renderClocks(); }, 100);
}
function tick() {
  const now = performance.now();
  if (game.active && game.clock && turnColor() === game.player) {
    game.time[turnColor()] -= now - game.last;
    if (game.time[turnColor()] <= 0) {
      game.time[turnColor()] = 0;
      const loser = turnColor();
      const winner = loser === 'white' ? 'b' : 'w';
      const pcs = chess.board().flat().filter(x => x && x.color === winner && x.type !== 'k');
      const insuff = pcs.length === 0 || (pcs.length === 1 && 'nb'.includes(pcs[0].type));
      if (insuff) finish('Время вышло, но матовать нечем — ничья.', 'd');
      else if (loser === game.player) finish('Время вышло. Ты проиграл.', 'l');
      else finish('У соперника кончилось время. Ты выиграл.', 'w');
    }
  }
  game.last = now;
}
function fmt(ms) {
  if (ms < 10000) return (ms / 1000).toFixed(1);
  const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function renderClocks() {
  const bot = $('clockBottom');
  if (!game.clock) { bot.textContent = ''; bot.className = 'clock none'; return; }
  const me = game.player;
  bot.textContent = fmt(game.time[me]);
  bot.className = 'clock' + (game.active && turnColor() === me ? ' run' : '') + (game.time[me] < 10000 ? ' low' : '');
}

// ================= Конец партии =================
function checkEnd() {
  let t = null, r = 'd';
  if (chess.isCheckmate()) { const lost = turnColor() === game.player; t = lost ? 'Мат. Ты проиграл.' : 'Мат. Ты выиграл!'; r = lost ? 'l' : 'w'; }
  else if (chess.isStalemate()) t = 'Пат. Ничья.';
  else if (chess.isThreefoldRepetition()) t = 'Троекратное повторение. Ничья.';
  else if (chess.isInsufficientMaterial()) t = 'Недостаточно материала. Ничья.';
  else if (chess.isDraw()) t = 'Ничья (правило 50 ходов).';
  if (t) finish(t, r);
  return !!t;
}
function finish(text, res) {
  if (!game.active) return;
  game.active = false; game.token++;
  recordGame(text, res);
  clearInterval(game.timer);
  sfStop();
  sync();
  $('status').textContent = text;
  $('resultMeta').textContent=game.opp.name+' · '+Math.ceil(chess.history().length/2)+' ход.';
  $('over').dataset.result=res;
  setTimeout(() => { $('overText').textContent = text; $('over').classList.remove('hidden'); }, 450);
}

// ================= Кнопки =================
$('undo').onclick = () => {
  if (!game.active) return;
  game.token++; sfStop();
  chess.undo();
  if (turnColor() !== game.player) chess.undo();
  game.last = performance.now();
  sync(); askEval();
};
$('resign').onclick = () => { if (game.active && confirm('Сдаться?')) finish('Ты сдался.', 'l'); };
$('rematch').onclick = () => startGame();
$('toMenu').onclick = () => { $('over').classList.add('hidden'); openProfile(); };
$('toReview').onclick = () => { $('over').classList.add('hidden'); if (lastGame) openReview(lastGame, 'profile'); else openProfile(); };

// ================= Хранилище (IndexedDB) =================
const DB = (() => {
  let dbp = null;
  const open = () => dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('lpoc-chess', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('games', { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction('games', mode); const st = t.objectStore('games');
      const out = fn(st); t.oncomplete = () => res(out && 'result' in out ? out.result : out); t.onerror = () => rej(t.error);
    });
  };
  return {
    style: g => tx('readwrite', st => {
      const read = st.get(g.id);
      read.onsuccess = () => {
        const current = read.result;
        if (current && styleCache({ ...current, sc: g.sc })) st.put({ ...current, sc: g.sc });
      };
    }),
    weakness: g => tx('readwrite', st => {
      const read = st.get(g.id);
      read.onsuccess = () => {
        const next = mergeWeaknessCache(read.result, g.wc);
        if (next) st.put(next);
      };
    }),
    put: g => tx('readwrite', st => st.put(g)),
    all: () => tx('readonly', st => st.getAll()),
    clear: () => tx('readwrite', st => st.clear()),
    del: id => tx('readwrite', st => st.delete(id)),
  };
})();

let lastGame = null;
async function recordGame(text, res) {
  const hist = chess.history({ verbose: true });
  if (hist.length < 2) { lastGame = null; return; }
  const g = {
    date: Date.now(), nick: cfg.nick, color: game.player, clock: game.clockLabel || '',
    opp: { id: game.opp.id, name: game.opp.name, elo: game.opp.elo, profile: game.opp.profile },
    result: res, text,
    moves: hist.map(m => m.from + m.to + (m.promotion || '')),
    san: hist.map(m => m.san),
  };
  lastGame = g;
  try { g.id = await DB.put(g); } catch (e) { console.error('save failed', e); }
}

// ================= Профиль =================
const RES = { w: ['Победа', 'res-w'], l: ['Поражение', 'res-l'], d: ['Ничья', 'res-d'] };
const fdate = t => new Date(t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
let profileGames = [], profileLoadId = 0, profileSnapshot = null;
let analysisSelection = null;
const canExportAnalysis = g => g?.analysis?.v >= 2 && g.moves?.length > 0;
function renderAnalysisSelection() {
  if (!$('analysisExportTools')) return;
  const state = analysisSelection;
  const eligible = profileGames.filter(canExportAnalysis).length;
  $('analysisExportTools').classList.toggle('hidden', !eligible);
  $('analysisSelect').textContent = state ? 'Отмена' : 'Выбрать анализы';
  $('analysisSelectAll').classList.toggle('hidden', !state);
  $('analysisDownload').classList.toggle('hidden', !state);
  $('analysisExportStatus').classList.toggle('hidden', !state);
  $('historyList').classList.toggle('selecting-analyses', !!state);
  if (!state) return;
  const count = state.selected.size;
  $('analysisSelectAll').textContent = count === eligible ? 'Снять выбор' : 'Выбрать все';
  $('analysisSelectAll').disabled = state.busy;
  $('analysisDownload').disabled = state.busy || !count;
  $('analysisDownload').textContent = state.ready ? 'Сохранить JSON' : 'Скачать JSON';
  $('analysisExportStatus').textContent = state.message || ('Выбрано: ' + count + ' из ' + eligible);
  for (const row of $('historyList').querySelectorAll('.hrow')) {
    const i = +row.dataset.i, selected = state.selected.has(i);
    row.classList.toggle('analysis-selected', selected);
    const input = row.querySelector('.analysis-check');
    if (input) { input.checked = selected; input.disabled = state.busy; }
  }
}
function toggleAnalysis(i) {
  const state = analysisSelection;
  if (!state || state.busy || !canExportAnalysis(profileGames[i])) return;
  if (state.selected.has(i)) state.selected.delete(i);
  else state.selected.add(i);
  state.ready = null; state.message = '';
  renderAnalysisSelection();
}
if ($('analysisSelect')) $('analysisSelect').onclick = () => {
  analysisSelection = analysisSelection ? null : { selected: new Set(), busy: false, ready: null, message: '' };
  renderAnalysisSelection();
};
if ($('analysisSelectAll')) $('analysisSelectAll').onclick = () => {
  const state = analysisSelection;
  if (!state || state.busy) return;
  const eligible = profileGames.flatMap((g,i) => canExportAnalysis(g) ? [i] : []);
  state.selected = new Set(state.selected.size === eligible.length ? [] : eligible);
  state.ready = null; state.message = '';
  renderAnalysisSelection();
};
if ($('analysisDownload')) $('analysisDownload').onclick = async () => {
  const state = analysisSelection;
  if (!state || state.busy || !state.selected.size) return;
  const list = profileGames;
  const active = () => analysisSelection === state && profileGames === list && $('profile').classList.contains('active');
  const games = list.filter((g,i) => state.selected.has(i) && canExportAnalysis(g));
  if (!games.length) return;
  state.busy = true; state.message = 'Подготовка JSON…'; renderAnalysisSelection();
  try {
    if (!state.ready) {
      const [, catalog] = await Promise.all([bookReady(), openingCatalog()]);
      if (!active()) return;
      const data = await exportGames(games, g => {
        const a = rebuild(g);
        return {g, a, neutralAt: neutralReview(g, a, fen => BOOK?.has(bookHash(fen)), catalog)};
      }, active, (d,t) => {
        if (active()) { state.message = 'Подготовка: ' + d + ' / ' + t; renderAnalysisSelection(); }
      });
      if (!data || !active()) return;
      state.ready = JSON.stringify(data);
    }
    state.message = 'Готово: ' + games.length + ' партий';
    if (navigator.canShare && navigator.userActivation?.isActive === false) return;
    await saveJson(state.ready, 'last-plan-games-' + new Date().toISOString().slice(0,10) + '.json', 'Last Plan');
  } catch (e) {
    console.warn('batch game export', e);
    if (active()) state.message = 'Не удалось подготовить JSON. ' + e.message;
  } finally {
    state.busy = false;
    if (active()) renderAnalysisSelection();
  }
};
function updateShareAvailability() {
  $('openRep').disabled=!profileSnapshot||batch.running||ccBusy;
  $('openPuzzles').disabled=batch.running||ccBusy;
  $('shareProfile').disabled=!(profileSnapshot&&profileSnapshot.games===profileGames&&!ccBusy&&!batch.running);
}
function saveStyle(g) {
  if (g.id !== undefined) DB.style(g).catch(e => console.warn('style cache', e));
}
async function openProfile(fromSync) {
  const restore=activeScreen==='profile'?window.scrollY:scrollMemory.get(pane);
  const loadId = ++profileLoadId;
  const current = () => loadId === profileLoadId && ['profile','menu','puzzleScreen'].includes(activeScreen);
  profileSnapshot = null; $('openRep').disabled=true; $('shareProfile').disabled = true; $('openPuzzles').disabled=batch.running||ccBusy;
  if(document.activeElement!==$('ccNick')) $('ccNick').value=cfg.ccNick;
  renderRatings();
  if (fromSync !== true) setTimeout(() => ccSync(false), 0);
  $('setEval').checked = cfg.evalBar; $('setDepth').value = cfg.depth || 'normal'; renderThemes();
  show('profile',activeScreen==='game'?'homePane':pane);
  $('playerStyle').textContent = 'Загружаю профиль…';
  $('openingStats').textContent = 'Загружаю…';
  $('weaknessStats').textContent = 'Загружаю…'; $('weaknessStatus').textContent = '';
  analysisSelection = null;
  $('analysisExportTools')?.classList.add('hidden');
  $('historyList').classList.remove('selecting-analyses');
  $('historyList').textContent = 'Загружаю…';
  let list;
  try { list = (await DB.all()).sort((a,b)=>b.date-a.date); }
  catch(e) {
    console.warn('profile',e);
    if(current()) {
      $('playerStyle').textContent='Не удалось прочитать историю. Открой профиль снова.';
      $('openingStats').textContent='История недоступна.';
      $('weaknessStats').textContent='История недоступна.';
      $('historyList').textContent='История недоступна.';
    }
    return;
  }
  if(!current()) return;
  profileGames = list;
  await bookReady();
  if(!current()) return;
  // Stored analyses are reused; no engine invocation is required by the profile.
  for (const g of list) {
    try { ensureAcc(g); } catch(e) { console.warn('old accuracy',e); g.analysis=null; g.analysisInvalid=true; delete g.sc; delete g.wc; }
  }
  const n=list.length, counts=summarizeResults(list);
  const openingTask=showOpenings($('openingStats'),list,current).catch(e=>{
    console.warn('openings',e);
    if(current()) $('openingStats').textContent='Не удалось определить дебюты.';
    return null;
  });
  const eligible = list.filter(g => g.analysis?.v >= 3 && Array.isArray(g.analysis.mpv));
  let done = eligible.filter(g => styleCache(g)).length;
  $('playerStyle').innerHTML = `<div class="rv-card style style-loading" role="status"><p>Считаю стиль…</p>
    <progress id="styleProgress" max="${Math.max(1, eligible.length)}" value="${done}"></progress>
    <small id="styleProgressText">${done} из ${eligible.length} партий · без повторного анализа движком</small></div>`;
  renderBatch();
  $('stats').innerHTML = [[n,'партий'],[counts.wins,'побед'],[counts.draws,'ничьих'],[counts.losses,'поражений']]
    .map(([v,l])=>`<div><b>${v}</b><small>${l}</small></div>`).join('');
  $('unfinishedNote').classList.toggle('hidden',!counts.unfinished);
  $('unfinishedNote').textContent=counts.unfinished?'Незавершённых партий: '+counts.unfinished:'';
  $('historyList').innerHTML=n?list.map((g,i)=>{
    const value=g.analysis?.acc?.[g.color==='white'?'w':'b'];
    const acc=Number.isFinite(value)?`<br><small>точность ${value.toFixed(1)}</small>`:g.analysisInvalid?'<br><small>Нужен повторный разбор</small>':'';
    const res=resultOf(g)==='unfinished'?['Не завершена','res-d']:(RES[g.result]||['—','res-d']);
    return `<div class="hrow${canExportAnalysis(g)?' exportable-analysis':''}" data-i="${i}">${canExportAnalysis(g)?'<input type="checkbox" class="analysis-check" aria-label="Выбрать партию"/>':''}<div class="l"><b>${escapeHtml(g.opp?.name||'Соперник')}${g.source==='pgn'?'<span class="tag">PGN</span>':g.source==='chesscom'?'<span class="tag cc">Chess.com</span>':''}</b><small>${fdate(g.date)}${g.clock?' · '+escapeHtml(g.clock):''} · ${g.color==='white'?'белые':'чёрные'} · ${Math.ceil(g.moves.length/2)} ход.</small></div>
      <div class="r"><div><span class="${res[1]}">${res[0]}</span>${acc}</div><button class="del" data-del="${i}" title="Удалить" aria-label="Удалить партию">${icon('trash')}</button></div></div>`;
  }).join(''):'<div class="empty">Пока ни одной партии. Сыграй — она появится здесь.</div>';
  populateHistory(list);renderAnalysisSelection();
  if(restore&&activeScreen==='profile'&&pane==='tab-history')window.scrollTo(0,restore);
  let persisted=false; try { persisted=await navigator.storage?.persisted?.(); } catch {}
  if(!current()) return;
  $('storageNote').textContent='Партии и профиль хранятся в этом браузере на этом устройстве'+
    (persisted?' (браузер разрешил постоянное хранение).':'. Браузер может стереть их при очистке данных — делай резервную копию.');
  await new Promise(r=>setTimeout(r,30));
  let st=null,near=null;
  const accuracy=summarizeAccuracy(list),length=summarizeLengths(list,endKind);
  try {
    const ok=await prepareStyle(list,current,g=>{
      saveStyle(g);
      if(!current()) return;
      done++;
      const progress=$('styleProgress'),label=$('styleProgressText');
      if(progress) progress.value=done;
      if(label) label.textContent=`${done} из ${eligible.length} партий · без повторного анализа движком`;
    });
    if(!ok||!current()) return;
    st=playerTraits(list); near=closestChar(st);
    renderStyle(list,accuracy,length,st,near);
  } catch(e) {
    console.warn('style',e);
    if(current()) $('playerStyle').textContent='Не удалось рассчитать стиль.';
  }
  if(!current()) return;
  let weaknesses=null;
  try {
    $('weaknessStats').textContent='Считаю слабости по готовым разборам…';
    const catalog=await openingCatalog();
    if(!current()) return;
    weaknesses=await prepareWeaknesses(list,{catalog,active:current,username:cfg.ccNick,
      rating:currentRating(cfg)?.ratings?.rapid?.rating,
      persist:g=>g.id===undefined?Promise.resolve():DB.weakness(g),
      onProgress:(d,t)=>{
        if(!current()) return;
        $('weaknessStatus').textContent=d+' / '+t;
        $('weaknessStats').textContent='Считаю слабости: '+d+' из '+t+' партий…';
      }
    });
    if(!current()) return;
    if(weaknesses) {
      renderWeaknesses($('weaknessStats'),weaknesses,list,(g,p)=>{
        if(current()&&list.includes(g)) openReview(g,'profile',p);
      });
      const priority=$('weaknessStats').querySelector('.weak-priority')?.closest('.weak-panel');
      priority?.classList.add('priorityPanel');
      for(const el of $('weaknessStats').querySelectorAll('.weak-family-head span')){
        const k=/корол/i.test(el.textContent)?'king':/развит/i.test(el.textContent)?'horse':/материал/i.test(el.textContent)?'board':/реализ/i.test(el.textContent)?'target':'search';
        el.insertAdjacentHTML('afterbegin',icon(k));
      }
      $('weaknessStatus').textContent=weaknesses.summary.analyzedGames
        ?weaknesses.summary.errors+' ош.':'';
    }
  } catch(e) {
    console.warn('weaknesses',e);
    if(current()) {
      $('weaknessStats').textContent='Не удалось рассчитать слабости. Открой профиль ещё раз.';
      $('weaknessStatus').textContent='';
    }
    weaknesses=null;
  }
  const openings=await openingTask;
  if(!current()) return;
  profileSnapshot={games:list,accuracy,length,style:st,near,openings:openings||null,weaknesses};
  populateHistory(list,openings);statistics(cfg,list,counts,accuracy,length);refreshEndgames();
  if(!$('repProgress').hidden)repertoireSummary();else $('openRep').dataset.due='';
  updateShareAvailability();
}
function escapeHtml(value) {
  return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
}
$('openProfile').onclick=()=>visit('homePane');
$('openGames').onclick=()=>visit('tab-history');
$('openBots').onclick=()=>visit('menu');
$('preferences').onclick=$('avatar').onclick=()=>visit('tab-settings');
$('doneSettings').onclick=()=>visit('homePane');
$('editAccount').onclick=()=>{const n=$('account');n.hidden=!n.hidden;if(!n.hidden)$('ccNick').focus()};
$('syncNow').onclick=$('syncHistory').onclick=()=>{
  if(cfg.ccNick)ccSync(true);else{visit('homePane');$('account').hidden=false;$('ccNick').focus()}
};
function returnFromTool(){
  show(anchor==='menu'?'menu':'profile',anchor==='menu'?pane:anchor);
  if(!$('repProgress').hidden)repertoireSummary();else $('openRep').dataset.due='';
  updateShareAvailability();
}
$('dock').addEventListener('click',e=>{
  const id=e.target.closest('button')?.id;
  if(!id)return;
  if(activeScreen==='endgames'){
    if(id==='openRep'){e.stopPropagation();endings?.catalog();window.scrollTo(0,0);return}
    if(id==='openPuzzles')show('profile','homePane');
  }
  if(activeScreen==='puzzleScreen'){
    if(id==='openPuzzles'){e.stopPropagation();window.scrollTo(0,0);return}
    if(id==='openRep')show('profile','homePane');
  }
  if(activeScreen==='rep'){
    if(id==='openRep'){e.stopPropagation();window.scrollTo(0,0);return}
    if(!$('rep').classList.contains('rootPage')){e.stopPropagation();return}
    $('repBack').click();
    if(activeScreen==='rep'){e.stopPropagation();return}
  }
  if(activeScreen==='menu'&&['openRep','openPuzzles'].includes(id)){
    anchor='menu';show('profile');
  }else if(['openRep','openPuzzles'].includes(id))anchor=pane;
},true);
async function openRepertoire(entry={}) {
  if(batch.running||ccBusy)return alert('Дождись завершения обработки партий.');
  const from=$('review').classList.contains('active')?'review':'profile';
  if(from==='review')reviewUI.stop();
  if(entry.family)anchor=pane;
  const cancel=()=>{rvJob++;if(primarySF.kind==='review')sfStop();};
  try{
    const {open}=await import('./repertoire-screen.js?v=6.2');
    if(!$(from).classList.contains('active'))return;
    if(batch.running||ccBusy)return;
    cancel();
    show('rep');
    await open({$,Chessground,games:profileGames,stats:profileSnapshot?.openings,entry,
      bots:OPPONENTS,preferred:cfg.opp,saveJson,cancel,
      back:()=>from==='review'?show('review'):returnFromTool(),
      bot:(c,o)=>maiaReady?botMove(c,o):Promise.reject(Error('Maia ещё не загружена')),
      evaluate:fen=>evalPos(fen,rvJob,DEPTHS.fast),
      accuracy:(path,scores,mpv,color,first,last)=>{
        const losses=moveLosses(path,scores,mpv);
        const ids=path.map((_,i)=>i).filter(i=>i>=first&&i<last&&i%2===(color==='white'?0:1));
        return ids.length?sideAccuracy(ids.map(i=>losses[i].before),ids.map(i=>accOfDrop(losses[i].loss))):null;
      }
    });
  }catch(e){if($('rep').classList.contains('active'))show(from);alert('Не удалось открыть дебюты. '+e.message);}
}
$('openRep').onclick=()=>openRepertoire();
$('egBack').onclick=returnFromTool;
$('toOpenings').onclick=()=>{show('profile');openRepertoire()};
const endgameModule=()=>import('./endgames/screen.js?v=3');
const endgameGames=()=>profileGames.filter(g=>!g.source||!cfg.ccNick||g.nick?.toLowerCase()===cfg.ccNick.toLowerCase());
let egRevision=0,egVisit=0;
async function refreshEndgames(){
  const rev=++egRevision,block=$('playerEndgames'),node=$('endgameStats');
  const current=()=>rev===egRevision&&block.open&&!block.hidden&&activeScreen==='profile'&&pane==='homePane'&&profileSnapshot?.games===profileGames;
  if(!current())return;
  node.textContent='Проверяю партии…';
  try{
    const {profileSummary}=await endgameModule();
    if(current())await profileSummary(node,endgameGames(),cfg.ccNick||cfg.nick,current,entry=>{
      anchor='homePane';openEndgames(entry);
    });
  }catch{if(current())node.textContent='Не удалось загрузить статистику.'}
}
$('playerEndgames').ontoggle=refreshEndgames;
$('toEndgames').onclick=()=>{
  if(!$('rep').classList.contains('rootPage'))return;
  $('repBack').click();
  if(activeScreen!=='rep')openEndgames();
};
async function openEndgames(entry=null){
  if(batch.running||ccBusy)return alert('Дождись завершения обработки партий.');
  const rev=++egVisit,from=activeScreen==='review'?rv:null;
  if(from)anchor=pane;
  const backToReview=from?()=>{show('review');goto(from.cur)}:null;
  show('endgames');window.scrollTo(0,0);
  $('egTop').textContent='Загружаю эндшпили…';
  try{
    const {createEndgames}=await endgameModule();
    if(activeScreen!=='endgames'||endings||rev!==egVisit)return;
    endings=createEndgames({$,Chessground,user:cfg.ccNick||cfg.nick,entry,backToReview,
      engine:{evaluate:(fen,hard)=>evalPos(fen,rvJob,hard?DEPTHS.deep:DEPTHS.fast),
        cancel:()=>{rvJob++;if(primarySF.kind==='review')sfStop()}},
      games:endgameGames(),
      review:(game,ply)=>{
        if(from&&game===from.g){show('review');goto(ply)}
        else openReview(game,'profile',ply);
      }});
    await endings.open();
  }catch{if(rev===egVisit)$('egTop').textContent='Не удалось загрузить эндшпили. Открой раздел заново.'}
}
async function lessonAtMove(review,p){
  const node=$('reviewLesson');
  node.hidden=true;node.onclick=null;
  if(!p||!review.a||review.a.fens[p-1].split(' ')[0].replace(/[^a-z]/gi,'').length>10)return;
  try{
    const {reviewLesson}=await endgameModule();
    const e=await reviewLesson(review.g,review.a,p-1);
    if(!e||rv!==review||review.cur!==p)return;
    node.textContent=(e.direct?'Изучить':'По теме')+' · '+e.topic.title+' ›';
    node.hidden=false;node.onclick=()=>openEndgames(e);
  }catch{ /* The game review remains available if lesson files are offline. */ }
}
$('openingStats').onclick=e=>{
  const b=e.target.closest('.repLink');
  if(b)openRepertoire({...b.dataset});
};
$('rvRep').onclick=()=>openRepertoire({path:rv.g.moves.slice(0,rv.cur),side:rv.g.color});
let trainer;
$('openPuzzles').onclick=async()=>{
  if(batch.running||ccBusy)return;
  $('openPuzzles').disabled=true;
  try{
    const {createTrainer}=await import('./puzzle-screen.js?v=9');
    if(!$('profile').classList.contains('active')||batch.running||ccBusy)return;
    trainer??=createTrainer({$,show,Chessground,evaluate:fen=>evalPos(fen,rvJob),
      cancel:()=>{rvJob++;if(primarySF.kind==='review')sfStop();},back:()=>{returnFromTool();if(activeScreen==='profile'&&!profileSnapshot)openProfile();},
      getHide:()=>cfg.puzzleHide!==false,setHide:value=>{cfg.puzzleHide=value;$('setPuzzleHide').checked=value;save();}});
    await trainer.open(profileSnapshot?.weaknesses?profileSnapshot:null,cfg.ccNick||'');
  }catch(err){
    console.warn('puzzles',err);
    if($('puzzleScreen').classList.contains('active'))$('puzzleFeedback').textContent='Не удалось подготовить задачи.';
    else $('weaknessStatus').textContent='Не удалось загрузить задачи.';
  }finally{updateShareAvailability();}
};
$('shareProfile').onclick=()=>{
  const snap=profileSnapshot;
  if(!snap||snap.games!==profileGames||ccBusy||batch.running) return;
  try {
    const data=makeProfileExport({cfg,...snap});
    const fileName='last-plan-profile-'+new Date().toISOString().slice(0,10)+'.json';
    // The prepared profile permits sharing directly in the tap gesture on iOS.
    saveJson(JSON.stringify(data,null,2),fileName,'Профиль Last Plan').catch(e=>alert('Не удалось сохранить профиль: '+e.message));
  } catch(e) { alert('Не удалось собрать профиль: '+e.message); }
};
$('setPuzzleHide').checked=cfg.puzzleHide!==false;
$('setPuzzleHide').onchange=()=>{cfg.puzzleHide=$('setPuzzleHide').checked;save();};
$('setEval').onchange = () => { cfg.evalBar = $('setEval').checked; save(); };
$('setDepth').onchange = () => { cfg.depth = $('setDepth').value; save(); };
function applyTheme() {
  const valid=applyBoardTheme(document.body,cfg.theme);
  if (cfg.theme!==valid) { cfg.theme=valid; save(); }
}
function renderThemes() {
  $('themes').innerHTML=boardThemeButtons(cfg.theme);
}
$('themes').onclick = e => { const b = e.target.closest('.theme'); if (!b) return; cfg.theme = b.dataset.t; save(); applyTheme(); renderThemes(); };
applyTheme();
$('historyList').onclick = async e => {
  if (analysisSelection) {
    const row = e.target.closest('.hrow');
    if (row) toggleAnalysis(+row.dataset.i);
    return;
  }
  const d = e.target.closest('.del');
  if (d) {
    e.stopPropagation();
    const g = profileGames[+d.dataset.del];
    if (!g || !confirm(`Удалить партию против «${g.opp.name}» от ${fdate(g.date)}?`)) return;
    try { await DB.del(g.id); } catch (err) { alert('Не удалось удалить: ' + err.message); return; }
    if (lastGame && lastGame.id === g.id) lastGame = null;
    openProfile(); return;
  }
  const r = e.target.closest('.hrow'); if (r) openReview(profileGames[+r.dataset.i], 'profile');
};

async function exportData() {
  const games = (await DB.all()).map(g => { const c = { ...g }; delete c.sc; delete c.wc; return c; });
  return { app: 'last-plane-chess', version: 1, exported: Date.now(), profile: { nick: cfg.nick, importNick: cfg.importNick || null, ccNick: cfg.ccNick || null, ccLast: cfg.ccLast || 0 }, games };
}
$('exportBtn').onclick = async () => {
  const text = JSON.stringify(await exportData());
  const name = `last-plane-chess-${new Date().toISOString().slice(0, 10)}.json`;
  await saveJson(text, name, 'Резервная копия партий');
};
async function saveJson(text, name, title) {
  // 1) Телефон: системное меню «Поделиться / Сохранить в Файлы»
  try {
    const file = new File([text], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return;
    }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  // 2) Компьютер: обычное скачивание (octet-stream, чтобы браузер не открывал как текст)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
$('copyBtn').onclick = async () => {
  const text = JSON.stringify(await exportData());
  try { await navigator.clipboard.writeText(text); alert('Скопировано. В другом браузере: Профиль → Настройки → «Вставить из текста».'); }
  catch { $('backupText').value = text; $('backupBox').open = true; $('backupText').select(); alert('Автокопирование недоступно — текст выделен в поле ниже, скопируй его вручную.'); }
};
async function importBackup(raw) {
  const data = JSON.parse(raw);
  if (data.app !== 'last-plane-chess' || !Array.isArray(data.games)) throw new Error('это не резервная копия игры');
  const have = new Set((await DB.all()).map(g => g.date + ':' + g.moves.join('')));
  let added = 0;
  for (const g of data.games) {
    if (!g || !Array.isArray(g.moves) || have.has(g.date + ':' + g.moves.join(''))) continue;
    have.add(g.date + ':' + g.moves.join(''));
    const c = { ...g }; delete c.id; delete c.sc; delete c.wc; await DB.put(c); added++;
  }
  if (data.profile?.importNick && !cfg.importNick) cfg.importNick = data.profile.importNick;
  if (data.profile?.ccNick && !cfg.ccNick) { cfg.ccNick = data.profile.ccNick; cfg.ccLast = data.profile.ccLast || 0; }
  if (!cfg.ccNick && data.profile?.nick && data.profile.nick !== cfg.nick && confirm(`Взять ник из копии: «${data.profile.nick}»?`)) cfg.nick = String(data.profile.nick).slice(0, 40);
  migrateIdentity(cfg); save();
  alert(`Импорт готов: добавлено партий — ${added}.`);
  openProfile();
}
$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { await importBackup(await f.text()); } catch (err) { alert('Не удалось импортировать: ' + err.message); }
};
$('backupImport').onclick = async () => {
  const t = $('backupText').value.trim(); if (!t) { alert('Вставь текст резервной копии.'); return; }
  try { await importBackup(t); $('backupText').value = ''; $('backupBox').open = false; }
  catch (err) { alert('Не удалось импортировать: ' + (err instanceof SyntaxError ? 'текст повреждён или скопирован не целиком' : err.message)); }
};
$('wipeBtn').onclick = async () => {
  if (!confirm('Удалить всю историю партий? Это нельзя отменить (если нет файла экспорта).')) return;
  await DB.clear(); openProfile();
};

// ================= Разбор партии =================
// Шансы на победу, %, из оценки движка. Оценка обрезается ±1000: разница между +12 и +25 на точность не влияет.
const wpc = cp => { const c = Math.max(-1000, Math.min(1000, cp)); return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1); };
// Точность хода: сколько шансов потеряно этим ходом
const accOfDrop = d => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, d)) + 1 - 3.1669));
const ACC_V = 3;
// Потеря шансов (в % на победу) каждым ходом, с точки зрения походившего.
// Если сыгранный ход есть среди 5 линий движка в позиции до хода — берём его оценку из ТОГО ЖЕ расчёта:
// два расчёта разных позиций слегка расходятся, и хороший ход иначе выглядит хуже, чем он есть.
function moveLosses(moves, whiteCp, mpv) {
  const out = [];
  for (let i = 0; i < moves.length; i++) {
    const sign = i % 2 === 0 ? 1 : -1;
    const before = wpc(sign * whiteCp[i]);
    let after = wpc(sign * whiteCp[i + 1]);
    const line = mpv && mpv[i] && mpv[i].find(x => x[0] === moves[i]);
    if (line) after = wpc(line[1]);
    out.push({ before, after, loss: Math.max(0, before - after) });
  }
  return out;
}
// Итоговая точность стороны: среднее двух средних — взвешенного по «напряжённости» позиции
// и гармонического (оно наказывает за грубые ошибки). Так считают Lichess и Chess.com; простое
// среднее завышает точность, потому что сотня спокойных ходов перекрывает один зевок.
function sideAccuracy(winPct, accs) {
  if (!accs.length) return 0;
  const n = Math.max(2, Math.min(8, Math.round(winPct.length / 10)));
  const sd = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
  const wins = [];
  for (let i = 0; i + n <= winPct.length; i++) wins.push(winPct.slice(i, i + n));
  while (wins.length && wins.length < accs.length) wins.unshift(wins[0]);
  let ws = 0, wsum = 0, hs = 0;
  accs.forEach((a, i) => {
    const w = wins.length ? Math.max(.5, Math.min(12, sd(wins[Math.min(i, wins.length - 1)]))) : 1;
    ws += a * w; wsum += w; hs += 1 / Math.max(.5, a);
  });
  const weighted = wsum ? ws / wsum : 0, harmonic = accs.length / hs;
  return Math.max(0, Math.min(100, (weighted + harmonic) / 2));
}
// Пересчёт точности по уже сохранённым оценкам — без повторного разбора движком
const CLS_V = 3;
// Жертва по схеме MoveLens: после хода смотрим каждую свою фигуру (кроме короля), которую соперник может взять.
// Незащищённая — рискуем всей стоимостью; защищённая — стоимостью минус самый дешёвый берущий.
// Вычитаем то, что ход взял сам (размен ферзей — не жертва). Жертва = риск ≥ 2 пешек.
function sacrificeValue(fenBefore, uci) {
  const c = new Chess(fenBefore);
  let m; try { m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return 0; }
  if (!m || m.promotion) return 0;
  const enemy = c.turn(), me = enemy === 'w' ? 'b' : 'w';
  let risk = 0;
  for (const row of c.board()) for (const p of row) {
    if (!p || p.color !== me || p.type === 'k') continue;
    const att = c.attackers(p.square, enemy); if (!att.length) continue;
    const v = VAL[p.type];
    const minAtt = Math.min(...att.map(s => { const q = c.get(s); return q.type === 'k' ? 100 : VAL[q.type]; }));
    const defended = c.attackers(p.square, me).length > 0;
    const r = defended ? (minAtt === 100 ? 0 : Math.max(0, v - minAtt)) : (minAtt === 100 ? v : v);
    risk = Math.max(risk, r);
  }
  return risk - (m.captured ? VAL[m.captured] : 0);
}
// Категории ходов (по образцу открытого MoveLens / Chess.com). Порядок проверок важен:
// дебютный → вынужденный → потеря < 1%: блестящий / лучший(мат) / сильный (единственный) / лучший
// → иначе по потере: отличный < 2, хороший < 5, неточность < 10, ошибка < 20, зевок ≥ 20
// → упущенная возможность: соперник только что ошибся, ты потерял ≥ 10%, но позиция не проиграна (> 30%).
function classifyMoves(moves, fens, whiteCp, best, gap, mpv, L) {
  L = L || moveLosses(moves, whiteCp, mpv);
  const cls = []; let inBook = !!BOOK;
  for (let i = 0; i < moves.length; i++) {
    const { before, after, loss } = L[i];
    const c = new Chess(fens[i]);
    const legal = c.moves({ verbose: true });
    const played = legal.find(m => m.from + m.to + (m.promotion || '') === moves[i]);
    let k;
    if (inBook && BOOK.has(bookHash(fens[i + 1]))) k = 'book';
    else {
      inBook = false;
      if (legal.length === 1) k = 'forced';
      else if (loss < 1) {
        const second = mpv && mpv[i] && mpv[i][1];
        const prev = i > 0 ? moves[i - 1] : null;
        const recapture = played && played.captured && prev && prev.slice(2, 4) === played.to;
        if (before < 97 && after >= 48 && sacrificeValue(fens[i], moves[i]) >= 2) k = 'brilliant';
        else if (played && played.san.includes('#')) k = 'best';
        else if (second && gap[i] >= 10 && wpc(second[1]) < 90 && !recapture && !c.inCheck()) k = 'great';
        else k = 'best';
      }
      else if (loss < 2) k = 'excellent';
      else if (loss < 5) k = 'good';
      else if (loss < 10) k = 'inaccuracy';
      else if (loss < 20) k = 'mistake';
      else k = 'blunder';
      const pk = cls[i - 1];
      if ((k === 'mistake' || k === 'blunder') && (pk === 'mistake' || pk === 'blunder') && after > 30) k = 'miss';
    }
    cls.push(k);
  }
  return cls;
}
// Ключевые моменты: 3 хода с самым большим перепадом шансов (≥ 10%)
function keyMoments(L) {
  return L.map((x, i) => ({ i, loss: x.loss })).filter(x => x.loss >= 10).sort((a, b) => b.loss - a.loss).slice(0, 3).map(x => x.i).sort((a, b) => a - b);
}
// Ряд для графика: шансы белых, % — по позиции до каждого хода и после последнего
const winSeries = whiteCp => whiteCp.map(wpc);
function computeAcc(whiteCp, phase, plies, L) {
  const accM = [], winW = whiteCp.map(wpc);
  for (let i = 0; i < plies; i++) {
    if (L) { accM.push(accOfDrop(L[i].loss)); continue; }
    const sign = i % 2 === 0 ? 1 : -1;
    accM.push(accOfDrop(wpc(sign * whiteCp[i]) - wpc(sign * whiteCp[i + 1])));
  }
  const pick = (s, f) => accM.filter((_, i) => (i % 2 === 0) === (s === 'w') && (!f || phase[i] === f));
  const wins = s => winW.filter((_, i) => (i % 2 === 0) === (s === 'w')).map(v => s === 'w' ? v : 100 - v);
  const acc = { w: sideAccuracy(wins('w'), pick('w')), b: sideAccuracy(wins('b'), pick('b')) };
  const ph = {};
  for (const s of ['w', 'b']) for (const f of ['open', 'mid', 'end']) {
    const a = pick(s, f); ph[s + f] = a.length ? sideAccuracy(wins(s), a) : null;
  }
  return { accM, acc, ph, accV: ACC_V };
}
// Cached missing evaluations from earlier releases used cp=0, no best/PV.
// A real equal position has a legal engine move; terminal positions are the
// only exception. Check all positions, not just the game's accuracy.
const UCI_MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const isScore = x => Number.isFinite(x) && Math.abs(x) <= 100000;
const isUci = x => typeof x === 'string' && UCI_MOVE.test(x);
function storedAnalysisValid(g) {
  const a = g.analysis, n = g.moves?.length;
  if (!a || !(a.v >= 2) || !Number.isInteger(n) || n < 1 ||
      !Array.isArray(a.whiteCp) || a.whiteCp.length !== n + 1 ||
      !Array.isArray(a.best) || a.best.length !== n + 1 ||
      !Array.isArray(a.gap) || a.gap.length !== n + 1 ||
      !Array.isArray(a.phase) || a.phase.length !== n ||
      a.v >= 3 && (!Array.isArray(a.mpv) || a.mpv.length !== n + 1)) return false;
  let replay = null, at = 0;
  for (let i = 0; i <= n; i++) {
    if (!isScore(a.whiteCp[i]) || !Number.isFinite(a.gap[i])) return false;
    const lines = a.mpv?.[i];
    if (a.v >= 3 && (!Array.isArray(lines) || lines.some(x => !Array.isArray(x) || !isUci(x[0]) || !isScore(x[1])))) return false;
    if (isUci(a.best[i]) && (a.v < 3 || lines.length)) {
      if (a.v >= 3 && (lines[0][0] !== a.best[i] || lines[0][1] !== (i % 2 ? -a.whiteCp[i] : a.whiteCp[i]))) return false;
      continue;
    }
    // Only replay for ambiguous positions, so a normal profile load needs no
    // full move-by-move search or board reconstruction of sound cached games.
    if (a.best[i] != null || (lines && lines.length)) return false;
    try {
      replay ||= new Chess();
      while (at < i) {
        const u = g.moves[at++];
        replay.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
      }
      const pos = new Chess(replay.fen());
      if (pos.isCheckmate()) {
        if (a.whiteCp[i] !== (pos.turn() === 'w' ? -100000 : 100000)) return false;
      } else if (!pos.isDraw() || a.whiteCp[i] !== 0) return false;
    } catch { return false; }
  }
  return true;
}
function ensureAcc(g) {
  const a = g.analysis;
  if (!a) return false;
  if (!storedAnalysisValid(g)) {
    // Quarantine only in memory. The original DB record remains available
    // for backup until a complete replacement has been successfully saved.
    g.analysis = null; g.analysisInvalid = true; delete g.sc; delete g.wc;
    return true;
  }
  const numberOk = x => Number.isFinite(x) && x >= 0 && x <= 100;
  const accOk = a.accV === ACC_V && numberOk(a.acc?.w) && numberOk(a.acc?.b) &&
    Array.isArray(a.accM) && a.accM.length === g.moves.length && a.accM.every(numberOk) && a.ph &&
    ['w','b'].every(c=>['open','mid','end'].every(p=>a.ph[c+p]==null||numberOk(a.ph[c+p])));
  const clsOk = a.clsV === CLS_V && Array.isArray(a.cls) && a.cls.length === g.moves.length &&
    a.cls.every(k => Object.hasOwn(CLS,k));
  if (accOk && clsOk) return false;
  const L = moveLosses(g.moves, a.whiteCp, a.mpv);
  if (!accOk) Object.assign(a, computeAcc(a.whiteCp, a.phase, g.moves.length, L));
  if (!clsOk) {
    const c = new Chess(); const fens = [c.fen()];
    for (const u of g.moves) { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); fens.push(c.fen()); }
    a.cls = classifyMoves(g.moves, fens, a.whiteCp, a.best, a.gap, a.mpv, L);
    a.clsV = CLS_V;
  }
  if (g.id !== undefined) DB.put(g).catch(() => {});
  return true;
}
const STAR = { g: '★', name: 'Повлиял на стиль' };
const TRAIT_NAME = k => (TRAITS.find(t => t.k === k) || {}).name || k;
const CLS = {
  brilliant: { g: gradeIcon('brilliant'), name: 'Блестящий' }, great: { g: gradeIcon('great'), name: 'Замечательный' }, best: { g: gradeIcon('best'), name: 'Лучший' },
  excellent: { g: gradeIcon('excellent'), name: 'Отличный' }, good: { g: gradeIcon('good'), name: 'Хороший' },
  book: { g: gradeIcon('book'), name: 'Теоретический' }, forced: { g: gradeIcon('forced'), name: 'Вынужденный' },
  inaccuracy: { g: gradeIcon('inaccuracy'), name: 'Неточность' }, mistake: { g: gradeIcon('mistake'), name: 'Ошибка' }, miss: { g: gradeIcon('miss'), name: 'Упущенная возможность' },
  blunder: { g: gradeIcon('blunder'), name: 'Зевок' },
};
// В списке ходов и на доске не показываем: отличный, хороший, дебютный, вынужденный (видны только в сводке)
const reviewUI=timeline($,goto,CLS);
const CLS_HIDE = new Set(['excellent', 'good', 'book', 'forced']);
const clsShown = k => k && CLS[k] && !CLS_HIDE.has(k);
let rvJob = 0;
async function evalPos(fen, job, depth = DEPTHS[cfg.depth] || DEPTHS.normal, run = sfRun) {
  const legal = new Set(new Chess(fen).moves({verbose:true}).map(m => m.lan));
  for (let attempt = 0; attempt < 2; attempt++) {
    if (job !== rvJob) return null;
    const count=Math.min(5,legal.size);
    let batch=[],full=null,bm;
    const ok=await run('review', ['setoption name MultiPV value 5','position fen '+fen,
      `go depth ${depth.d} movetime ${depth.t}`],l=>{
      if(l.startsWith('bestmove')){bm=l.split(/\s+/)[1];return;}
      if(!l.startsWith('info ')||!l.includes(' score '))return;
      const rank=Number(l.match(/ multipv (\d+)/)?.[1]||1);
      if(rank===1)batch=[];
      const d=Number(l.match(/ depth (\d+)/)?.[1]),m=l.match(/ score (cp|mate) (-?\d+)/),pv=l.match(/ pv (\S+)/);
      if(!m||!pv||!d||l.includes('bound')||!legal.has(pv[1])||rank!==batch.length+1||
          batch.some(x=>x.depth!==d||x.move===pv[1])){batch=[];return;}
      const cp=m[1]==='mate'?Math.sign(+m[2])*100000-100*Number(m[2]):Number(m[2]);
      if(!isScore(cp)||batch.at(-1)?.cp<cp){batch=[];return;}
      batch.push({depth:d,move:pv[1],cp,line:l.slice(pv.index+4)});
      // The final UCI iteration may contain ranks from the preceding depth.
      if(batch.length===count&&(!full||d>=full[0].depth))full=batch.slice();
    },Math.max(4000,depth.t+3000),()=>job===rvJob&&!!full&&legal.has(bm),()=>job===rvJob);
    if(job!==rvJob)return null;
    if(ok){
      const first=full[0],mpv=full.map(x=>[x.move,x.cp]);
      const lines=full.map(x=>x.line.trim().split(/\s+/).slice(0,20));
      return {pv:lines[0].slice(0,7),depth:first.depth,cp:first.cp,lines,
        best:first.move,engineBest:bm,mpvDepths:full.map(x=>x.depth),cp2:full[1]?.cp??null,mpv};
    }
    // Failed acceptance discards the worker before the queue advances.
  }
  throw new Error('Stockfish не вернул достоверную оценку. Повтори разбор.');
}

const ANALYSIS_V = 4;
const DEPTHS = { fast: { d: 12, t: 500, name: 'Быстрая' }, normal: { d: 14, t: 1000, name: 'Обычная' }, deep: { d: 18, t: 2500, name: 'Глубокая' } };
// Рейтинг стороны для Maia: Chess.com-рейтинг из партии, у ботов — их уровень.
function sideMaiaElo(g, side) {
  const e = g.elo && g.elo[side];
  if (e) return maiaElo(e);
  const o = OPPONENTS.find(x => x.id === g.opp?.id) || CUSTOMS.find(x=>x.id===g.opp?.id);
  return o ? o.maia : maiaElo(900);
}
// Вероятности ходов Stockfish-топа «глазами» Maia: как часто человек этого рейтинга выбрал бы каждый
async function maiaProbs(g, fens, mpv, job) {
  if (!maiaReady) return null;
  const out = fens.map(() => null), req = [];
  for (let i = 16; i < g.moves.length; i++) {
    if (!mpv[i] || mpv[i].length < 2) continue;
    const side = i % 2 === 0 ? 'w' : 'b', elo = sideMaiaElo(g, side);
    req.push({ i, q: { fen: fens[i], selfElo: elo, oppoElo: sideMaiaElo(g, side === 'w' ? 'b' : 'w'), priorMoves: g.moves.slice(0, i) } });
  }
  try {
    for (let k = 0; k < req.length; k += 8) {
      if (job !== rvJob) return null;
      const chunk = req.slice(k, k + 8);
      const res = await maia.predictBatch(chunk.map(r => r.q), { topK: 0 });
      chunk.forEach((r, j) => { const mv = res[j].moves; out[r.i] = mpv[r.i].map(([u]) => +((mv.get(u) || 0).toFixed(4))); });
    }
  } catch (e) { console.warn('maia probs', e); return null; }
  return out;
}

// Keep both ends of a suspect move at the same requested search budget.
function reviewTargets(moves, whiteCp, best, mpv, depth=[]) {
  const targets = new Set(), losses = moveLosses(moves, whiteCp, mpv);
  for (let i=0; i<moves.length; i++) {
    const sign=i%2?-1:1, before=sign*whiteCp[i], after=sign*whiteCp[i+1];
    const missed=before>90000 && after<90000 && moves[i]!==best[i];
    const allowed=after< -90000 && before>= -90000;
    const shallow=(best[i] && depth[i]<7) || (best[i+1] && depth[i+1]<7);
    if (shallow || losses[i].loss>=4 || wpc(before)-wpc(after)>=4 || missed || allowed) {
      if (best[i]) targets.add(i);
      if (best[i+1]) targets.add(i+1);
    }
  }
  return [...targets];
}
async function analyzeGame(g, onProg) {
  const job = ++rvJob;
  primarySF.stop();
  if (helperSF.kind) helperSF.release();
  const c = new Chess(); const fens = [c.fen()];
  for (const u of g.moves) { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); fens.push(c.fen()); }
  const whiteCp = [], best = [], gap = [], mpv = [], pv = [], depth = [], engineBest = [], mpvDepths = [];
  const deep = DEPTHS[cfg.depth] || DEPTHS.normal;
  const screen = deep===DEPTHS.deep ? {d:12,t:500} : {d:10,t:120};
  let parallel=true, failure=null, refined=[], audit=null;
  async function pass(indices, limits, final, probe=null, offset=fens.length) {
    let next=0, done=0;
    async function lane(helper) {
      while (job===rvJob && !failure && next<indices.length && (!helper || parallel)) {
        const i=indices[next++], p=new Chess(fens[i]);
        let r;
        if (p.isCheckmate() || p.isDraw()) r={cp:p.isCheckmate()?-100000:0,best:null,mpv:[]};
        else {
          try { r=await evalPos(fens[i],job,limits,helper?helperSF.run:sfRun); }
          catch (err) {
            if (!helper || job!==rvJob || failure) throw err;
            // A device may deny the second WASM allocation. Retry this exact position.
            parallel=false; helperSF.release();
            r=await evalPos(fens[i],job,limits,sfRun);
          }
        }
        if (job!==rvJob || failure) return;
        if (!r) throw Error('Нет оценки Stockfish');
        if (!final || r.depth>=depth[i]) {
          whiteCp[i]=p.turn()==='w'?r.cp:-r.cp;
          best[i]=r.best; mpv[i]=r.mpv; pv[i]=r.pv||null; depth[i]=r.depth??null;
          engineBest[i]=r.engineBest??null;mpvDepths[i]=r.mpvDepths??null;
          gap[i]=r.cp2==null?0:Math.max(0,wpc(r.cp)-wpc(r.cp2));
        }
        if(probe)recordPass(probe,i,r,limits.d,depth[i]);
        done++;
        // The size of the second pass becomes known after screening.
        const n=fens.length;
        onProg(final?offset+done:done, final?offset+indices.length:2*n);
      }
    }
    await Promise.all([false,true].map(helper=>lane(helper).catch(err=>{
      if (job===rvJob && !failure) { failure=err; sfStop(); }
    })));
    if (failure) throw failure;
  }
  try {
    await pass(fens.map((_,i)=>i),screen,false);
    if (job!==rvJob) return null;
    refined=reviewTargets(g.moves,whiteCp,best,mpv,depth);
    if (refined.length) await pass(refined,deep,true);
    else onProg(fens.length,fens.length);
    if (job!==rvJob) return null;
    // v8 verifies only suspect pairs after the ordinary smart pass.
    // Always retain a complete ordinary review if the optional probe fails.
    try {
      const catalog=await openingCatalog();
      const active=()=>job===rvJob;
      const snapshot=()=>({...g,analysis:{v:ANALYSIS_V,whiteCp,best,mpv,pv,depth,engineBest,mpvDepths}});
      let game=active()?await inspectSide(snapshot(),null,fens,catalog,active):null;
      const probe=game&&planProbe(game);
      if(probe&&active()){
        let targets=probe.positions.map(x=>x.i),offset=fens.length+refined.length;
        for(const target of [16,18]){
          if(!active()||!targets.length)break;
          const budget={d:target,t:target===16?3500:8000};
          await pass(targets,budget,true,probe,offset);offset+=targets.length;
          if(!active())return null;
          game=await inspectSide(snapshot(),null,fens,catalog,active);
          if(!game){audit=null;break;}
          targets=assessProbe(probe,game,target,targets);
          audit=probe;
        }
      }
    } catch(e) {
      // The base positions are already complete. No incomplete audit may be
      // used to confirm a new cause, and a failure never wipes old reviews.
      console.warn('detector v8 probe',e);audit=null;
    }
    if (job!==rvJob) return null;
  } finally {
    if (job===rvJob && !batch.running) helperSF.release();
  }
  const phase = [];
  for (let i = 0; i < g.moves.length; i++) phase.push(phaseOf(fens[i], i));
  await bookReady();
  const L = moveLosses(g.moves, whiteCp, mpv);
  const cls = classifyMoves(g.moves, fens, whiteCp, best, gap, mpv, L);
  const { accM, acc, ph } = computeAcc(whiteCp, phase, g.moves.length, L);
  const mp = await maiaProbs(g, fens, mpv, job);
  if (job !== rvJob) return null;
  return { v: ANALYSIS_V, accV: ACC_V, clsV: CLS_V, fens, pv, depth, refined, engineBest, mpvDepths, audit, whiteCp, best, gap, mpv, mp, cls, accM, phase, acc, ph };
}

let rv = null, rcg = null;
function names(g) {
  const me = g.nick || cfg.nick, op = g.opp.name;
  return g.color === 'white' ? { w: me, b: op } : { w: op, b: me };
}
async function openReview(g, back, startPly = g.moves.length) {
  if (batch.running) batch.stop = true;
  rvJob++; sfStop();
  reviewUI.reset();$('reviewTools').append(document.querySelector('.drawbar'));
  rv?.positionPending?.abort();
  const reviewMode=new URLSearchParams(globalThis.location?.search??'').get('reviewCore');
  rv = { position:createReviewProvider({mode:['provider','core'].includes(reviewMode)?reviewMode:'legacy'}), g, back, cur: Number.isInteger(startPly) ? Math.max(0,Math.min(g.moves.length,startPly)) : g.moves.length, a: null };
  show('review');
  $('versus').textContent=names(g).w+'   '+({w:g.color==='white'?'1–0':'0–1',l:g.color==='white'?'0–1':'1–0',d:'½–½'}[g.result]||'—')+'   '+names(g).b;
  window.scrollTo(0,0);
  if (!rcg) rcg = Chessground($('rboard'), { viewOnly: true, animation: { enabled: true, duration: 250 }, coordinates: true });
  rcg.set({ orientation: g.color, fen: new Chess().fen(), lastMove: undefined, check: false });
  rcg.setAutoShapes([]);
  $('rvEval').classList.toggle('flip', g.color === 'black');
  $('reviewLesson').hidden=true;
  $('rvSummary').innerHTML = ''; $('rvMoves').innerHTML = ''; $('rvInfo').textContent = ''; $('rvGraph').innerHTML = '';
  $('rvProgress').classList.add('hidden'); $('rvRetry').classList.add('hidden');
  $('rvEval').querySelector('.txt').textContent='—'; $('rvEval').querySelector('.fill').style.height='50%';
  $('rvComments').innerHTML = ''; $('rvComments').classList.add('hidden');
  const review = rv;
  $('rvRep').disabled = true; $('rvExport').disabled = true;
  $('rvExport').textContent = 'Скачать JSON';
  const [, catalog] = await Promise.all([bookReady(), openingCatalog()]);
  if (rv !== review) return;
  try { ensureAcc(g); } catch (e) { console.warn('old analysis',e); g.analysis=null; g.analysisInvalid=true; delete g.sc; delete g.wc; }
  rvNotes.shapes = (g.notes && g.notes.shapes) || []; rvNotes.brush = (g.notes && g.notes.brush) || 'green'; renderArrowBar();
  if (g.analysis?.v >= 2) {
    rv.a = rebuild(g);
  } else {
    $('rvProgress').classList.remove('hidden');
    $('rvBar').style.width = '0%';
    $('rvText').textContent = g.analysisInvalid ? 'Повторный разбор…' : 'Загружаю Stockfish…';
    try {
      const a = await analyzeGame(g, (d, t) => {
        if (rv !== review) return;
        $('rvBar').style.width = (100 * d / t) + '%';
        $('rvText').textContent = `Stockfish разбирает партию… ${d}/${t}`;
      });
      if (!a || rv !== review) return;
      await storeAnalysis(g, a);
      if (rv !== review) return;
      $('rvProgress').classList.add('hidden');
      rv.a = a;
    } catch (e) {
      if (rv !== review) return;
      $('rvProgress').classList.add('hidden');
      $('rvSummary').textContent = 'Разбор не завершён. ' + e.message;
      $('rvRetry').classList.remove('hidden');
      $('rvRetry').onclick = () => openReview(g, back, startPly);
      return;
    }
  }
  rv.marks = {};
  try {
    await prepareStyle([g], () => rv === review, saveStyle);
    if (rv !== review) return;
    rv.marks = styleCache(g)?.me.marks || {};
  } catch (e) { console.warn('style', e); }
  if (rv !== review) return;
  rv.key = keyMoments(moveLosses(g.moves, rv.a.whiteCp, rv.a.mpv));
  rv.series = winSeries(rv.a.whiteCp);
  rv.neutralAt = neutralReview(g, rv.a, fen => BOOK?.has(bookHash(fen)), catalog);
  renderSummary(); renderRvMoves(); reviewUI.mount(rv,cfg.ui); goto(rv.cur);
  $('rvRep').disabled = $('rvExport').disabled = !g.moves.length;
  if (Object.keys(rv.marks).length && Number.isFinite(g.date)) {
    try {
      const prior = (await DB.all()).filter(x => x.date < g.date && x.id !== g.id);
      for (const x of prior) ensureAcc(x);
      if (rv !== review || !await prepareStyle(prior, () => rv === review, saveStyle) || rv !== review) return;
      rv.prior = playerTraits(prior, false);
      goto(rv.cur);
    } catch (e) { console.warn('style history', e); }
  }
}
async function storeAnalysis(g, a) {
  const next = { ...g, analysis: { v: a.v, accV: a.accV, clsV: a.clsV, pv:a.pv, depth:a.depth, refined:a.refined, engineBest:a.engineBest, mpvDepths:a.mpvDepths, audit:a.audit, whiteCp: a.whiteCp, best: a.best, gap: a.gap, mpv: a.mpv, mp: a.mp, cls: a.cls, accM: a.accM, phase: a.phase, acc: a.acc, ph: a.ph } };
  delete next.sc; delete next.wc; delete next.analysisInvalid;
  if (!storedAnalysisValid(next)) throw new Error('Получен неполный разбор.');
  if (g.id !== undefined) await DB.put(next);
  g.analysis = next.analysis; delete g.analysisInvalid; delete g.sc; delete g.wc;
}
function rebuild(g) {
  const c = new Chess(); const fens = [c.fen()];
  for (const u of g.moves) { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); fens.push(c.fen()); }
  return { ...g.analysis, fens };
}
// Оценка стадии теми же значками, что и ходы
function phaseClass(a, side, f) {
  const acc = a.ph[side + f]; if (acc == null) return null;
  const hasBrill = a.cls.some((k, i) => k === 'brilliant' && a.phase[i] === f && (i % 2 === 0) === (side === 'w'));
  const hasGreat = a.cls.some((k, i) => k === 'great' && a.phase[i] === f && (i % 2 === 0) === (side === 'w'));
  if (acc >= 90) return hasBrill ? 'brilliant' : 'great';
  if (acc >= 70) return 'good';
  if (acc >= 50) return 'mistake';
  return 'blunder';
}
const phCell = k => k ? `<b class="ph"><i class="g cls-${k}" title="${CLS[k].name}">${CLS[k].g}</i></b>` : '<b class="ph ph-none">—</b>';
function starRow() {
  const n = Object.keys(rv.marks || {}).length; if (!rv.g.analysis || !(rv.g.analysis.v >= 3)) return '';
  const meW = rv.g.color === 'white';
  return `<div class="rv-row"><span><i class="g cls-style">${STAR.g}</i>${STAR.name}</span><b>${meW ? n : ''}</b><b>${meW ? '' : n}</b></div>`;
}
function keyRow() {
  const ks = rv.key || []; if (!ks.length) return '';
  const meW = rv.g.color === 'white';
  const cell = i => { const k = rv.a.cls[i]; const ic = k && CLS[k] ? CLS[k].g : '·'; return `<b class="ph"><i class="g cls-${k || 'book'}" title="${k && CLS[k] ? CLS[k].name : ''}">${ic}</i></b></b>`.replace('</b></b>','</b>'); };
  return `<h3>Ключевые моменты</h3>` + ks.map(i =>
    `<div class="rv-row key" data-p="${i + 1}"><span>${Math.ceil((i + 1) / 2)}${i % 2 ? '…' : '.'} ${rv.g.san[i]}</span>${cell(i)}<b></b></div>`).join('');
}
function renderSummary() {
  const { g, a } = rv, n = names(g);
  const count = (s, k) => a.cls.filter((x, i) => x === k && (i % 2 === 0) === (s === 'w')).length;
  const rows = Object.entries(CLS).map(([k, c]) => {
    const w = count('w', k), b = count('b', k);
    if (!w && !b) return ''; // пустые категории не показываем
    return `<div class="rv-row"><span><i class="g cls-${k}">${c.g}</i>${c.name}</span><b>${w}</b><b>${b}</b></div>`;
  }).join('');
  const phs = [['open', 'Дебют'], ['mid', 'Миттельшпиль'], ['end', 'Эндшпиль']].map(([f, l]) => {
    return `<div class="rv-row"><span>${l}</span>${phCell(phaseClass(a, 'w', f))}${phCell(phaseClass(a, 'b', f))}</div>`;
  }).join('');
  $('rvSummary').innerHTML = `<div class="rv-card">
    <div class="rv-row head"><span></span><b>♔ ${escapeHtml(n.w)}</b><b>♚ ${escapeHtml(n.b)}</b></div>
    <div class="rv-row"><span>Точность</span><b><span class="accbox w">${a.acc.w.toFixed(1)}</span></b><b><span class="accbox b">${a.acc.b.toFixed(1)}</span></b></div>
    ${rows}${starRow()}<h3>По стадиям</h3>${phs}${keyRow()}</div>`;
}
function renderRvMoves() {
  const { g, a } = rv; let h = '';
  for (let i = 0; i < g.san.length; i += 2) {
    h += `<span class="n">${i / 2 + 1}.</span>`;
    for (const j of [i, i + 1]) {
      if (j >= g.san.length) { h += '<span></span>'; continue; }
      const sm = rv.marks?.[j];
      h += `<span class="m" data-p="${j + 1}">${escapeHtml(g.san[j])}${clsShown(a.cls[j])?'<i class="g cls-'+a.cls[j]+'">'+CLS[a.cls[j]].g+'</i>':''}<small>${Math.abs(a.whiteCp[j+1])>90000?'М':(a.whiteCp[j+1]/100).toFixed(1)}</small>${sm?.length ? '<i class="style-move-star" aria-label="Стилевое наблюдение">★</i>' : ''}</span>`;
    }
  }
  $('rvMoves').innerHTML = h;
}
function uciToSan(fen, u) {
  try { return new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san; } catch { return u; }
}
// ================= Заметки на доске: стрелки =================
const rvNotes = { shapes: [], brush: 'green', mode: false, from: null };
function rvUserShapes() { return rvNotes.shapes.slice(); }
function renderArrowBar() {
  const b = $('arrowMode'); if (b) b.classList.toggle('on', rvNotes.mode);
  document.querySelectorAll('.brushes .chipbtn').forEach(x => x.classList.toggle('on', x.dataset.brush === rvNotes.brush));
}
$('arrowMode').onclick = () => { rvNotes.mode = !rvNotes.mode; rvNotes.from = null; renderArrowBar(); };
$('arrowClear').onclick = () => { if (!rv?.a) return; rvNotes.shapes = []; rvNotes.from = null; saveNotes(); goto(rv.cur); };
document.querySelectorAll('.brushes .chipbtn').forEach(b => b.onclick = () => { rvNotes.brush = b.dataset.brush; renderArrowBar(); });
function saveNotes() {
  const g = rv?.g; if (!g || g.id === undefined) return;
  g.notes = { shapes: rvNotes.shapes, brush: rvNotes.brush };
  DB.put(g).catch(() => {});
}
function boardKey(ev) {
  const el = $('rboard');
  const r = el.getBoundingClientRect();
  const x = ev.clientX - r.left, y = ev.clientY - r.top;
  if (x < 0 || y < 0 || x > r.width || y > r.height) return null;
  const flip = rcg.getState().orientation === 'black';
  const file = Math.floor(x / r.width * 8), rank = Math.floor(y / r.height * 8);
  const f = flip ? 7 - file : file, rk = flip ? rank : 7 - rank;
  return 'abcdefgh'[f] + (rk + 1);
}
$('rboard').addEventListener('pointerdown', ev => {
  if (!rvNotes.mode || !rv?.a) return;
  const k = boardKey(ev); if (!k) return;
  if (!rvNotes.from) { rvNotes.from = k; goto(rv.cur); return; }
  if (rvNotes.from !== k) {
    rvNotes.shapes = rvNotes.shapes.filter(x => !(x.orig === rvNotes.from && x.dest === k));
    rvNotes.shapes.push({ orig: rvNotes.from, dest: k, brush: rvNotes.brush });
    saveNotes();
  }
  rvNotes.from = null; goto(rv.cur);
});
function goto(p) {
  const { g, a } = rv; p = Math.max(0, Math.min(g.moves.length, p)); rv.cur = p;
  const u = p > 0 ? g.moves[p - 1] : null;
  const shapes = [];
  // Independent of style, comments and the persisted game. Ply zero has no move.
  rv.neutral = [];
  try { rv.neutral = rv.neutralAt?.(p - 1) || []; }
  catch (e) { console.warn('neutral', e); }
  const comments = $('rvComments');
  const expanded = rv.commentP === p && !!comments.querySelector('.rv-more-notes')?.open;
  rv.commentP = p;
  let cards = '';
  let info = 'Начальная позиция';
  if (p > 0) {
    const k = a.cls[p - 1], num = Math.ceil(p / 2) + (p % 2 ? '.' : '…');
    info = k && CLS[k] ? `<i class="g cls-${k}">${CLS[k].g}</i> <b>${num} ${g.san[p - 1]}</b> — ${CLS[k].name.toLowerCase()}` : `<b>${num} ${g.san[p - 1]}</b>`;
    cards = neutralCommentCard(rv.neutral, k, p, g.san[p - 1], expanded, rv.neutralAt?.openingAt(p - 1));
    const sm = rv.marks && rv.marks[p - 1];
    if (sm?.length) cards += styleMoveCard(sm, rv.prior ? styleComment(g.sc, p - 1, rv.prior) : null);
    const b = a.best[p - 1];
    if ((k === 'inaccuracy' || k === 'mistake' || k === 'blunder' || k === 'miss') && b) {
      info += `<span class="best">Лучше было: ${uciToSan(a.fens[p - 1], b)}</span>`;
      if(cfg.ui.bestArrows)shapes.push({ orig: b.slice(0, 2), dest: b.slice(2, 4), brush: 'green' });
    }
  }
  const review=rv;
  review.positionPending?.abort();
  const controller=review.positionPending=new AbortController(),boardShapes=shapes.concat(rvUserShapes());
  const display=review.position.display(a.fens[p],controller.signal,check=>{
    if(rv!==review||review.cur!==p||controller.signal.aborted)return;
    rcg.set({fen:a.fens[p],lastMove:u?[u.slice(0,2),u.slice(2,4)]:undefined,check});
    rcg.setAutoShapes(boardShapes);
  });
  display?.catch(e=>console.warn('review position',e));
  $('rvInfo').innerHTML = info;lessonAtMove(rv,p);
  comments.innerHTML = cards;
  comments.classList.toggle('hidden', !cards||!cfg.ui.comments);
  const cp = a.whiteCp[p], bar = $('rvEval');
  bar.querySelector('.fill').style.height = wpc(cp) + '%';
  bar.querySelector('.txt').textContent = Math.abs(cp) >= 90000 ? 'M' : (Math.abs(cp) / 100).toFixed(1);
  $('rvMoves').querySelector('.cur')?.classList.remove('cur');
  $('rvMoves').querySelector('[data-p="'+p+'"]')?.classList.add('cur');
  reviewUI.move(p);
  // страницу не прокручиваем: экран остаётся на доске
}
$('rvMoves').onclick = e => { const m = e.target.closest('.m'); if (m && rv?.a) {reviewUI.stop();goto(+m.dataset.p);} };
$('rvSummary').onclick = e => { const r = e.target.closest('.rv-row.key'); if (r && rv?.a) {reviewUI.stop();goto(+r.dataset.p);$('review').scrollIntoView();} };
document.addEventListener('keydown', e => {
  if (!$('review').classList.contains('active') || !rv?.a) return;
  if(['ArrowLeft','ArrowRight'].includes(e.key))reviewUI.stop();
  if (e.key === 'ArrowLeft') goto(rv.cur - 1);
  if (e.key === 'ArrowRight') goto(rv.cur + 1);
});
$('rvExport').onclick = async () => {
  const review = rv, button = $('rvExport');
  if (!review?.neutralAt || button.disabled) return;
  button.disabled = true;
  button.textContent = 'Подготовка…';
  let ready = false;
  try {
    if (!review.gameJson) {
      const data = await exportGame(review, () => rv === review);
      if (!data || rv !== review) return;
      review.gameJson = JSON.stringify(data);
      // A slow mobile replay can outlive the gesture needed by the share sheet.
      if (navigator.canShare && navigator.userActivation?.isActive === false) {
        ready = true;
        return;
      }
    }
    const date = Number.isSafeInteger(review.g.date) ? review.g.date : 'review';
    await saveJson(review.gameJson, 'last-plan-game-' + date + '.json', 'Last Plan');
  } catch (e) {
    console.warn('game export', e);
    if (rv === review) alert('Не удалось сохранить разбор партии.');
  } finally {
    if (rv === review) {
      button.disabled = false;
      button.textContent = ready ? 'Сохранить JSON' : 'Скачать JSON';
    }
  }
};
$('closeReview').onclick = () => {
  rvJob++; sfStop();
  reviewUI.reset();rv?.positionPending?.abort();rv = null;
  openProfile();
};

// ================= Импорт PGN =================
let pgnPending = null;
function tcLabel(tc) {
  const m = /^(\d+)(?:\+(\d+))?$/.exec(tc || ''); if (!m) return '';
  const sec = +m[1], inc = +(m[2] || 0);
  const min = sec % 60 === 0 ? sec / 60 : +(sec / 60).toFixed(1);
  return `${min}+${inc}`;
}
function pgnDate(d, fallback) {
  const m = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(d || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3], 12).getTime() : fallback;
}
function parsePgn(text) {
  const c = new Chess();
  try { c.loadPgn(text.trim()); } catch (e) { throw new Error('не получилось прочитать PGN: проверь, что вставлен текст партии целиком'); }
  const H = c.getHeaders ? c.getHeaders() : c.header();
  if (H.FEN || H.SetUp === '1') throw new Error('партии с нестандартной начальной позицией пока не поддерживаются');
  if (H.Variant && !/standard/i.test(H.Variant)) throw new Error('поддерживаются только обычные шахматы');
  const hist = c.history({ verbose: true });
  if (hist.length < 2) throw new Error('в партии меньше двух ходов — разбирать нечего');
  const num = v => (/^\d+$/.test(v || '') ? +v : null);
  return {
    H, hist,
    white: H.White && H.White !== '?' ? H.White : 'Белые',
    black: H.Black && H.Black !== '?' ? H.Black : 'Чёрные',
    result: H.Result || '*',
    elo: { w: num(H.WhiteElo), b: num(H.BlackElo) },
  };
}
async function savePgn(p, color, src = 'pgn', extra = {}) {
  const me = color === 'white' ? p.white : p.black, op = color === 'white' ? p.black : p.white;
  const R = p.result, wonW = R === '1-0', wonB = R === '0-1';
  const res = R === '1/2-1/2' ? 'd' : (wonW || wonB) ? ((wonW && color === 'white') || (wonB && color === 'black') ? 'w' : 'l') : 'd';
  const text = R === '1/2-1/2' ? 'Ничья' : wonW ? 'Победа белых' : wonB ? 'Победа чёрных' : 'Партия не завершена';
  const opElo = color === 'white' ? p.elo.b : p.elo.w;
  const moves = p.hist.map(m => m.from + m.to + (m.promotion || ''));
  const date = pgnDate(p.H.UTCDate || p.H.Date, Date.now());
  const all = await DB.all();
  const dup = all.find(g => (extra.url && g.url === extra.url) ||
    ((g.source === 'pgn' || g.source === 'chesscom') && g.moves.join('') === moves.join('') && g.nick === me && g.opp.name === op));
  if (dup) return { g: dup, dup: true };
  const g = {
    date: extra.date || date, nick: me, color, clock: tcLabel(p.H.TimeControl), source: src, site: p.H.Site || '',
    url: extra.url || null, rated:extra.rated??null, termination: p.H.Termination || '',
    opp: { id: src, name: op, elo: opElo, profile: src },
    elo: p.elo, result: res, resultRaw: R, text,
    moves, san: p.hist.map(m => m.san),
  };
  g.id = await DB.put(g);
  return { g, dup: false };
}
function pgnMsg(t, err) { $('pgnMsg').textContent = t; $('pgnMsg').classList.toggle('err', !!err); }
async function finishImport(color) {
  const p = pgnPending; if (!p) return;
  const myName = color === 'white' ? p.white : p.black;
  cfg.importNick = myName; save();
  $('pgnSide').classList.add('hidden'); pgnPending = null;
  try {
    const { g, dup } = await savePgn(p, color);
    $('pgnText').value = ''; pgnMsg(dup ? 'Эта партия уже есть в истории — открываю её.' : '');
    $('pgnBox').open = false;
    openReview(g, 'profile');
  } catch (e) { pgnMsg('Не удалось сохранить: ' + e.message, true); }
}
$('pgnAdd').onclick = () => {
  const text = $('pgnText').value; pgnMsg('');
  if (!text.trim()) { pgnMsg('Сначала вставь PGN.', true); return; }
  let p; try { p = parsePgn(text); } catch (e) { pgnMsg(e.message, true); $('pgnSide').classList.add('hidden'); return; }
  pgnPending = p;
  const known = [cfg.ccNick || cfg.nick, cfg.importNick].filter(Boolean).map(x => x.toLowerCase());
  const isW = known.includes(p.white.toLowerCase()), isB = known.includes(p.black.toLowerCase());
  if (isW !== isB) { finishImport(isW ? 'white' : 'black'); return; }
  $('pgnW').innerHTML = `♔ ${p.white}<small>белые</small>`;
  $('pgnB').innerHTML = `♚ ${p.black}<small>чёрные</small>`;
  $('pgnSide').classList.remove('hidden');
};
$('pgnW').onclick = () => finishImport('white');
$('pgnB').onclick = () => finishImport('black');

// ================= Стиль игрока =================
function closestChar(st) {
  const ks = TRAITS.map(t => t.k).filter(k => st[k] != null);
  if (ks.length < 4) return null;
  let best = null, bd = 1e9;
  for (const d of Object.values(CHAR_DEF)) {
    const dd = ks.reduce((a, k) => a + (d.st[k] - st[k]) ** 2, 0) / ks.length;
    if (dd < bd) { bd = dd; best = d; }
  }
  return best;
}
const styleNum = (n, digits=1) => Number.isFinite(n) ? n.toFixed(digits).replace('.', ',') : '—';
const stylePct = n => (Math.max(1, Math.min(10, n))-1)/9*100;
function styleMoveCard(marks, comment) {
  const pills = marks.map(([k,d]) => `<span class="style-pill ${d>0?'up':'down'}">${TRAIT_NAME(k)} ${d>0?'↑':'↓'}</span>`).join('');
  let c = '';
  if (comment) {
    const typical = comment.kind === 'characteristic';
    const prior = comment.axes.map(({k,prior}) => `${TRAIT_NAME(k)} ${styleNum(prior)}`).join(' · ');
    // The fact is the situation-specific, verified part of the Notion key.
    // The second sentence depends exclusively on the profile before the game.
    c = `<div class="style-comment ${typical ? 'typical':'anomaly'}"><b>${typical?'Характерный ход':'Нетипичный ход'}</b>
      <p>${comment.fact} ${typical?'Это соответствует твоему стилю до этой партии.':'Это отличается от твоего стиля до этой партии.'}</p>
      <small>Профиль до партии · ${prior}</small></div>`;
  }
  return `<div class="style-move"><div class="style-move-title"><i class="g cls-style">${STAR.g}</i>Повлиял на стиль</div>
    <div class="style-pills">${pills}</div>${c}</div>`;
}
function styleAxes(st) {
  const axis = TRAITS.map(({k,name}) => {
    const v = st[k], d = st._detail[k];
    const c = v == null ? 'none' : v > 6 ? 'high' : v < 4 ? 'low' : 'neutral';
    return `<details class="style-axis">
      <summary class="style-axis-row"><span class="style-axis-name">${name}</span>
        <span class="style-track ${c}" aria-hidden="true">${v == null?'':`<i style="left:${stylePct(v)}%"></i>`}</span>
        <b class="style-value ${c}">${styleNum(v)}</b></summary>
      <div class="style-axis-detail"><p>${STYLE_HINT[k]}</p>
      <dl><div><dt>Развилки</dt><dd>${st._cnt[k]}</dd></div><div><dt>Партий</dt><dd>${d.games}</dd></div><div><dt>Вес данных</dt><dd>${styleNum(d.w)}</dd></div></dl>
      ${v==null?'<small>Для оценки нужно ≥ 3 партии и ≥ 4 единицы веса по этой оси.</small>':''}</div>
    </details>`;
  }).join('');
  return `<div class="style-axes"><div class="style-scale"><span></span><div><span>1</span><span class="neutral-tick">5</span><span>10</span></div><span></span></div>${axis}</div>`;
}
function styleComparisons(st) {
  const available = TRAITS.some(({k}) => cfg.ui.opp&&st._compare[k]?.opp || cfg.ui.maia&&st._compare[k]?.maia);
  const items = TRAITS.map(({k,name}) => {
    const refs = st._compare[k];
    if (!(refs?.opp&&cfg.ui.opp) && !(refs?.maia&&cfg.ui.maia)) return '';
    return `<div class="style-compare-axis"><b>${name}</b>${[['opp','Соперники'],['maia','Maia']].filter(([k])=>cfg.ui[k]).map(([key,title])=>{
      const r = refs[key];
      if (!r) return `<div class="style-compare-line"><span>${title}</span><small>Мало данных</small></div>`;
      const direction = r.direction>0?'Выше':r.direction<0?'Ниже':'Различие не подтверждено';
      const signed = n => (n>0?'+':'')+styleNum(n,2);
      return `<div class="style-compare-line"><span>${title}</span><div><b>${direction}</b><small>${r.games} парт. · 95% интервал: [${signed(r.ci[0])}; ${signed(r.ci[1])}]${r.direction?' · '+r.zone:''}</small></div></div>`;
    }).join('')}</div>`;
  }).join('');
  return `<details class="style-comparison"><summary>Сравнение · ${[cfg.ui.opp?'Соперники':'',cfg.ui.maia?'Maia':''].filter(Boolean).join(' и ')}</summary>
      <p>Дополнительная оценка. Интервал разницы посчитан по партиям в единицах нормированного отклонения, не в баллах 1–10. Если он содержит ноль, уверенного различия нет.</p>
      ${available?items:'<p>Пока мало данных. Для сравнения нужно не менее 12 подходящих пар партий по каждой оси.</p>'}
    </details>`;
}
function styleNote(st, games) {
  const old = games.some(g => g.analysis && g.analysis.v < 3);
  return `Партий с наблюдениями: ${st._used}. 5 — нейтральный выбор, 4–6 — нейтральная зона, «—» — мало данных. Нажми на ось для подробностей.${old?' Для старых разборов без MultiPV нужен новый анализ.':''}`;
}
function renderStyle(games,accuracy,length,st,near) {
  const ui=cfg.ui;
  $('playerStyle').innerHTML = `<div class="rv-card style">
    ${ui.chart?'<div id="styleRadar">'+radar(st)+'</div><select class="control" id="compareBot" aria-label="Сравнить стиль"><option value="">Мой стиль</option>'+BOTS.map(b=>'<option value="'+b.k+'">Сравнить · '+b.name+'</option>').join('')+'</select>':''}
    <p class="note style-intro">${styleNote(st, games)}</p>
    ${styleAxes(st)}
    ${ui.nearest&&near ? `<p class="style-nearest">Ближайший по шкале характер бота: <b>${near.name}</b> <small>(приблизительно)</small></p>` : ''}
    ${(ui.opp||ui.maia)?styleComparisons(st):''}
  </div>`;
  if($('compareBot'))$('compareBot').onchange=e=>$('styleRadar').innerHTML=radar(st,BOTS.find(b=>b.k===e.target.value)?.st);
}

// ================= Синхронизация с Chess.com =================
const CC_API='https://api.chess.com/pub/player/';
const CC_FIRST=20, CC_INTERVAL=10*60*1000;
let ccBusy=false,ccGeneration=0,ccPending=false;
function ccMsg(t,err) { $('syncInfo').textContent=t; $('ccMsg').textContent=t; $('ccMsg').classList.toggle('err',!!err); }
function renderRatings(status) {
  const snap=currentRating(cfg), node=$('ccRatings');
  node.replaceChildren();
  identity(cfg);
  for(const [mode,label] of [...RATING_MODES,['daily','Заочно']]) {
    if(!cfg.ui[mode])continue;
    const div=document.createElement('div'); div.className='cc-rating';
    const b=document.createElement('b'), small=document.createElement('small');
    b.textContent=snap?.ratings?.[mode]?.rating??'—'; small.textContent=label;
    small.insertAdjacentHTML('afterbegin',icon(mode==='bullet'?'target':mode==='blitz'?'bolt':'clock'));
    div.append(small,b);node.append(div);
    const series=cfg.trends?.nick===cfg.ccNick?cfg.trends[mode]:null;
    if(cfg.ui.delta&&series?.length>1&&snap?.ratings[mode]?.rating===series.at(-1)){
      const d=series.at(-1)-series.at(-2),change=document.createElement('small');
      change.textContent=(d>0?'+':'')+d;div.append(change);
    }
  }
  $('ccRatingStatus').textContent=status??(snap?`Chess.com · получено ${new Date(snap.fetchedAtUnixMs).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}`:
    cfg.ccNick?'Рейтинг пока не получен.':'Введи ник, чтобы получить рейтинг и партии.');
}
async function ccJson(url) {
  const r=await fetch(url,{cache:'no-store'});
  if(r.status===404) throw new Error('игрок с таким ником не найден');
  if(r.status===429) throw new Error('Chess.com просит подождать — попробуй через минуту');
  if(!r.ok) throw new Error('Chess.com ответил ошибкой '+r.status);
  return r.json();
}
function ccError(e) { return e.message==='Failed to fetch'?'нет связи с Chess.com':e.message; }
async function ccSync(manual) {
  const nick=(cfg.ccNick||'').trim();
  if(!nick) return;
  if(ccBusy) { if(manual) ccPending=true; return; }
  if(!manual&&cfg.ccChecked&&Date.now()-cfg.ccChecked<CC_INTERVAL&&currentRating(cfg)&&((cfg.ui.photo||'auto')!=='auto'||cfg.avatar?.nick===nick)) return;
  const generation=ccGeneration;
  const same=()=>generation===ccGeneration&&nick.toLowerCase()===(cfg.ccNick||'').toLowerCase();
  const base=CC_API+encodeURIComponent(nick.toLowerCase());
  const previousRapid=currentRating(cfg)?.ratings?.rapid?.rating;
  let ratingChanged=false;
  ccBusy=true; $('ccSync').disabled=true; updateShareAvailability(); ccMsg('Обновляю профиль…');
  try {
    try {
      const raw=await ccJson(base+'/stats');
      if(!same()) return;
      cfg.ccRating=ratingSnapshot(nick,raw);rememberRating(cfg,cfg.ccRating);
      ratingChanged=previousRapid!==currentRating(cfg)?.ratings?.rapid?.rating;
      save(); renderRatings();
    } catch(e) {
      if(!same()) return;
      renderRatings('Не удалось обновить рейтинг: '+ccError(e)+(currentRating(cfg)?'. Показаны последние сохранённые данные.':''));
    }
    if(!same()) return;
    if(cfg.ui.photo==='auto'||!cfg.ui.photo){
      try{
        const profile=await ccJson(base);
        if(!same())return;
        cfg.avatar={nick,src:typeof profile.avatar==='string'&&profile.avatar.startsWith('https://')?profile.avatar:''};
        save();identity(cfg);
      }catch{}
    }
    if(!same())return;
    ccMsg('Проверяю новые партии…');
    const {archives=[]}=await ccJson(base+'/games/archives');
    if(!same()) return;
    const first=!cfg.ccLast,since=cfg.ccLast||0,found=[];
    for(let i=archives.length-1;i>=0;i--) {
      const {games=[]}=await ccJson(archives[i]);
      if(!same()) return;
      const STD='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
      const ok=games.filter(g=>g.rules==='chess'&&(!g.initial_setup||g.initial_setup===STD))
        .filter(g=>g.end_time>since&&g.pgn);
      found.push(...ok);
      if(first&&found.length>=CC_FIRST) break;
      if(!first&&games.length&&Math.min(...games.map(g=>g.end_time))<=since) break;
      if(!first&&archives.length-i>=3) break;
    }
    found.sort((a,b)=>a.end_time-b.end_time);
    const take=first?found.slice(-CC_FIRST):found;
    let added=0,newest=cfg.ccLast||0;
    for(const cg_ of take) {
      if(!same()) return;
      try {
        const p=parsePgn(cg_.pgn);
        const white=cg_.white.username.toLowerCase(),black=cg_.black.username.toLowerCase();
        const color=white===nick.toLowerCase()?'white':black===nick.toLowerCase()?'black':null;
        if(!color) continue;
        const {dup}=await savePgn(p,color,'chesscom',{url:cg_.url,date:cg_.end_time*1000,rated:cg_.rated});
        if(!dup) added++;
      } catch {}
      if(!same()) return;
      newest=Math.max(newest,cg_.end_time);
    }
    cfg.ccLast=newest||Math.floor(Date.now()/1000); cfg.ccChecked=Date.now(); save();
    ccMsg(added?`Добавлено партий: ${added}.`:`Новых партий нет. Проверено: ${new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}`);
    if((added||ratingChanged)&&activeScreen==='menu'){profileSnapshot=null;profileLoadId++}
    if((added||ratingChanged)&&$('profile').classList.contains('active')) {ratingChanged=false;await openProfile(true);}
  } catch(e) {
    if(same()) {
      ccMsg('Не удалось обновить партии: '+ccError(e),true);
      if(ratingChanged&&$('profile').classList.contains('active'))await openProfile(true);
    }
  } finally {
    ccBusy=false; $('ccSync').disabled=false;
    if(ccPending) { ccPending=false; if(cfg.ccNick) ccSync(true); }
    updateShareAvailability();
  }
}
function updateNickname() {
  const changed=setIdentity(cfg,$('ccNick').value);
  $('ccNick').value=cfg.ccNick;
  if(changed) { delete cfg.avatar;delete cfg.trends;ccGeneration++; ccMsg(''); }
  save(); renderRatings();
  if(cfg.ccNick) ccSync(true); else ccMsg('');
}
$('ccNick').onchange=updateNickname;
$('ccSync').onclick=()=>{
  if($('ccNick').value.trim()!==cfg.ccNick) updateNickname();
  else ccSync(true);
};

// ================= Разобрать новые =================
const batch = { running: false, stop: false, message: '' };
function batchTodo() { return profileGames.filter(g => !(g.analysis && g.analysis.v >= 3)); }
function renderBatch() {
  const todo = batchTodo(), n = todo.length, damaged = todo.filter(g => g.analysisInvalid).length;
  $('batchBox').classList.toggle('hidden', !n && !batch.running && !batch.message);
  if (!batch.running) {
    $('batchBtn').textContent = damaged ? `⚙ Разобрать партии (${n}, повторно: ${damaged})` : `⚙ Разобрать новые (${n})`;
    $('batchBtn').disabled = !n;
    $('batchProg').classList.toggle('hidden', !batch.message);
    $('batchBar').parentElement.classList.toggle('hidden', !!batch.message);
    $('batchText').textContent = batch.message;
  }
}
$('batchBtn').onclick = async () => {
  if (batch.running) { batch.stop = true; rvJob++; sfStop(); $('batchBtn').textContent = 'Останавливаю…'; return; }
  // Repair broken results first; preserve all other valid cached evaluations.
  const todo = batchTodo().sort((a,b)=>Number(!!b.analysisInvalid)-Number(!!a.analysisInvalid)); if (!todo.length) return;
  batch.running = true; batch.stop = false; batch.message = ''; updateShareAvailability();
  $('batchBtn').textContent = '■ Остановить';
  $('batchProg').classList.remove('hidden'); $('batchBar').parentElement.classList.remove('hidden');
  $('batchBar').style.width = '0%'; $('batchText').textContent = 'Загружаю Stockfish…';
  let done = 0;
  try {
    for (const g of todo) {
      if (batch.stop) break;
      const a = await analyzeGame(g, (d, t) => {
        $('batchBar').style.width = (100 * (done + d / t) / todo.length) + '%';
        $('batchText').textContent = `Партия ${done + 1} из ${todo.length}: ${g.opp?.name || 'Соперник'} · позиция ${d}/${t}`;
      });
      if (!a || batch.stop) break;
      await storeAnalysis(g, a); done++;
    }
    batch.message = `Разобрано: ${done} из ${todo.length}.`;
  } catch (e) {
    batch.message = `Разобрано: ${done} из ${todo.length}. ${e.message}`;
  } finally {
    if (!helperSF.kind) helperSF.release();
    batch.running = false; batch.stop = false; profileSnapshot=null; updateShareAvailability();
    if ($('profile').classList.contains('active')) openProfile(true);
  }
};

// ================= Средняя длина партии =================
function endKind(g) {
  const t = (g.termination || '') + ' ' + (g.text || '');
  if (/checkmate|Мат\./i.test(t)) return 'mate';
  if (/stalemate|Пат\./i.test(t)) return 'stalemate';
  if (/on time|timeout|Время вышло|кончилось время/i.test(t)) return 'time';
  if (g.source === 'pgn' && !g.termination) {             // старые PGN: смотрим финальную позицию
    try {
      const c = new Chess();
      for (const u of g.moves) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      if (c.isCheckmate()) return 'mate';
      if (c.isStalemate()) return 'stalemate';
    } catch {}
  }
  return null;
}
function lengthLine(length) {
  if(!length.games) return '<div class="acc-line"><span>Средняя длина партии</span><b>—</b><small>нет партий, закончившихся матом, патом или по времени</small></div>';
  const parts=[['мат','mate'],['пат','stalemate'],['время','time']].filter(([,k])=>length.byTermination[k].games)
    .map(([l,k])=>`${l} — ${Math.round(length.byTermination[k].meanMoves)} (${length.byTermination[k].games})`).join(' · ');
  return `<div class="acc-line"><span>Средняя длина партии</span><b>${Math.round(length.meanMoves)}</b><small>ходов, по ${length.games} парт. · ${parts}</small></div>`;
}

preferences(cfg,save,renderRatings,refreshPanels);refreshPanels();
$('photoMode').addEventListener('change',()=>{if(cfg.ui.photo==='auto'&&cfg.ccNick&&!cfg.avatar)ccSync(true)});
// Initialize the home screen only after every dependency and handler is defined.
openProfile();

