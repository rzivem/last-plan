const paths={
 undo:'M9 4 3 10l6 6M4 10h10a7 7 0 0 1 7 7v2',
 person:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2Z',
 horse:'M5 21h15C18 16 24 6 12 4L9 2v4L3 13l3 3 6-4C12 16 6 16 5 21ZM10 9h.4',
 board:'M3 3h18v18H3zM9 3v18m6-18v18M3 9h18M3 15h18M5 5h2v2H5zm12 0h2v2h-2zm-6 6h2v2h-2zm-6 6h2v2H5zm12 0h2v2h-2z',
 target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v6m0 10v6M1 12h6m10 0h6M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 book:'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15',
 settings:'M9 3l1-2h4l1 2 2 1 2-.3 2 3.5-1.5 2v5.6l1.5 2-2 3.5-2-.3-2 1-1 2h-4l-1-2-2-1-2 .3-2-3.5 1.5-2V9.2l-1.5-2 2-3.5 2 .3Z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 share:'M12 15V2m-5 5 5-5 5 5M5 10H3v11h18V10h-2',
 refresh:'M20 9a8 8 0 1 0 0 6M20 4v5h-5',filter:'M2 4h20l-8 9v6l-4 2v-8Z',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 close:'M5 5l14 14M5 19 19 5',star:'M12 2l3 7 7 .5-5.5 5 1.5 7-6-4-6 4 1.5-7L2 9.5 9 9Z',
 first:'M5 4v16M18 5l-8 7 8 7',last:'M19 4v16M6 5l8 7-8 7',back:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
 play:'M6 3l14 9-14 9Z',pause:'M8 4v16m8-16v16',more:'M4 12h1m6 0h1m6 0h1',
 expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 king:'M12 2v7M9 5h6M6 17 3 11q0-5 9-1 9-4 9 1l-3 6ZM6 20h12',
 network:'M12 2l9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5M12 12v10M3 17l9-15 9 15Z',
 trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
 bolt:'M14 2 4 14h7l-1 8 10-12h-7Z',flag:'M5 22V3q5-2 9 0t6 0v11q-3 2-7 0t-8 0'
};
export const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
const $=id=>document.getElementById(id);
export function initIcons(){
  document.querySelectorAll('[data-icon]').forEach(n=>n.insertAdjacentHTML('afterbegin',icon(n.dataset.icon)));
}
const axes=['aggr','risk','press','simpl','greed','stub'];
// Paths in a common 32-unit circle keep the marks consistent across iOS and desktop.
const bang='M-2.65 5h5.3L2 20h-4ZM-2.45 22h4.9v5h-4.9Z';
const question='M-6 11C-6 2 6 3 6 10c0 4-4 5-4 8v2h-4v-2c0-5 3.8-5.3 3.8-8a1.8 1.8 0 0 0-3.6.9ZM-2.3 22h4.6v5h-4.6Z';
const mark=(d,x)=>'<path d="'+d+'" transform="translate('+x+' 0)"/>';
const badges={
  brilliant:mark(bang,11.8)+mark(bang,20.2),great:mark(bang,16),
  best:mark('M16 4 19.5 12 28 12.6 21.5 18.5 23.5 27 16 22.4 8.5 27 10.5 18.5 4 12.6 12.5 12Z',0),
  excellent:mark('M5 14h4v11H5Zm5 0c3-2 5-5 6-9 4 0 4 3 2 8h7q3 0 2 3l-2 8q-.5 2-3 2h-7l-5-2Z',0),
  good:mark('M4 17l3.8-3.8 5 5L24 7l4 4-15.2 15Z',0),
  book:mark('M5 7q6-1 10 2v17q-4-3-10-2ZM27 7q-6-1-10 2v17q4-3 10-2Z',0),
  inaccuracy:mark(question,12)+mark(bang,23),mistake:mark(question,16),
  miss:mark('M5 9l4-4 7 7 7-7 4 4-7 7 7 7-4 4-7-7-7 7-4-4 7-7Z',0),
  blunder:mark(question,9.5)+mark(question,22.5),
  forced:mark('M5 14h14l-5-5 3-3 10 10-10 10-3-3 5-5H5Z',0)
};
export function gradeIcon(k){
  if(!Object.hasOwn(badges,k))return '';
  return '<svg class="gradeIcon" viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">'+badges[k]+'</svg>';
}
let chartId=0;
export function radar(st,compare){
  const labels=['Агрессия','Риск','Давление','Упрощение','Материал','Упорство'];
  const point=(i,r)=>[170+Math.sin(i*Math.PI/3)*r,112-Math.cos(i*Math.PI/3)*r].map(Math.round);
  const polygon=r=>axes.map((_,i)=>point(i,r)).join(' ');
  const points=values=>axes.flatMap((k,i)=>Number.isFinite(values[k])?[point(i,8.5*values[k])]:[]);
  const primary=points(st),other=compare?points(compare):[];
  function trace(pts,secondary){
    const tag=pts.length===2?'polyline':'polygon';
    return '<g class="'+(secondary?'compare':'mainTrace')+'">'+
      (pts.length>=2?'<'+tag+' points="'+pts.join(' ')+'"/>':'')+
      pts.map(p=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="3"/>').join('')+'</g>';
  }
  // An explicit intersection keeps the common area darker on every accent.
  const id='sharedStyle'+(++chartId);
  const overlap=primary.length>=3&&other.length>=3?
    '<defs><clipPath id="'+id+'"><polygon points="'+primary.join(' ')+'"/></clipPath></defs>'+
    '<g clip-path="url(#'+id+')" class="sharedArea"><polygon points="'+other.join(' ')+'"/></g>':'';
  return '<svg class="radar" viewBox="0 0 340 224" role="img" aria-label="'+labels.map((l,i)=>l+' '+(st[axes[i]]??'нет данных')).join(', ')+'">'+
    [17,34,51,68,85].map(r=>'<polygon points="'+polygon(r)+'"/>').join('')+
    labels.map((l,i)=>{const [x,y]=point(i,85),[a,b]=point(i,101);
      return '<path d="M170 112L'+x+' '+y+'"/><text x="'+a+'" y="'+(b+5)+'" text-anchor="'+(a<170?'end':a>170?'start':'middle')+'">'+l+(st[axes[i]]==null?' —':'')+'</text>'}).join('')+
    trace(primary,false)+(compare?trace(other,true):'')+overlap+'</svg>';
}
const faces={
 tal:[85,243,'Михаил Таль','Атака и риск'],karpov:[237,243,'Анатолий Карпов','Позиционное давление'],
 capablanca:[389,243,'Хосе Рауль Капабланка','Техника и упрощение'],carlsen:[541,243,'Магнус Карлсен','Давление и упорство'],
 korchnoi:[85,798,'Виктор Корчной','Материал и защита'],plain:[0,0,'Maia','Нейросеть на партиях людей']
};
// Render only the selected portrait from the approved design sheet.
export function face(k){
  const [x,y]=faces[k]||[0,0];
  return x?'<span class="face" style="background-position:'+100*(x-64)/1126+'% '+100*(y-64)/1126+'%"></span>':'<span class="face maia">'+icon('network')+'</span>';
}
export function catalog(bots,cfg,save,botOpp,clocks,start){
  const sheet=$('botSheet'),level=$('level');
  let chosen,mode='all';
  cfg.favorites??=[];cfg.recent??=[];
  function render(){
    const term=$('botSearch').value.toLowerCase().trim(),trait=$('botFilter').value;
    const visible=bots.filter(b=>(mode==='all'||(mode==='fav'?cfg.favorites:cfg.recent).includes(b.k))&&
      (!trait||b.st[trait]>=7)&&[b.name,faces[b.k]?.[2],b.title].join(' ').toLowerCase().includes(term));
    if(mode==='recent')visible.sort((a,b)=>cfg.recent.indexOf(a.k)-cfg.recent.indexOf(b.k));
    $('bots').innerHTML=visible.map(b=>'<button data-k="'+b.k+'" class="'+(b.list.some(o=>o.id===cfg.opp)?'picked':'')+'">'+face(b.k)+'<span>'+b.name+'</span></button>').join('')||'<p class="note">Здесь пока нет ботов.</p>';
  }
  for(const [id,panel] of [['findBot','botSearch'],['sortBot','botFilter']]){
    const input=$(panel);$(id).onclick=()=>{input.hidden=!input.hidden;if(!input.hidden)input.focus();else{input.value='';render()}};
    input.oninput=render;input.onchange=render;
  }
  $('botModes').onclick=e=>{
    if(!e.target.dataset.mode)return;
    mode=e.target.dataset.mode;
    for(const n of $('botModes').children)n.classList.toggle('chosen',n===e.target);
    render();
  };
  function choose(){
    const o=chosen.list[+level.value];
    cfg.opp=cfg.lvl[chosen.k]=o.id;
    $('levelText').textContent=o.elo;save();render();
  }
  $('bots').onclick=e=>{
    const button=e.target.closest('[data-k]');if(!button)return;
    chosen=bots.find(b=>b.k===button.dataset.k);
    const b=chosen,l=b.list;
    $('portrait').innerHTML=face(b.k);
    $('botName').textContent=faces[b.k]?.[2]||b.name;$('botTitle').textContent=faces[b.k]?.[3]||b.title;
    $('botChart').innerHTML=radar(b.st);
    level.max=l.length-1;level.value=l.indexOf(botOpp(b));choose();
    $('bounds').innerHTML='<span>'+l[0].elo+'</span><span>'+l.at(-1).elo+'</span>';
    $('favBot').setAttribute('aria-pressed',cfg.favorites.includes(b.k));
    sheet.showModal();sheet.scrollTop=0;
  };
  level.oninput=choose;
  $('favBot').onclick=()=>{
    const k=chosen.k;
    cfg.favorites=cfg.favorites.includes(k)?cfg.favorites.filter(x=>x!==k):cfg.favorites.concat(k);
    $('favBot').setAttribute('aria-pressed',cfg.favorites.includes(k));save();render();
  };
  $('closeBot').onclick=()=>sheet.close();
  sheet.onclick=e=>{if(e.target===sheet&&e.clientY<sheet.getBoundingClientRect().top)sheet.close()};
  $('grip').onpointerdown=e=>{
    const handle=e.currentTarget,top=e.clientY;handle.setPointerCapture(e.pointerId);
    handle.onpointerup=x=>{if(x.clientY-top>35)sheet.close()};
  };
  for(const c of clocks)$('clocks').add(new Option(c.label+' · '+c.kind,c.label));
  for(const [id,k] of [['clocks','clock'],['colors','color']]){
    $(id).value=cfg[k];$(id).onchange=()=>{cfg[k]=$(id).value;save()};
  }
  $('start').onclick=()=>{
    cfg.recent=[chosen.k,...cfg.recent.filter(x=>x!==chosen.k)].slice(0,12);
    save();render();sheet.close();start();
  };
  render();
}
const palette=[['Зелёный','#93bd68'],['Бирюзовый','#52bdb5'],['Светло-серый','#bfc5cc'],['Фиолетовый','#b497ea'],['Жёлтый','#e5c35b'],['Коричневый','#bc906b']];
export function preferences(cfg,save,ratings,refresh){
  const blocks={numbers:'Статистика',styleBlock:'Стиль игры',playerWeaknesses:'Слабые стороны',playerOpenings:'Дебюты',playerEndgames:'Эндшпили',repProgress:'Репертуар'};
  const prefs=cfg.ui??={};
  const order=[...new Set([...(prefs.order||[]),...Object.keys(blocks)])].filter(k=>Object.hasOwn(blocks,k));
  prefs.order=order;
  const toggles={rapid:'Рапид',blitz:'Блиц',bullet:'Пуля',daily:'По переписке',delta:'Изменение рейтинга',totals:'Количество партий',results:'Результаты',rate:'Процент побед',mean:'Средняя точность',length:'Длина партии',trend:'График точности',ratingTrend:'Динамика рейтинга',chart:'Диаграмма стиля',nearest:'Похожий бот',opp:'Сравнение с соперниками',maia:'Сравнение с Maia',priorities:'Приоритеты тренировок'};
  for(const k of Object.keys(toggles))prefs[k]??=!['daily','ratingTrend'].includes(k);
  function paint(){
    document.documentElement.style.setProperty('--accent',(palette[prefs.accent]||palette[0])[1]);
    $('accents').innerHTML=palette.map(([name,color],i)=>'<button style="--swatch:'+color+'" aria-label="'+name+'" title="'+name+'" aria-pressed="'+(i===(prefs.accent||0))+'"></button>').join('');
  }
  $('accents').onclick=e=>{if(e.target.tagName==='BUTTON'){prefs.accent=[...$('accents').children].indexOf(e.target);paint();save()}};
  paint();
  function arrange(){
    for(const id of order){
      const n=$(id),state=prefs[id]??(['numbers','styleBlock'].includes(id)?'open':id==='repProgress'?'off':'shut');
      n.hidden=state==='off';n.open=state==='open';$('blocks').append(n);
    }
    $('layout').innerHTML='<h2>Порядок разделов</h2>'+order.map((id,i)=>
      '<div class="order" draggable="true" data-id="'+id+'"><span>'+blocks[id]+'</span><select aria-label="'+blocks[id]+'">'+
      [['open','Открыт'],['shut','Свёрнут'],['off','Скрыт']].map(([value,label])=>'<option value="'+value+'" '+(($(id).hidden?'off':$(id).open?'open':'shut')===value?'selected':'')+'>'+label+'</option>').join('')+'</select>'+
      '<button data-shift="-1" aria-label="Выше" '+(!i?'disabled':'')+'>↑</button><button data-shift="1" aria-label="Ниже" '+(i===order.length-1?'disabled':'')+'>↓</button></div>').join('')+
      '<h2>Рейтинги и показатели</h2>'+Object.entries(toggles).map(([id,title])=>'<label class="toggle"><span>'+title+'</span><input type="checkbox" data-flag="'+id+'" '+(prefs[id]?'checked':'')+'><i></i></label>').join('');
  }
  function shift(from,to){
    if(from<0||to<0||to>=order.length)return;
    order.splice(to,0,order.splice(from,1)[0]);arrange();save();
  }
  let drag;
  $('layout').ondragstart=e=>{drag=e.target.closest('.order')?.dataset.id;e.dataTransfer.setData('text/plain',drag||'')};
  $('layout').ondragover=e=>{if(drag)e.preventDefault()};
  $('layout').ondrop=e=>{e.preventDefault();shift(order.indexOf(drag),order.indexOf(e.target.closest('.order')?.dataset.id));drag=null};
  $('layout').onclick=e=>{
    if(e.target.dataset.shift){const i=order.indexOf(e.target.closest('.order').dataset.id);shift(i,i+Number(e.target.dataset.shift))}
  };
  $('layout').onchange=e=>{
    const f=e.target.dataset.flag;
    if(f)prefs[f]=e.target.checked;
    else{prefs[e.target.closest('.order').dataset.id]=e.target.value;arrange()}
    save();ratings();refresh();
  };
  arrange();
  for(const [id,title] of [['bestArrows','Стрелка лучшего хода'],['events','Все отметки на графике'],['comments','Комментарии над доской']]){
    prefs[id]??=id!=='events';
    const label=document.createElement('label');label.className='toggle';
    label.innerHTML='<span>'+title+'</span><input type="checkbox"><i></i>';
    const input=label.querySelector('input');input.checked=prefs[id];input.onchange=()=>{prefs[id]=input.checked;save()};
    $('reviewPrefs').append(label);
  }
  const input=$('photoFile'),choice=$('photoMode');
  choice.value=prefs.photo||'auto';input.hidden=choice.value!=='local';
  choice.onchange=()=>{prefs.photo=choice.value;input.hidden=choice.value!=='local';if(!input.hidden)input.click();save();identity(cfg)};
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    try{
      const img=await createImageBitmap(file),size=Math.min(img.width,img.height);
      const canvas=document.createElement('canvas');canvas.width=canvas.height=240;
      canvas.getContext('2d').drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,0,0,240,240);
      img.close();localStorage.setItem('lp-avatar',canvas.toDataURL('image/jpeg',.9));identity(cfg);
    }catch{alert('Не удалось сохранить изображение. Выбери другое фото.')}
  };
}
export function identity(cfg){
  $('displayName').textContent=cfg.nick;
  $('editAccount').textContent=cfg.ccNick?'@'+cfg.ccNick:'Подключить Chess.com';
  avatarInto($('avatar'),cfg);
}
export function avatarInto(n,cfg){
  const p=cfg.ui?.photo;
  n.innerHTML=icon('king');
  const src=p==='local'?localStorage.getItem('lp-avatar'):p!=='king'&&cfg.avatar?.nick===cfg.ccNick?cfg.avatar.src:null;
  if(!src)return;
  const img=new Image();img.alt='';img.referrerPolicy='no-referrer';
  img.onerror=()=>{if(img.parentNode===n)n.innerHTML=icon('king')};
  n.replaceChildren(img);img.src=src;
}
export function rememberRating(cfg,snap){
  const history=cfg.trends??={};
  if(history.nick!==cfg.ccNick){cfg.trends={nick:cfg.ccNick};return rememberRating(cfg,snap)}
  for(const [k,v] of Object.entries(snap.ratings)){
    const list=history[k]??=[];
    if(Number.isFinite(v.rating)&&list.at(-1)!==v.rating)list.push(v.rating);
    if(list.length>60)list.shift();
  }
}
function trend(values,title){
  if(values.length<2)return '';
  const low=Math.min(...values),range=Math.max(1,Math.max(...values)-low);
  return '<div class="miniTrend">'+title+' · '+values.length+'<svg viewBox="0 0 300 48" preserveAspectRatio="none"><polyline fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke" points="'+values.map((v,i)=>[300*i/(values.length-1),42-36*(v-low)/range]).join(' ')+'"/></svg></div>';
}
export function statistics(cfg,list,counts,accuracy,length){
  const p=cfg.ui,parts=[counts.wins,counts.draws,counts.losses],n=counts.finished;
  $('stats').hidden=!p.totals;
  $('unfinishedNote').hidden=!p.totals;
  const bar=p.results&&n?'<div class="resultBar">'+parts.map((v,i)=>'<i style="width:'+100*v/n+'%">'+(v/n>.11?Math.round(v/n*100)+'%':'')+'</i>').join('')+'</div>':'';
  const values=list.map(g=>g.analysis?.acc?.[g.color[0]]).filter(Number.isFinite).slice(0,30).reverse();
  $('extraStats').innerHTML=bar+[[p.rate,'Победы',counts.winRatePercent?.toFixed(1), '%'],[p.mean,'Средняя точность',accuracy.meanPercent?.toFixed(1),'%'],[p.length,'Средняя длина',length.meanMoves?.toFixed(1),' ход.']]
    .map(([enabled,name,v,suffix])=>enabled?'<div class="numline">'+name+'<b>'+(v?v+suffix:'—')+'</b></div>':'').join('')+
    (p.trend?trend(values,'Точность по партиям'):'')+
    (p.ratingTrend&&cfg.trends?.nick===cfg.ccNick?['rapid','blitz','bullet','daily'].map((k,i)=>p[k]?trend(cfg.trends[k]||[],['Рапид','Блиц','Пуля','По переписке'][i]):'').join(''):'');
}
export function historyView(Chess,resultOf){
  const inputs=$('filters');
  inputs.innerHTML=[['Любой цвет','Белые','Чёрные'],['Все результаты','Победа','Ничья','Поражение','Не завершена'],['Все источники','Chess.com','PGN','Боты'],['Все партии','Разобранные','Без разбора'],['Любая точность','До 70%','70–85%','От 85%'],['Всё время','Неделя','Месяц','Год'],['Все контроли']].map(labels=>'<select aria-label="'+labels[0]+'">'+labels.map(l=>'<option>'+l+'</option>').join('')+'</select>').join('')+'<button class="opt">Сбросить</button>';
  const fields=[...inputs.querySelectorAll('select')];let list=[],labels=[];
  function filter(){
    const [side,res,src,analysis,accuracy,period,clock]=fields.map(n=>n.selectedIndex);
    const q=$('searchGames').value.trim().toLowerCase();
    let count=0;
    for(const row of $('historyList').querySelectorAll('.hrow')){
      const i=+row.dataset.i,g=list[i];if(!g)continue;
      const acc=g.analysis?.acc?.[g.color[0]];
      row.hidden=!!((side&&g.color!==['','white','black'][side])||
        (res&&resultOf(g)!==['','win','draw','loss','unfinished'][res])||
        (src&&src!==(g.source==='chesscom'?1:g.source==='pgn'?2:3))||
        (analysis&&!!g.analysis!==(analysis===1))||
        (accuracy&&(!Number.isFinite(acc)||accuracy!==(acc<70?1:acc<85?2:3)))||
        (period&&Date.now()-g.date>[0,7,30,365][period]*86400000)||(clock&&g.clock!==fields[6].value)||
        (q&&!(String(g.opp?.name)+' '+(labels[i]?.label||'')+' '+(labels[i]?.name||'')+' '+(labels[i]?.eco||'')).toLowerCase().includes(q)));
      if(!row.hidden)count++;
    }
    $('noMatches').hidden=count>0||!list.length;
  }
  $('filterHistory').onclick=()=>inputs.hidden=!inputs.hidden;
  inputs.onchange=filter;$('searchGames').oninput=filter;
  inputs.querySelector('button').onclick=()=>{fields.forEach(n=>n.selectedIndex=0);$('searchGames').value='';filter()};
  function preview(node){
    const g=list[+node.dataset.i];
    if(!g||node.childElementCount)return;
    try{
      const a=g.analysis,idx=a?.accM?.reduce((worst,v,i)=>v<a.accM[worst]?i:worst,0);
      let fen=a?.fens?.[idx];
      if(!fen){const c=new Chess();for(const u of g.moves.slice(0,idx??g.moves.length))c.move(u);fen=c.fen()}
      miniature(node,fen,g.color);
    }catch{}
  }
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(es=>{
    for(const e of es)if(e.target.isConnected){
      if(e.isIntersecting)preview(e.target);else e.target.replaceChildren();
    }
  },{rootMargin:'180px'}):null;
  return (games,openings)=>{
    list=games;labels=openings?.gameOpenings||[];
    const clock=fields[6],previous=clock.value;clock.length=1;
    for(const value of [...new Set(list.map(g=>g.clock).filter(Boolean))])clock.add(new Option(value,value));
    clock.value=previous;if(clock.selectedIndex<0)clock.selectedIndex=0;
    observer?.disconnect();
    for(const r of $('historyList').querySelectorAll('.hrow')){
      const i=+r.dataset.i;
      let box=r.querySelector('.miniBoard');
      if(!box){box=document.createElement('div');box.dataset.i=i;box.className='miniBoard';r.prepend(box)}
      observer?.observe(box);
      const info=r.querySelector('.l');
      if(labels[i]&&!info.querySelector('.family')){
        const t=document.createElement('small');t.className='family';t.textContent=labels[i].label;info.append(t);
      }
    }
    filter();
  };
}
export function miniature(node,fen,color='white'){
  const c=document.createElement('canvas');c.width=c.height=160;
  const ctx=c.getContext('2d');ctx.font='19px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  const squares=fen.split(' ')[0].replaceAll('/','').replace(/[1-8]/g,x=>' '.repeat(+x));
  for(let i=0;i<64;i++){
    const x=i%8,y=i>>3,p=squares[color==='black'?63-i:i];
    ctx.fillStyle=(x+y)%2?'#818978':'#dedcca';ctx.fillRect(20*x,20*y,20,20);
    const j='kqrbnp'.indexOf(p.toLowerCase());
    if(j<0)continue;
    ctx.fillStyle=p===p.toLowerCase()?'#161819':'#fff';
    const glyph='♚♛♜♝♞♟'[j]+'\uFE0E';
    ctx.strokeStyle='#202326';ctx.lineWidth=1.4;
    ctx.strokeText(glyph,x*20+10,y*20+11);ctx.fillText(glyph,x*20+10,y*20+11);
  }
  node.replaceChildren(c);
}
