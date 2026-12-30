const day=86400000,intervals=[1,3,7,14,30];
export function scheduler(storage,user,now=Date.now){
 const key='lp.endgames.repeat.1:'+String(user||'local').toLowerCase();
 let data={};
 try{const x=JSON.parse(storage.getItem(key));if(x&&typeof x==='object'&&!Array.isArray(x))data=x}catch{}
 const get=(id,i)=>data[id+'#'+i];
 function record(id,i,clean){
   const prev=get(id,i),time=now();
   if(clean&&prev&&prev.due>time)return true;
   const step=clean?Math.min(4,(prev?.step??-1)+1):-1;
   data[id+'#'+i]={step,due:time+(step<0?day:intervals[step]*day),problem:!clean};
   try{storage.setItem(key,JSON.stringify(data));return true}catch{return false}
 }
 return {record,get,due:(id,i)=>get(id,i)?.due<=now()};
}
export function group(t){
 if(t.group)return t.group;
 const row=t.positions[0].split(' ')[0];
 return /q/i.test(row)?'Ферзевые':/r/i.test(row)?'Ладейные':'Пешечные';
}
export function deck(lessons,schedule,book,filters={},random=Math.random){
 const cards=[];
 for(const t of lessons){
   if(filters.level&&String(t.level)!==filters.level||filters.group&&group(t)!==filters.group||filters.goal&&t.goal!==filters.goal)continue;
   t.positions.forEach((f,i)=>{
     if(filters.color&&f.split(' ')[1]!==filters.color)return;
     const state=schedule.get(t.id,i);
     if(filters.status==='due'&&!schedule.due(t.id,i))return;
     if(filters.status==='problem'&&!state?.problem)return;
     if(filters.status==='new'&&(state||book.status(t.id)))return;
     cards.push({topic:t,variant:i});
   });
 }
 for(let i=cards.length-1;i>0;i--){
   const j=Math.floor(random()*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]];
 }
 return cards;
}
