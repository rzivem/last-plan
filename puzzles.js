import {known,nonLosing,profitableSee} from './see-result.js';
import {Chess} from './vendor/chess.js';
import {families,family} from './priorities.js?v=5';
import {CAUSES,chance,assessPosition} from './weaknesses.js?v=8';
import {see} from './style-v4.js?v=4';
import {detectNeutral} from './neutral.js?v=5';
export {families};
const play=(c,u)=>c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
const score=x=>Number.isFinite(x)&&Math.abs(x)<=100000;
const key=fen=>fen.split(' ').slice(0,4).join(' ');
const defensive=e=>e.group==='awareness'||e.group==='king'||e.source==='reply'||
  ['giveaway','greedy','pawnLine','lostPawn','removedGuard','passedAdvance','kingEntry'].includes(e.cause);

// Replay the player's real history once per game. Keep the full FEN (including
// clocks) for play and the actual move prefix for repetition draws.
export async function collectPuzzles(snapshot,username='',active=()=>true){
  const pool=new Map(),nick=username.trim().toLowerCase();
  const priority=new Map((snapshot.weaknesses?.summary?.player?.priorities||[]).map(p=>[p.cause,p.support==='persistent'?3:2]));
  let last=performance.now();
  for(const [index,g] of snapshot.games.entries()){
    if(!active())return null;
    const r=snapshot.weaknesses?.results[index],a=g.analysis;
    if(!a||!r?.errors.length||r.gameId!==(g.id??null)||r.color!==g.color||
      (nick&&g.source==='chesscom'&&g.nick?.toLowerCase()!==nick))continue;
    const c=new Chess(),errors=new Map(r.errors.map(e=>[e.ply,e]));
    for(let i=0;i<g.moves.length;i++){
      const e=errors.get(i),group=e&&family(e),fen=c.fen();
      if(e&&c.isGameOver())break;
      if(e&&e.detectorV8?.confidence!=='probable'&&Object.hasOwn(families,group)&&Object.hasOwn(CAUSES,e.cause)&&
        (c.turn()==='w'?'white':'black')===g.color&&e.played===g.moves[i]&&e.best!==e.played&&
        (!e.position||key(fen)===e.position)&&a.best[i]===e.best&&a.mpv[i]?.[0]?.[0]===e.best){
        const moves=c.moves({verbose:true}),lines=a.mpv[i],cp=a.whiteCp[i]*(i%2?-1:1);
        if(moves.length>1&&moves.some(m=>m.lan===e.best)&&moves.some(m=>m.lan===e.played)&&score(cp)&&lines[0][1]===cp){
          const id=key(fen),weight=(e.realization?.practicalWeight??e.weight)*(priority.get(e.cause)||1);
          const task={id,gameId:g.id,index,ply:i,fen,color:g.color,group,cause:e.cause,defense:defensive(e),
            played:e.played,best:e.best,reply:e.reply,loss:e.loss,weight,cp,lines,pv:a.pv?.[i],prefix:g.moves.slice(0,i)};
          if(!pool.has(id)||pool.get(id).weight<weight)pool.set(id,task);
        }
      }
      try{play(c,g.moves[i]);}catch{break;}
      if(performance.now()-last>14){
        await new Promise(resolve=>setTimeout(resolve,0));last=performance.now();
        if(!active())return null;
      }
    }
  }
  return [...pool.values()];
}

export function solution(task){
  const board=new Chess(task.fen),line=[];
  const pv=task.pv?.[0]===task.best?task.pv:[task.best];
  for(const u of pv.slice(0,7)){
    try{line.push(play(board,u).san);}catch{break;}
    if(board.isGameOver())break;
  }
  const actual=new Chess(task.fen),original=play(actual,task.played).san;
  const punishment=task.defense&&task.reply?actual.moves({verbose:true}).find(m=>m.lan===task.reply)?.san:null;
  return {line,cause:CAUSES[task.cause][1],original,punishment};
}

