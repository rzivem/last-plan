import {Chess} from '../vendor/chess.js';
import diagrams from './diagrams.json' with {type:'json'};
const books=[];
function add(code,phase,level,group,tag,...lines){
 const fen=diagrams[code],kind=typeof lines[0]==='string'?'tactic':'strategy';
 const routes=lines.map(entry=>{
  const [line,note]=Array.isArray(entry)?entry:[entry];
  const c=new Chess(fen),moves=line.split(' ').map(s=>c.move(s).lan);
  if(!(moves.length%2))throw Error(code);
  return {moves,note};
 });
 books.push({id:'book-'+code,source:'book',kind,group,phase,level,fen,tags:[tag],routes});
}
add('C11','mid',3,'tactics','sacrifice','Qxh7+ Kxh7 Rh3+ Kg8 Rh8#');
add('L33','mid',4,'tactics','sacrifice','Qxh7+ Kxh7 Rh3+ Kg8 Rh8#','Qxh7+ Kxh7 Rh3+ Qh4 Rxh4+ Kg8 Rh8#');
add('C13','mid',4,'tactics','clearance','Nf6+ gxf6 Qg3+ Kh8 Bxf6#','Nf6+ gxf6 Qg3+ Qg4 Qxg4+ Kh8 Bxf6#');
add('C14','mid',6,'tactics','clearance','Bxd7 Qxd7 Nf6+ gxf6 Rg3+ Kh8 Bxf6#','Bxd7 Rxe4 Bxc8 Rxe3 Qxe3');
add('C15','mid',6,'tactics','sacrifice','Bxh7+ Kxh7 Qh5+ Kg8 Ng5 Qe4 Nxe4','Bxh7+ Kh8 Qh5 g6 Qh6');
add('L20','open',4,'tactics','fork','Nd5 Qg6 Nxc7+ Kd8 Nxa8');
add('L23','open',2,'tactics','fork','Qh4+ g3 Qxe4+ Qe2 Qxh1','Qh4+ Ke2 Qxe4#');
add('L79','end',7,'tactics','underPromotion','g8=N b5 Ne7 Kxb4 Nc6#');
add('L9b','end',1,'material','mateIn2','Kc5 Ka5 Qa7#','Kc5 Ka5 Qb5#');
add('C17','open',2,'position','development',
 ['Bb5','Слон давит на коня c6, который защищает e5. Теперь можно готовить рокировку.'],
 ['d4','Пешка сразу оспаривает e5. После размена на d4 конь f3 может вернуться в центр со взятием.']);
add('C18','open',2,'position','center',
 ['d4 exd4 Nxd4','Размен центральных пешек освободил диагональ слона c1. Конь на d4 смотрит на c6 и e6.'],
 ['Nc3 Nf6 d4','Конь c3 заранее защитил e4. Поэтому после нападения на эту пешку есть время для удара в центре.']);
add('L53','mid',4,'position','openFile',
 ['Rfd1','Ладья f1 занимает открытую линию напротив слона d7. Ладья a1 пока защищает a2.'],
 ['Rad1','Ладья из угла попадает на открытую вертикаль d. Вторая ладья остаётся на линии f.']);
add('L61','mid',5,'material','trade',
 ['Nxd6 cxd6 Rad1 Qf6 c4','Размен вынудил пешку уйти с вертикали c. Ладья давит на d6, а пешка c4 отнимает поле d5.'],
 ['Nxd6 cxd6 Rad1 Qf6 Qc4','Ферзь с c4 контролирует d5. Ладья d1 затрудняет продвижение пешки d6.']);
add('L16','end',6,'material','kingActivity',
 ['Kd3 Kd5 Ke3 Ke5 b4','Короли встретились на линии e. Ход крайней из белых пешек передаёт очередь хода чёрным.'],
 ['Kc3','Король остаётся рядом с пешкой b3 и контролирует d4. Сравни пути обоих королей к ферзевому флангу.'],
 ['f4','Пешка отнимает у короля поля e5 и g5. Теперь важно успеть подвести своего короля.']);
add('L9','end',1,'material','kingActivity',
 ['Qf5 Kc6 Qe5 Kd7 Kc4','Ферзь ограничил короля по пятой горизонтали. Белый король подходит, чтобы поддержать ферзя при мате.'],
 ['Kd4','Король берёт под контроль пятую горизонталь от c5 до e5. Дальше ферзь сможет теснить соперника с поддержкой.']);
add('C24','end',5,'material','breakthrough',
 ['b6 axb6 c6 bxc6 a6','Пешки b и c отвлекли обе пешки, способные задержать пешку a. Теперь путь по линии a свободен.'],
 ['b6 cxb6 a6 bxa6 c6','Пешка a отвлекла последнего защитника поля c6. Проходная по линии c идёт в ферзи.']);
for(const t of books){
 if(t.id==='book-L79')t.mateIn=3;
 if(t.id==='book-L9b')t.mateIn=2;
 if(t.id==='book-C14')t.routes[0].note='Отвлечение ферзя на d7 позволяет вскрыть диагональ b2–h8. Шах ладьёй по линии g загоняет короля на эту диагональ.';
 if(t.id==='book-L79')t.routes[0].note='С g8 конь за два хода попадает на c6. При взятии коня b4 чёрный король сам попадает под решающий шах.';
}
export default books;
