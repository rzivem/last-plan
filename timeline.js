import {icon} from './interface.js?v=6.2';
const colors={blunder:'#d44441',mistake:'#f39243',miss:'#bb4057',inaccuracy:'#e9be44',great:'#5e9bda',brilliant:'#32c6b3'};
const errors=['inaccuracy','mistake','blunder','miss'];
export const graphY=(value,pawns=false)=>pawns?50-Math.max(-50,Math.min(50,value/20)):100-value;
export const graphPly=(ratio,n)=>Math.max(0,Math.min(n,Math.round(ratio*n)));
export const eventsAt=(rv,all)=>all?rv.a.cls.flatMap((k,i)=>colors[k]?[i+1]:[]):rv.key.map(i=>i+1);
const score=x=>Math.abs(x)>=90000?(x<0?'−':'')+'М'+Math.round((100000-Math.abs(x))/100):(x>0?'+':'')+(x/100).toFixed(2);
export function timeline($,goto,classes){
  const graph=$('rvGraph'),play=$('autoPlay');
  const filter=document.createElement('select');filter.setAttribute('aria-label','Отметки на графике');
  filter.add(new Option('Все категории',''));
  for(const k of Object.keys(colors))filter.add(new Option(classes[k].name,k));
  filter.onchange=()=>draw();$('graphOptions').append(filter);
  let current=null,timer,frame,holding,repeat,drag,pawns=false,all=false,expanded=false;
  function stop(){
    clearInterval(timer);timer=null;
    play.innerHTML=icon('play');play.setAttribute('aria-label','Воспроизвести');
  }
  function release(){clearTimeout(holding);clearInterval(repeat)}
  function reset(){
    stop();release();current=null;drag=null;cancelAnimationFrame(frame);
    graph.replaceChildren();$('reviewTools').hidden=true;$('graphReadout').textContent='';
    $('review').classList.remove('reviewReady');$('versus').textContent='';
    $('errors').replaceChildren();$('observations').replaceChildren();
  }
  function draw(){
    const rv=current;if(!rv)return;
    const series=pawns?rv.a.whiteCp:rv.series,n=Math.max(1,series.length-1);
    const x=i=>100*i/n,y=i=>graphY(series[i],pawns),pad=v=>Math.min(97,Math.max(3,v));
    const points=series.map((_,i)=>x(i).toFixed(3)+','+y(i).toFixed(2)).join(' ');
    const labels=pawns?['+10','+5','0','−5','−10']:['100%','75%','50%','25%','0%'];
    const events=eventsAt(rv,all).filter(i=>!all||!filter.value||rv.a.cls[i-1]===filter.value).map(i=>'<i data-ply="'+i+'" style="left:'+x(i)+'%;top:'+pad(y(i))+'%;background:'+(colors[rv.a.cls[i-1]]||'#de625f')+'"></i>').join('');
    let phases='';
    if(expanded)for(let i=1;i<rv.a.phase.length;i++){
      const phase=rv.a.phase[i];
      if(phase!==rv.a.phase[i-1]&&phase!=='open')phases+='<small style="left:'+x(i)+'%">'+(phase==='mid'?'М':'Э')+'</small>';
    }
    const step=Math.max(1,Math.ceil(n/10));
    let ticks='';
    for(let i=0;i<n;i+=2*step)ticks+='<em style="left:'+x(i)+'%">'+(i/2)+'</em>';
    graph.classList.toggle('expanded',expanded);
    graph.innerHTML='<div class="ylabels">'+labels.map(l=>'<span>'+l+'</span>').join('')+'</div><div class="plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="0,100 '+points+' 100,100" fill="#e6e5db"/><path d="M0 50H100" stroke="#828780" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/><polyline points="'+points+'" fill="none" stroke="#aeafa7" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>'+ticks+phases+events+'<div class="cursor"><b></b></div></div>';
    filter.hidden=!all;$('graphOptions').hidden=!expanded;$('graphScale').textContent=pawns?'В процентах':'В пешках';
    $('allEvents').textContent=all?'Ключевые моменты':'Все события';
    move(rv.cur);
  }
  function move(p){
    const rv=current;if(!rv)return;
    const cursor=graph.querySelector('.cursor'),white=Math.round(rv.series[p]);
    cursor.style.left=100*p/Math.max(1,rv.g.moves.length)+'%';
    cursor.firstChild.style.top=graphY(pawns?rv.a.whiteCp[p]:rv.series[p],pawns)+'%';
    const name=p?Math.ceil(p/2)+(p%2?'. ':'… ')+rv.g.san[p-1]:'Старт';
    $('graphReadout').textContent=name+'  ·  '+score(rv.a.whiteCp[p])+'  ·  Белые '+white+'% / '+(100-white)+'%';
    graph.setAttribute('aria-valuenow',p);graph.setAttribute('aria-valuetext',$('graphReadout').textContent);
    if(p===rv.g.moves.length)stop();
    const box=$('rvMoves'),cur=box.querySelector('.cur');
    if(cur&&!box.hidden&&(cur.offsetTop<box.scrollTop||cur.offsetTop+cur.offsetHeight>box.scrollTop+box.clientHeight))
      box.scrollTop=cur.offsetTop-box.clientHeight/2;
  }
  function select(id){
    for(const button of $('reviewTabs').children){
      const on=button.dataset.panel===id;
      $(button.dataset.panel).hidden=!on;button.classList.toggle('chosen',on);
    }
    if(current)move(current.cur);
  }
  function mount(rv,prefs){
    current=rv;filter.value='';expanded=pawns=false;all=prefs.events;
    $('review').classList.add('reviewReady');graph.setAttribute('aria-valuemax',rv.g.moves.length);
    for(const id of ['errors','observations']){
      const box=$(id);box.replaceChildren();
      rv.g.san.forEach((san,i)=>{
        const k=rv.a.cls[i];
        if(id==='errors'?!errors.includes(k):!rv.marks[i]?.length)return;
        const b=document.createElement('button');b.className='moment';
        b.textContent=Math.floor(i/2+1)+(i%2?'… ':'. ')+san+'   ·   '+(id==='errors'?classes[k].name:'Стилевое наблюдение')+'   ·   '+score(rv.a.whiteCp[i+1]);
        b.onclick=()=>{stop();goto(i+1);$('review').scrollIntoView({block:'start'})};box.append(b);
      });
      if(!box.childElementCount)box.textContent=id==='errors'?'Ошибок нет':'Нет наблюдений';
    }
    draw();select('rvMoves');
  }
  $('reviewTabs').onclick=e=>{if(e.target.dataset.panel)select(e.target.dataset.panel)};
  $('reviewMore').onclick=()=>{$('reviewTools').hidden=!$('reviewTools').hidden};
  $('expandGraph').onclick=()=>{expanded=!expanded;if(!expanded){pawns=false;filter.value=''}draw()};
  $('graphScale').onclick=()=>{pawns=!pawns;draw()};
  $('allEvents').onclick=()=>{all=!all;draw()};
  graph.tabIndex=0;graph.setAttribute('role','slider');graph.setAttribute('aria-label','Ход партии');graph.setAttribute('aria-valuemin','0');
  function scrub(e,exact){
    const rect=graph.querySelector('.plot').getBoundingClientRect();
    const ply=exact??graphPly((e.clientX-rect.left)/rect.width,current.g.moves.length);
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{if(current&&current.cur!==ply)goto(ply)});
  }
  graph.onpointerdown=e=>{
    if(!current||!e.isPrimary)return;
    stop();drag={x:e.clientX,y:e.clientY,ply:e.target.dataset.ply};graph.setPointerCapture(e.pointerId);
  };
  graph.onpointermove=e=>{
    if(!drag||!current)return;
    if(!drag.moved){
      const dx=Math.abs(drag.x-e.clientX),dy=Math.abs(drag.y-e.clientY);
      if(Math.max(dx,dy)<5)return;
      if(dy>dx){drag=null;return}
      drag.moved=true;
    }
    scrub(e);
  };
  graph.onpointerup=e=>{if(drag&&current)scrub(e,!drag.moved&&drag.ply?+drag.ply:null);drag=null};
  graph.onpointercancel=()=>{drag=null};
  play.onclick=()=>{
    if(!current)return;
    if(timer)return stop();
    if(current.cur>=current.g.moves.length)goto(0);
    play.innerHTML=icon('pause');play.setAttribute('aria-label','Пауза');
    timer=setInterval(()=>{if(current)goto(current.cur+1)},1100);
  };
  for(const b of document.querySelectorAll('[data-nav]')){
    const name=b.dataset.nav;
    let repeated=false;
    const advance=()=>{if(current)goto(name==='first'?0:name==='last'?current.g.moves.length:current.cur+(name==='next'?1:-1))};
    b.onclick=()=>{stop();if(!repeated)advance();repeated=false};
    b.onpointerdown=e=>{
      repeated=false;stop();release();
      if(['prev','next'].includes(name)){
        b.setPointerCapture(e.pointerId);
        holding=setTimeout(()=>{repeated=true;advance();repeat=setInterval(advance,145)},380);
      }
    };
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=release;
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();release()}});
  return {mount,move,reset,stop};
}