// A reply may be legal in both positions and cease to win material.
function stillExposed(t,c){
  if(!t.reply)return false;
  const reply=c.moves({verbose:true}).find(m=>m.lan===t.reply);
  if(!reply)return false;
  if(reply.san.endsWith('#'))return true;
  const patterns={fork:/^1\.([1-9]|1[0-5])$/,pin:/^1\.2[34]$/,skewer:/^1\.3[4-7]$/,discovery:/^1\.(40|41|42|44|47)$/};
  const material=['ignoredThreat','hanging','removedGuard','lostPawn'].includes(t.cause)&&reply.captured;
  if(!patterns[t.cause]&&!material)return false;
  const net=see(c.fen(),reply.lan);
  if(!known(net))return null;
  if(patterns[t.cause]&&nonLosing(net)){
    return detectNeutral(c.fen(),reply.lan,{ply:t.ply+1}).some(x=>patterns[t.cause].test(x.id));
  }
  return !!material&&profitableSee(net);
}
export async function judge(task,u,evaluate){
  const c=new Chess(task.fen),move=c.moves({verbose:true}).find(m=>m.lan===u);
  if(!move)return {status:'illegal'};
  play(c,u);
  if(c.isCheckmate()||u===task.best)return {status:'best',san:move.san};
  if(u===task.played)return {status:'wrong',san:move.san,loss:task.loss};
  const history=new Chess();
  for(const m of task.prefix||[])play(history,m);
  const contextual=history.fen()===task.fen;
  if(contextual)play(history,u);
  const draw=c.isDraw()||(contextual&&history.isThreefoldRepetition());
  const saved=task.lines.find(x=>x[0]===u);
  let value=draw?0:saved?.[1],reply=null,pv=null;
  // Search from the opponent's perspective for unlisted moves and for
  // defenses which need a fresh tactical check. Never infer a zero score.
  if(!draw&&(!score(value)||task.defense&&chance(task.cp)-chance(value)>=2)){
    const result=await evaluate(c.fen());
    if(!score(result?.cp)||!c.moves({verbose:true}).some(m=>m.lan===result.best))throw Error('Нет оценки ответа соперника');
    reply=result.best;pv=result.pv;
    if(!score(value))value=-result.cp;
    else value=Math.min(value,-result.cp);
  }
  const loss=Math.max(0,chance(task.cp)-chance(value));
  let accepted=loss<2;
  if(task.cause==='missedMate'||task.cause==='missedForcedMate'&&value<90000)accepted=false;
  if(task.defense&&!draw){
    const exposed=stillExposed(task,c);
    const danger=exposed===true||value<=-90000||c.moves({verbose:true}).some(m=>m.san.endsWith('#'));
    if(danger)accepted=false;
    else if(exposed===null)throw Error('Не удалось проверить размен в защите');
    else if(!accepted&&loss<task.loss&&reply){
      // A modest positional concession can solve a defense. Reject another
      // concrete error identified in the candidate's own continuation.
      const prior=contextual?history.history({verbose:true}):[];
      const report=assessPosition({fen:task.fen,played:u,best:task.best,reply,cp:task.cp,after:value,
        lines:task.lines.map(x=>x[0]===u?[u,value]:x),ply:task.ply,bestLine:task.pv,replyLine:pv,
        previous:prior.at(-2),twoBack:prior.at(-3)});
      const replacement=report?.group==='awareness'||report?.group==='king'||
        ['lostPawn','giveaway','greedy','pawnLine','stalemate','lostSequence'].includes(report?.cause);
      accepted=!!report&&!replacement&&!report.critical&&report.cause!==task.cause&&
        (loss<=5||value>=-50||task.cp<-50&&value>=task.cp-100);
    }
  }
  return {status:accepted?'alternative':'wrong',loss,san:move.san,reply};
}

export function session(pool,group='all',random=Math.random){
  const items=pool.filter(x=>group==='all'||x.group===group);
  let queue=[],current=null,solved=false,result=null,token=0,busy=false;
  function next(){
    if(busy||!items.length)return null;
    if(current&&!solved)queue.push(current);
    if(!queue.length){
      // Weighted random permutation without replacement, biased toward
      // repeated practical errors. Every item appears in each complete pass.
      queue=items.map(x=>({x,k:-Math.log(1-random())/Math.sqrt(Math.max(.1,x.weight))}))
        .sort((a,b)=>a.k-b.k).map(o=>o.x);
    }
    if(queue.length>1&&queue[0]===current)queue.push(queue.shift());
    current=queue.shift();solved=false;retry();return current;
  }
  function retry(){token++;busy=false;result=null;return current;}
  function reveal(){if(!current)return null;retry();return result={status:'shown',...solution(current)};}
  async function submit(u,evaluate){
    if(!current||result||busy)return null;
    busy=true;const id=++token;
    try{
      const answer=await judge(current,u,evaluate);
      if(id!==token)return null;
      if(answer.status!=='illegal')result=answer;
      if(['best','alternative'].includes(answer.status))solved=true;
      return answer;
    }finally{if(id===token)busy=false;}
  }
  next();
  return {next,retry,reveal,submit,get current(){return current;},get busy(){return busy;},
    get result(){return result;},get size(){return items.length;}};
}

