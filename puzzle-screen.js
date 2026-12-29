import {Chess} from './vendor/chess.js';
import {collectPuzzles,session,families} from './puzzles.js?v=3';

export function createTrainer({$,show,Chessground,evaluate,cancel,back}){
  let board,pool=[],run,revision=0,solved=new Set();
  const group=$('puzzleGroup'),feedback=$('puzzleFeedback'),promotion=$('puzzlePromotion');
  const buttons=(retry,solution,next)=>{
    $('puzzleRetry').disabled=!retry;$('puzzleShow').disabled=!solution;$('puzzleNext').disabled=!next;
  };
  function message(text='',state='idle'){feedback.textContent=text;feedback.className='puzzle-'+state;}
  function reset(){
    revision++;run?.retry();cancel();promotion.hidden=true;message();
    board?.cancelMove();board?.setAutoShapes([]);
  }
  function draw(u=null){
    const t=run.current,c=new Chess(t.fen),dests=new Map();
    if(u)c.move(u);
    else for(const m of c.moves({verbose:true})){
      if(!dests.has(m.from))dests.set(m.from,[]);
      if(!dests.get(m.from).includes(m.to))dests.get(m.from).push(m.to);
    }
    const turn=c.turn()==='w'?'white':'black';
    const id=revision;
    const config={fen:c.fen(),orientation:t.color,turnColor:turn,check:c.inCheck()?turn:false,
      lastMove:u?[u.slice(0,2),u.slice(2,4)]:undefined,premovable:{enabled:false},
      movable:{color:u?undefined:t.color,free:false,dests,events:{after:(from,to)=>{
        if(id!==revision||u||run.busy||run.result)return;
        const moves=c.moves({verbose:true}).filter(m=>m.from===from&&m.to===to);
        if(moves.length===1)return submit(moves[0].lan);
        if(!moves.length)return draw();
        promotion.replaceChildren();promotion.hidden=false;buttons(true,false,false);
        board.set({fen:t.fen,turnColor:t.color,movable:{color:undefined,dests:new Map()}});
        message('Выбери фигуру для превращения.','pending');
        for(const m of moves){
          const button=document.createElement('button');button.className='opt';
          button.textContent=({q:'Ферзь',r:'Ладья',b:'Слон',n:'Конь'})[m.promotion];
          button.onclick=()=>{if(id===revision)submit(m.lan);};promotion.append(button);
        }
      }}}};
    if(!board)board=Chessground($('puzzleBoard'),config);else board.set(config);
  }
  function progress(){
    $('puzzleCount').textContent=run.size?'Решено '+solved.size+' из '+run.size:'';
    $('puzzleBar').hidden=!run.size;$('puzzleBar').max=run.size||1;$('puzzleBar').value=solved.size;
  }
  function prompt(){
    progress();
    const t=run.current;
    $('puzzleBoard').hidden=!t;$('puzzleBoardWrap').hidden=!t;
    $('puzzleNext').textContent='Пропустить';
    if(!t){
      $('puzzlePrompt').textContent='Нет подходящих позиций. Разбери партии в профиле или выбери другую группу.';
      buttons(false,false,false);return;
    }
    $('puzzlePrompt').textContent=(t.color==='white'?'Ход белых':'Ход чёрных')+' · '+(t.defense?'Найди защиту':'Найди лучший ход');
    buttons(false,true,true);draw();
  }
  async function submit(u){
    const id=++revision;promotion.hidden=true;draw(u);
    buttons(false,false,false);message('Проверяю ход…','pending');
    try{
      const answer=await run.submit(u,evaluate);
      if(id!==revision||!answer)return;
      if(answer.status==='illegal'){prompt();return;}
      if(['alternative','best'].includes(answer.status)){solved.add(run.current);progress()}
      message(answer.san+' · '+({best:'Лучший ход',alternative:'Задача решена. Есть более сильный ход.',wrong:'Задача не решена. Попробуй ещё раз.'})[answer.status],answer.status==='wrong'?'wrong':'correct');
      $('puzzleNext').textContent=answer.status==='wrong'?'Пропустить':'Следующая задача';
      buttons(true,true,true);
    }catch{
      if(id!==revision)return;
      message('Нет оценки Stockfish. Попытка не засчитана, можно повторить ход.','pending');
      buttons(true,true,true);
    }
  }
  group.onchange=()=>{solved.clear();reset();run=session(pool,group.value);prompt();};
  $('puzzleRetry').onclick=()=>{reset();prompt();};
  $('puzzleNext').onclick=()=>{run.next();reset();prompt();};
  $('puzzleShow').onclick=()=>{
    revision++;promotion.hidden=true;board.cancelMove();
    const answer=run.reveal();draw(run.current.best);
    message(answer.cause+'. В партии — '+answer.original+(answer.punishment?', возможный ответ — '+answer.punishment:'')+'. Решение — '+answer.line.join(' ')+'.','solution');
    buttons(true,false,true);
  };
  $('leavePuzzles').onclick=()=>{
    reset();run=null;pool=[];board?.destroy();board=null;back();
  };
  return {async open(snapshot,username){
    solved.clear();reset();const id=revision;
    show('puzzleScreen');window.scrollTo(0,0);
    group.disabled=true;group.replaceChildren();buttons(false,false,false);
    $('puzzleBoard').hidden=true;$('puzzleBoardWrap').hidden=true;$('puzzlePrompt').textContent='Ищу позиции из твоих партий…';
    const tasks=await collectPuzzles(snapshot,username,()=>id===revision);
    if(!tasks||id!==revision)return;
    pool=tasks;
    for(const [k,name] of Object.entries({all:'Все группы',...families})){
      const n=k==='all'?pool.length:pool.filter(t=>t.group===k).length;
      const option=new Option(name+' ('+n+')',k);option.disabled=k!=='all'&&!n;group.add(option);
    }
    group.disabled=false;run=session(pool);prompt();
  }};
}
