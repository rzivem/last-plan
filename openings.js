import { Chess } from './vendor/chess.js';

const VAL={n:3,b:3,r:5,q:9};
export function phaseOf(fen, ply) {
  let tot = 0, q = 0;
  for (const ch of fen.split(' ')[0]) { const t = ch.toLowerCase(); if ('nbrq'.includes(t)) { tot += VAL[t]; if (t === 'q') q++; } }
  if (tot <= 26 || (q === 0 && tot <= 32)) return 'end';
  return ply < 20 ? 'open' : 'mid';
}

// Names are independent of the move grade and the original book hash set.
let pending;
export function openingCatalog() {
  return pending ??= fetch('opening-names.json?v=1').then(r=>{
    if(!r.ok) throw Error('Opening catalog '+r.status);
    return r.json();
  }).catch(error=>{
    pending = null;
    console.warn('openings',error);
    return null;
  });
}

const families = new Map(Object.entries({
  "King's Pawn Game":"Дебют королевской пешки", "Queen's Pawn Game":"Дебют ферзевой пешки",
  "Sicilian Defense":"Сицилианская защита", "Ruy Lopez":"Испанская партия",
  "Italian Game":"Итальянская партия", "French Defense":"Французская защита",
  "English Opening":"Английское начало", "Caro-Kann Defense":"Защита Каро-Канн",
  "Queen's Gambit":"Ферзевый гамбит", "Queen's Gambit Declined":"Отказанный ферзевый гамбит",
  "Queen's Gambit Accepted":"Принятый ферзевый гамбит", "London System":"Лондонская система",
  "Scandinavian Defense":"Скандинавская защита", "Scotch Game":"Шотландская партия",
  "Scotch Gambit":"Шотландский гамбит", "Petrov's Defense":"Русская партия",
  "Philidor Defense":"Защита Филидора", "Four Knights Game":"Дебют четырёх коней",
  "Vienna Game":"Венская партия", "Vienna Gambit":"Венский гамбит",
  "Bishop's Opening":"Дебют слона", "King's Gambit":"Королевский гамбит",
  "King's Gambit Accepted":"Принятый королевский гамбит", "King's Gambit Declined":"Отказанный королевский гамбит",
  "King's Indian Defense":"Староиндийская защита", "King's Indian Attack":"Староиндийское начало",
  "Nimzo-Indian Defense":"Защита Нимцовича", "Queen's Indian Defense":"Новоиндийская защита",
  "Indian Defense":"Индийская защита", "Slav Defense":"Славянская защита",
  "Semi-Slav Defense":"Полуславянская защита", "Dutch Defense":"Голландская защита",
  "Benoni Defense":"Защита Бенони", "Grünfeld Defense":"Защита Грюнфельда",
  "Alekhine Defense":"Защита Алехина", "Modern Defense":"Современная защита",
  "Réti Opening":"Дебют Рети", "Zukertort Opening":"Дебют Цукерторта",
  "Catalan Opening":"Каталонское начало", "Pirc Defense":"Защита Пирца — Уфимцева",
  "Bird Opening":"Дебют Берда", "Center Game":"Центральный дебют",
  "Tarrasch Defense":"Защита Тарраша", "Polish Opening":"Дебют Сокольского",
  "Nimzo-Larsen Attack":"Дебют Ларсена", "Grob Opening":"Дебют Гроба"
}));

