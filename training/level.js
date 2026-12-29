export const series=8;
const ok=s=>s==='best'||s==='alternative';
export function readLevel(storage,key){
 try{
  const {rating,ids,level}=JSON.parse(storage.getItem(key));
  if(Number.isInteger(rating)&&rating>=0&&rating<=10&&Number.isInteger(level)&&level>=0&&level<=10&&Array.isArray(ids)&&ids.length<series)
   return {rating,ids,level};
 }catch{}
 return {rating:0,level:0,ids:[]};
}
export function practice(state,t,status,chosen){
 if(!ok(status))return {...state,level:0,ids:[]};
 if(!chosen||chosen!==t.level||chosen<state.rating||state.rating===10)return state;
 const ids=[...new Set([...(chosen===state.level?state.ids:[]),t.id])];
 if(ids.length<series)return {...state,level:chosen,ids};
 return {rating:Math.min(10,state.rating?state.rating+1:chosen+1),level:0,ids:[]};
}
const motifs=['fork','pin','skewer','discoveredAttack','trappedPiece','hangingPiece','deflection','attraction','clearance','intermezzo','sacrifice','promotion','advancedPawn','defensiveMove','quietMove','backRankMate','smotheredMate','mate','combination'];
export function exam(pool,random=Math.random){
 const tasks=[];
 for(let level=1;level<=10;level++){
  const rows=pool.filter(t=>t.level===level&&t.source==='lichess');
  const buckets=new Map();
  for(const t of rows){
   const k=motifs.find(m=>t.tags.includes(m));
   if(!k)continue;
   if(!buckets.has(k))buckets.set(k,[]);
   buckets.get(k).push(t);
  }
  const options=[...buckets.values()];
  if(options.length<4)throw Error('Недостаточно тем');
  for(let i=0;i<4;i++){
   const [list]=options.splice(Math.floor(random()*options.length),1);
   tasks.push(list[Math.floor(random()*list.length)]);
  }
 }
 let index=0,errors=0,passed=0,wins=0;
 return {
  get current(){return tasks[index]},get errors(){return errors},get number(){return index%4+1},
  get done(){return errors>=3||index===tasks.length},
  get rating(){return Math.max(1,passed)},
  answer(status){
   if(this.done)return;
   if(ok(status))wins++;else errors++;
   if(wins>=3)passed=tasks[index].level;
   index++;if(index%4===0)wins=0;
  }
 };
}
