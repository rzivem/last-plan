import {Chess} from './vendor/chess.js';

export const key=c=>c.fen().split(' ').slice(0,4).join(' ');
export const root=key(new Chess());
export const turn=c=>c.turn()==='w'?'white':'black';
export const fresh=name=>({name,white:{},black:{},revision:0});
export function replay(path){
  const c=new Chess();
  for(const u of path)c.move(u);
  return c;
}
export function add(graph,path){
  const c=new Chess(), edges=[];
  for(const u of path){
    if(c.isGameOver())throw Error('Партия уже завершена');
    const k=key(c),m=c.move(u);
    if(u!==m.lan)throw Error('Неверный формат хода');
    edges.push([k,u,key(c)]);
  }
  for(const [k,u,to] of edges){
    const n=graph[k]??={moves:[]};
    if(!n.moves.includes(u))n.moves.push(u);
    graph[to]??={moves:[]};
  }
}
// Traverse reachable positions only. Removing an edge must preserve shared descendants.
export function reachable(graph){
  const out={},queue=[root];
  for(const k of queue){
    if(out[k]||!graph[k])continue;
    const {moves,note=''}=graph[k];
    if(!Array.isArray(moves)||new Set(moves).size!==moves.length||
       typeof note!=='string'||note.length>4000)throw Error('Повреждённая позиция');
    out[k]={moves:[...moves],note};
    const c=new Chess(k+' 0 1');
    for(const u of moves){
      if(typeof u!=='string'||c.move(u).lan!==u||!graph[key(c)])throw Error('Неверный ход');
      queue.push(key(c));c.undo();
    }
  }
  return out;
}
export function readBackup(data){
  const b=data?.book;
  if(data?.format!=='last-plan-repertoire-1'||typeof b?.name!=='string'||!b.name.trim()||
     !Array.isArray(data.history))throw Error('Выбери JSON репертуара Last Plan');
  const copy=fresh(b.name.slice(0,64));
  for(const color of ['white','black']){
    copy[color]=reachable(b[color]);
    if(Object.keys(copy[color]).length!==Object.keys(b[color]).length)throw Error('Есть несвязанные позиции');
  }
  for(const h of data.history){
    if(!['white','black'].includes(h.color)||!Array.isArray(h.path)||!Number.isInteger(h.start)||
      h.start<0||h.start>h.path.length||!Array.isArray(h.events)||!Number.isFinite(h.date)||
      !['mode','policy','bot','label'].every(k=>typeof h[k]==='string')||
      !['hits','tested'].every(k=>Number.isInteger(h[k]))||
      !h.events.every(e=>Number.isInteger(e.i)&&Array.isArray(e.expected)&&e.expected.every(x=>typeof x==='string')))
      throw Error('Неверная запись тренировки');
    if(!['learn','test','practice'].includes(h.mode)||!['strict','mixed','free'].includes(h.policy)||
       h.hits<0||h.tested<h.hits||h.tested>h.path.length-h.start||
       h.path.some(x=>typeof x!=='string'||!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(x)))
      throw Error('Неверные данные тренировки');
    replay(h.path);
    for(const e of h.events){
      if(e.i<h.start||e.i>=h.path.length||typeof e.u!=='string')throw Error('Неверное отклонение');
      const c=replay(h.path.slice(0,e.i));
      for(const u of [...e.expected,e.u]){if(c.move(u).lan!==u)throw Error('Ход вне записи');c.undo()}
    }
  }
  return {book:copy,history:data.history};
}
const alphabet='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_';
export function decode(s){
  const sq=x=>'abcdefgh'[x%8]+(1+(x>>3));
  return s.match(/../g).map(pair=>[...pair].map(x=>sq(alphabet.indexOf(x))).join(''));
}
export function category([a,b]){
  if(a==='e2e4')return !b?'1.e4':b==='e7e5'?'Открытые':'Полуоткрытые';
  if(a==='d2d4')return !b?'1.d4':b==='d7d5'?'Закрытые':'Полузакрытые';
  return ['c2c4','g1f3','b2b3','g2g3','f2f4','b2b4'].includes(a)?'Фланговые':'Редкие';
}
export function character(name){
  if(/Evans Gambit|Danish Gambit|Smith-Morra Gambit|King's Gambit|Scotch Gambit/.test(name))return 'Гамбитный · острый';
  if(/Giuoco Pianissimo|Quiet Variation/.test(name))return 'Спокойный';
  if(/Yugoslav Attack|Poisoned Pawn Variation|Fried Liver Attack|Marshall Attack/.test(name))return 'Острый';
  if(/London System|Hedgehog System/.test(name))return 'Позиционный';
  return '';
}
// Index only the prefix needed to find the first missing answer in each game.
export async function inspect(games,color,graph,active=()=>true){
  const gaps=new Map(),counts=new Map();
  let time=performance.now();
  for(const g of games){
    if(!active())return;
    if(g.color!==color||!Array.isArray(g.moves))continue;
    const c=new Chess(),seen=new Set();
    for(let i=0;i<g.moves.length;i++){
      const k=key(c),u=g.moves[i],mine=turn(c)===color,choices=graph[k]?.moves||[];

      try{if(c.move(u).lan!==u)break;}catch{break;}
      if(!seen.has(k)){
        const row=counts.get(k)||new Map();
        row.set(u,(row.get(u)||0)+1);counts.set(k,row);seen.add(k);
      }
      if(!choices.includes(u)){
        if(mine&&choices.length)break;
        const id=mine?k:key(c),end=mine?i:i+1;
        if(!mine&&graph[id]?.moves.length)continue;
        if(end<g.moves.length){
          const r=gaps.get(id)||{path:g.moves.slice(0,end),count:0};
          r.count++;gaps.set(id,r);
        }
        break;
      }
    }
    if(performance.now()-time>12){await new Promise(r=>setTimeout(r,0));time=performance.now();}
  }
  return {counts,gaps:[...gaps.values()].sort((a,b)=>b.count-a.count)};
}
export function session(graph,color,path=[],mode='practice'){
  const c=replay(path),s={c,path:[...path],start:path.length,hits:0,tested:0,events:[],outside:null,done:false};
  s.choices=()=>graph[key(c)]?.moves||[];
  s.hint=()=>{s.help=true;return s.choices()[0]};
  s.play=u=>{
    if(s.done)throw Error('Тренировка завершена');
    const mine=turn(c)===color,expected=s.choices(),ok=expected.includes(u),i=s.path.length;
    const m=c.move(u);
    if(m.lan!==u){c.undo();throw Error('Некорректный ход');}
    if(mine&&expected.length&&!s.retry){
      s.tested++;
      if(ok&&!s.help)s.hits++;
    }
    if(!ok||s.help){
      if(expected.length)s.events.push({i,expected:[...expected],u,help:!!s.help,mine});
      if(mine&&mode==='learn'&&expected.length&&!ok){
        c.undo();s.retry=true;return false;
      }
    }
    s.path.push(u);s.retry=s.help=false;
    const known=!!graph[key(c)];
    if(known)s.outside=null;
    else if(s.outside===null)s.outside=0;
    else if(mine)s.outside++;
    s.done=c.isGameOver()||(known&&!s.choices().length)||(!mine&&s.outside>=5);
    return true;
  };
  return s;
}
// Choose one shortest path per named position, including transposed lines.
export function targets(graph,names){
  const found=[],seen=new Set(),queue=[[root,[]]];
  for(const [k,path] of queue){
    if(seen.has(k)||!graph[k])continue;
    seen.add(k);
    const moves=graph[k].moves;
    if(path.length&&(names[k]||!moves.length))found.push({k,path});
    if(!moves.length)continue;
    const c=new Chess(k+' 0 1');
    for(const u of moves){c.move(u);queue.push([key(c),path.concat(u)]);c.undo()}
  }
  return found;
}
export function policyMove(s,policy,random=Math.random,target=[]){
  const a=s.choices();
  if(!a.length||policy==='free'||(policy==='mixed'&&random()<.2))return null;
  if(s.path.every((u,i)=>u===target[i])&&a.includes(target[s.path.length]))return target[s.path.length];
  return a[Math.floor(random()*a.length)];
}
