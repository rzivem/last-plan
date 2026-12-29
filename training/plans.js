import {Chess} from '../vendor/chess.js';
import {detectNeutral} from '../neutral.js?v=5';
import {chance} from '../weaknesses.js?v=8';

// Each sentence needs a board fact. The motif identifies a teaching objective,
// never a claim that the player made an error in the original game.
const names={k:'король',q:'ферзь',r:'ладья',b:'слон',n:'конь',p:'пешка'};
const cap=s=>s[0].toUpperCase()+s.slice(1);
export function explain(fen,u,lines=[]){
  const c=new Chess(fen),m=c.move(u),s=m.to,file=s[0],piece=cap(names[m.piece]);
  const events=detectNeutral(fen,u,{lines}),ids=events.map(x=>x.id);
  const has=k=>ids.includes(k);
  const targets=c.board().flat().filter(p=>p&&p.color!==m.color&&c.attackers(p.square,m.color).includes(s));
  const contact=targets.filter(p=>/[de][45]/.test(p.square)).map(p=>p.square);
  const center=['e4','d4','e5','d5'].filter(t=>c.attackers(t,m.color).includes(s));
  const group=k=>k.startsWith('19.')?'material':k.startsWith('16.')?'king':'position';
  const say=(id,note)=>({id,group:group(id),events:ids,note:m.san+'. '+note});
  if(has('19.10'))return say('19.10','Короли встали в оппозицию. Прежде чем двигать пешку, проверь, куда отступит чужой король.');
  if(has('19.2'))return say('19.2','Король встал перед проходной. Пока он занимает '+s+', пешка не может продвинуться прямо.');
  if(has('19.12')&&m.piece==='r')return say('19.12','Ладья заняла место позади проходной. По мере продвижения пешки у ладьи будет больше свободных полей.');
  if(has('19.4')&&!m.promotion)return say('19.4','Проходная добралась до '+s+'. Посчитай, сколько темпов нужно сопернику, чтобы поставить перед ней блокаду.');
  if(has('19.3')&&m.piece==='p')return say('19.3','После продвижения на '+s+' у тебя появилась проходная. Посмотри, какой фигурой противник может её остановить.');
  if(has('14.3'))return say('14.3','Коня на '+s+' поддерживает пешка. Прогнать его неприятельской пешкой с соседней вертикали уже не получится.');
  if(has('14.12'))return say('14.12','Ладья проникает на '+s+' в тыл соперника. Проверь, какие пешки теперь можно атаковать сбоку.');
  if(has('15.3')&&m.piece==='r')return say('15.3','Ладьи сосредоточились на одной вертикали. Найди поле, на которое передняя ладья сможет вторгнуться с поддержкой второй.');
  if(has('14.11'))return say('14.11','На вертикали '+file+' нет пешек. Прежде чем вторгаться, посмотри, может ли соперник оспорить эту линию своей ладьёй.');
  if(has('15.2'))return say('15.2','На линии '+file+' нет своей пешки. С '+s+' ладья давит на неприятельскую пешку и связывает её защитников.');
  if(has('16.1'))return say('16.1','Пешка освободила поле '+m.from+' для короля. Теперь при шахе по последней горизонтали у него может появиться путь отхода.');
  if(m.isKingsideCastle()||m.isQueensideCastle())return say('16.2','После рокировки король уходит из центра, а ладья выходит из угла. Проверь, можно ли теперь вскрыть центр.');
  if(has('19.1')&&m.piece==='k')return say('19.1','Король сам вступает в игру на '+s+'. Сравни, сколько ходов отсюда до ближайших пешек обеих сторон.');
  if(has('12.5')&&contact.length)return say('12.5','Пешка с '+s+' атакует '+contact.join(' и ')+'. После размена проверь, кому достанутся открывшиеся линии.');
  if(has('11.10'))return say('11.10','Слон вышел на большую диагональ. Следи за своей центральной пешкой, чтобы в нужный момент открыть ему дорогу.');
  if(has('11.8')&&targets.length)return say('11.8',piece+' входит в игру с нападением на '+targets[0].square+'. Если соперник потратит ход на защиту, успеешь вывести ещё одну фигуру.');
  if(has('11.6')&&c.board().flat().filter(p=>p?.color===m.color&&p.type==='r').length===2)return say('11.6','Ладьи теперь защищают друг друга. Выбирая открытую линию, оставь второй ладье возможность поддержать первую.');
  if(has('14.5')&&m.piece==='b')return say('14.5','Слон на '+s+' занимает большую диагональ. Посмотри, размен какой пешки увеличит его дальнобойность.');
  if(has('12.1'))return say('12.1','Пешка занимает '+s+' в центре. До следующего продвижения проверь, чем соперник может подорвать эту пешку.');
  if(has('11.1')&&'nb'.includes(m.piece)&&center.length)return say('11.1',piece+' покидает исходное поле и сразу влияет на центр, контролируя '+center.join(' и ')+'.');
  if(has('12.3')&&center.length)return say('12.3','Пешка с '+s+' поддерживает центр. После размена на '+center.join(' или ')+' проверь возможность ответного взятия.');
  if(has('12.2'))return say('12.2',piece+' занимает центральное поле '+s+'. Проверь, сможет ли противник прогнать эту фигуру с темпом.');
  if(has('12.4')&&contact.length)return say('12.4',piece+' с '+s+' создаёт давление на '+contact.join(' и ')+'. Сопернику придётся учитывать размен в центре.');
  return null;
}

export function strategyTask(pos){
  const {fen,phase,result:r}=pos;
  if(r.depth<11||r.best!==r.engineBest||Math.abs(r.cp)>150||r.mpv.length<3||
      chance(r.cp)-chance(r.mpv.at(-1)[1])<2)return null;
  const c=new Chess(fen),routes=[];
  if(c.inCheck()||c.isGameOver())return null;
  for(const [u,cp] of r.mpv){
    if(chance(r.cp)-chance(cp)>=2)continue;
    const m=c.move(u);c.undo();
    if(m.captured||m.promotion||/[+#]/.test(m.san))continue;
    const info=explain(fen,u,r.mpv);
    if(info)routes.push({moves:[u],cp,...info});
  }
  if(routes.length<2||routes[0].moves[0]!==r.best||new Set(routes.map(x=>x.id)).size<2)return null;
  const first=routes[0],level=({open:2,mid:5,end:4})[phase]+(routes.length===2?1:0)+(first.id==='14.3'?1:0);
  return {id:'plan-'+pos.i,source:'game',kind:'strategy',group:phase==='end'?'material':first.group,phase,fen,level,
    tags:[first.id],routes,cp:r.cp,lines:r.mpv,depth:r.depth,ply:pos.i};
}
