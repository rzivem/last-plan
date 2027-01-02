import {LocalAnalysisProvider,versions} from './provider.js';
import {reviewPosition,checkColor} from './review-position.js';

// Only this boundary knows the provider contract. The screen owns navigation
// and cancellation; neither provider nor adapter touches DOM or stored games.
const roundtrip=value=>JSON.parse(JSON.stringify(value));
export function createReviewProvider({mode='legacy',capacity=128,provider=new LocalAnalysisProvider({capacity}),json=true}={}){
  const legacy=reviewPosition({capacity,legacy:mode!=='core'}),cache=new Map();
  function remember(fen,value){
    if(capacity){if(cache.size>=capacity)cache.delete(cache.keys().next().value);cache.set(fen,value)}
    return value;
  }
  async function check(fen,signal){
    if(signal?.aborted)return null;
    if(mode!=='provider')return legacy.check(fen);
    if(cache.has(fen)){const v=cache.get(fen);cache.delete(fen);cache.set(fen,v);return v}
    try{
      const input={schema:versions.schema,kind:'before',fen,history:null,candidates:[],panel:null};
      const response=await provider.run(json?roundtrip(input):input,{signal});
      if(signal?.aborted||response?.status==='cancelled')return null;
      const decoded=json?roundtrip(response):response;
      const r=decoded?.result,p=r?.before;
      if(!['partial','complete'].includes(decoded?.status)||r?.schema!==versions.schema||
         r?.algorithm!==versions.algorithm||r?.kind!=='before'||p?.fen!==fen||
         p.turn!==fen.split(' ')[1]||typeof p.check!=='boolean')throw Error('Incompatible position response');
      return remember(fen,checkColor(p));
    }catch(error){
      if(signal?.aborted)return null;
      // Use exactly the old check, not an unverified partial value.
      return legacy.check(fen);
    }
  }
  return Object.freeze({mode,check,
    // Preserve synchronous navigation when the provider experiment is off.
    display(fen,signal,render){
      if(signal?.aborted)return;
      if(mode!=='provider'){render(legacy.check(fen));return}
      return check(fen,signal).then(value=>{if(!signal?.aborted&&value!==null)render(value)});
    },
    clear(){cache.clear();legacy.clear()}
  });
}
