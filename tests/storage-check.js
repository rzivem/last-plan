import {fixture} from './fixture.mjs';
import {Chess} from '../vendor/chess.js';
import {createReviewProvider} from '../core/review-provider.js';

const request=r=>new Promise((resolve,reject)=>{
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
export async function verify(){
 const name='lp-check-'+crypto.randomUUID();
 function open(){
  const r=indexedDB.open(name,1);
  r.onupgradeneeded=()=>r.result.createObjectStore('games',{keyPath:'id',autoIncrement:true});
  return request(r);
 }
 let db=await open();
 try{
  const records=[2,3,4].map(v=>{
   const g=fixture();g.id=v;g.analysis.v=v;
   g.analysis.whiteCp[g.moves.length]=100000;
   if(v===2)delete g.analysis.mpv;
   if(v===4)g.analysis.pv=g.moves.map((_,i)=>g.moves.slice(i,i+7)).concat([null]);
   return g;
  });
  const put=abort=>new Promise((ok,no)=>{
   const tx=db.transaction('games','readwrite');
   tx.oncomplete=abort?()=>no(Error('Commit after abort')):ok;
   tx.onabort=abort?ok:()=>no(tx.error);
   const store=tx.objectStore('games');
   for(const g of records)store.put(abort?{id:g.id,analysis:null}:g);
   if(abort)tx.abort();
  });
  await put(false);await put(false);await put(true);db.close();db=await open();
  const actual=await request(db.transaction('games').objectStore('games').getAll());
  if(JSON.stringify(actual)!==JSON.stringify(records))throw Error('Storage mismatch');
  const board=new Chess(),view=createReviewProvider({mode:'provider'});
  for(const u of actual[2].moves){
   const m=board.move(u),check=await view.check(m.after);
   if(check!==(board.inCheck()?(board.turn()==='w'?'white':'black'):false))throw Error('Review mismatch');
  }
  return {status:'PASS',versions:actual.map(g=>g.analysis.v),repeatedWrite:true,abortPreserved:true,
   primary6:actual[2].analysis.pv.filter(line=>line?.length>=6).length,providerPositions:actual[2].moves.length};
 }finally{db.close();await request(indexedDB.deleteDatabase(name))}
}