function lookup(catalog,key,ply) {
  const entry = catalog[key];
  if(!entry) return null;
  const [eco,name] = entry;
  const [base,...rest] = name.split(': ');
  const family = /^(Indian Defense|Queen's Pawn Game): (Accelerated )?London System/.test(name)
    ? 'London System' : base.split(', with ')[0];
  const label = families.get(family) || family;
  const variant = family===base ? rest.join(': ') : name.slice(name.indexOf(family)+family.length).replace(/^, /,'');
  return {eco,name,family,label,variant,ply};
}

// Same boundary as the application's opening accuracy. A later match after a
// transposition is valid even if an intermediate position had no name.
export function openingLine(g,catalog,fens) {
  const line=[];
  if(!catalog) return line;
  const board=fens?null:new Chess();
  let current=null;
  let before=fens?.[0] || board?.fen();
  const seen=new Set();
  for(let i=0;i<Math.min(g.moves.length,20);i++) {
    if(!before || phaseOf(before,i)!=='open') break;
    let fen=fens?.[i+1];
    if(board) {
      const u=g.moves[i];
      if(typeof u!=='string'||!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)) return [];
      const square=s=>(8-Number(s[1]))*16+s.charCodeAt(0)-97;
      const target=square(u.slice(2));
      // Same vendored 0x88 move API as style-v4. Avoid SAN generation per game.
      const move=board._moves({square:u.slice(0,2)}).find(m=>m.to===target&&m.promotion===u[4]);
      if(!move) return [];
      board._makeMove(move);
      fen=board.fen();
    }
    if(!fen) break;
    const key=fen.split(' ').slice(0,4).join(' ');
    if(!seen.has(key)) {
      current=lookup(catalog,key,i+1) || current;
      seen.add(key);
    }
    before=fen;
    line.push(current);
  }
  return line;
}

export async function openingStats(games,catalog,active=()=>true) {
  const rows=new Map();
  let start=performance.now(), unknown=0;
  for(const g of games) {
    if(!active()) return null;
    if(!Array.isArray(g.moves)||!['white','black'].includes(g.color)) continue;
    const opening=openingLine(g,catalog).at(-1);
    if(!opening) unknown++;
    else {
      const key=g.color+'/'+opening.family;
      const row=rows.get(key) || {color:g.color,label:opening.label,games:0,finished:0,wins:0,analyzed:0,sum:0};
      rows.set(key,row);
      row.games++;
      if(['w','l','d'].includes(g.result) && (g.resultRaw==null || ['1-0','0-1','1/2-1/2'].includes(g.resultRaw))
          && g.text!=='Партия не завершена') {
        row.finished++;
        if(g.result==='w') row.wins++;
      }
      const acc=g.analysis?.ph?.[g.color[0]+'open'];
      if(Number.isFinite(acc)&&acc>=0&&acc<=100) { row.analyzed++; row.sum+=acc; }
    }
    if(performance.now()-start>10) {
      await new Promise(resolve=>setTimeout(resolve,0));
      start=performance.now();
    }
  }
  return {unknown,rows:[...rows.values()].map(r=>({...r,
    accuracy:r.analyzed?r.sum/r.analyzed:null,winRate:r.finished?100*r.wins/r.finished:null
  })).sort((a,b)=>b.games-a.games||a.label.localeCompare(b.label,'ru'))};
}

const percent=v=>v==null?'—':Math.round(v)+'%';
export async function showOpenings(node,games,active) {
  node.textContent=games.length?'Определяю дебюты…':'Здесь появятся дебюты сыгранных партий.';
  if(!games.length) return;
  const catalog=await openingCatalog();
  if(!active()) return;
  if(!catalog) { node.textContent='Справочник дебютов недоступен. Открой профиль ещё раз.'; return; }
  const stats=await openingStats(games,catalog,active);
  if(!stats||!active()) return;
  node.replaceChildren();
  const add=(tag,text,cls='')=>{
    const el=document.createElement(tag);
    el.className=cls;
    el.textContent=text;
    node.append(el);
    return el;
  };
  for(const color of ['white','black']) {
    const rows=stats.rows.filter(r=>r.color===color);
    if(!rows.length) continue;
    add('h3',color==='white'?'За белых':'За чёрных');
    const row=(...labels)=>{
      const div=add('div','','rv-row');
      labels.forEach((label,i)=>{
        const cell=document.createElement(i?'b':'span');
        cell.textContent=label;
        div.append(cell);
      });
    };
    row('Дебют · партий','Точность','Победы');
    for(const r of rows) {
      row(r.label+' · '+r.games,percent(r.accuracy),percent(r.winRate));
      add('small','С разбором: '+r.analyzed+' · Побед: '+r.wins+' из '+r.finished,'note');
    }
  }
  if(stats.unknown) add('p','Дебют не определён в партиях: '+stats.unknown,'note');
  if(stats.rows.length) add('p','Точность — средняя за твои ходы в дебютной фазе разобранных партий. Процент побед учитывает все завершённые партии, включая ничьи.','note');
}
