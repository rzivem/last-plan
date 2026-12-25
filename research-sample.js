import {mix,userList,sources,pickGames,eligible} from './research-core.js?v=1';

export function newStudy(options){
  return {id:crypto.randomUUID(),started:Date.now(),options,checked:[],requests:0,archives:0,lists:[],
    queue:mix(options.names),pool:[],sources:sources(),pending:[],work:null,player:null};
}
export async function sample(run,games,request,save){
  const o=run.options,counts=Object.create(null),seen=new Set(),manual=o.names.length>0;
  for(const g of games){
    seen.add(g.id);
    for(const p of g.players)counts[p.name]=(counts[p.name]||0)+1;
  }
  const unused=u=>!run.checked.includes(u)&&(counts[u]||0)<o.cap;
  while(!run.pending.length){
    if(!run.player){
      run.queue=run.queue.filter(unused);
      run.pool=run.pool.filter(unused);
      if(!run.queue.length&&!run.pool.length){
        if(manual)throw Error('Архивы указанных игроков исчерпаны. Можно скачать готовую часть.');
        if(!run.sources.length)run.sources=sources();
        const path=run.sources[0],list=userList(await request(path,'Ищу игроков · '+path.split('/')[1]));
        run.sources.shift();run.lists.push(path);
        run.pool=mix(list.filter(unused)).slice(0,30);
        await save();
        continue;
      }
      const name=run.queue.length&&(!run.pool.length||Math.random()<.8)?run.queue.shift():run.pool.shift();
      run.player={name,months:null};
    }
    const p=run.player,path='player/'+p.name+'/games/';
    if(!p.months){
      const data=await request(path+'archives','Проверяю архивы · '+p.name);
      p.months=mix((data.archives||[]).map(s=>s.match(/\/(\d{4}\/\d{2})$/)?.[1]).filter(Boolean).sort().slice(-3));
      run.checked.push(p.name);
    }
    if(!p.months.length||!unusedCap(p.name)){run.player=null;await save();continue;}
    const month=p.months[0];
    const data=await request(path+month,'Ищу партии · '+p.name+' · '+month);
    const rows=data.games||[];
    run.archives++;
    p.months.shift();
    if(!manual){
      const close=[],exact=[];
      for(const g of rows){
        if(!g.rated||g.rules!=='chess')continue;
        for(const u of [g.white,g.black]){
          if(!u||u.rating<o.lo||u.rating>o.hi)continue;
          const name=u.username?.toLowerCase();
          if(name&&/^[a-z0-9_-]{2,50}$/.test(name)&&unused(name))
            (eligible(g,o)?exact:close).push(name);
        }
      }
      run.queue=[...new Set([...mix(exact),...run.queue,...mix(close)])].slice(0,80);
    }
    run.pending=pickGames(rows,o,seen,counts,o.count-games.length);
    if(!p.months.length||(!manual&&!run.pending.length&&run.queue.length))run.player=null;
    await save();
  }
  function unusedCap(name){return (counts[name]||0)<o.cap;}
}
