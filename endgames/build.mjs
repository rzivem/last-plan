// Offline retrograde analysis. Board indices a1=0 .. h8=63.
// Strong side is white. Winning codes are distances + 1.
// Unmarked positions are draws. Pawn distances end at winning promotion.
import {gzipSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
const size=2*64**3, dx=[1,-1,0,0,1,-1,1,-1],dy=[0,0,1,-1,1,-1,-1,1];
const dist=(a,b)=>Math.max(Math.abs((a&7)-(b&7)),Math.abs((a>>3)-(b>>3)));
const near=Array.from({length:64},(_,i)=>Array.from({length:64},(_,j)=>j).filter(j=>dist(i,j)===1));
const idx=(k,b,x,t)=>(((k*64+b)*64+x)*2+t);
function solve(piece,queen,rook){
 const result=new Uint8Array(size),degree=new Uint8Array(size),count=new Uint32Array(size+1);
 const queue=new Uint32Array(size),parents=new Uint32Array(size*18);
 let tail=0,edges=0,current=0,pass=0;
 function attacked(x,b,k){
   if(piece==='p')return b-x>=7&&b-x<=9&&Math.abs((x&7)-(b&7))===1;
   const d=dist(x,b);
   if((x&7)!==(b&7)&&(x>>3)!==(b>>3)&&(piece==='r'||Math.abs((x&7)-(b&7))!==Math.abs((x>>3)-(b>>3))))return false;
   const step=(b-x)/d;
   return !((k-x)%step===0&&(k-x)/step>0&&(k-x)/step<d);
 }
 function edge(next){
   if(!pass){degree[current]++;count[next+1]++}
   else parents[count[next]++]=current;
 }
 for(pass=0;pass<2;pass++){
   if(pass){for(let i=1;i<=size;i++)count[i]+=count[i-1];edges=count[size];if(edges>parents.length)throw Error('overflow')}
   for(let k=0;k<64;k++)for(let b=0;b<64;b++){
     if(dist(k,b)<=1)continue;
     for(let x=piece==='p'?8:0;x<(piece==='p'?56:64);x++){
       if(k===x||b===x)continue;
       const check=attacked(x,b,k);
       current=idx(k,b,x,1);
       for(const y of near[b]){
         if(dist(y,k)<=1)continue;
         if(y===x){if(!pass)degree[current]++;continue}
         if(!attacked(x,y,k))edge(idx(k,y,x,0));
       }
       if(!pass&&check&&!degree[current]){result[current]=1;queue[tail++]=current}
       if(check)continue;
       current--;
       for(const y of near[k])if(dist(y,b)>1&&y!==x)edge(idx(y,b,x,1));
       if(piece==='p'){
         if(x+8===k||x+8===b)continue;
         if(x>=48){
           const n=idx(k,b,x+8,1);
           if(!pass&&(queen[n]||rook[n])){result[current]=2;queue[tail++]=current}
         }else{
           edge(idx(k,b,x+8,1));
           if(x<16&&x+16!==k&&x+16!==b)edge(idx(k,b,x+16,1));
         }
       }else for(let dir=0;dir<(piece==='q'?8:4);dir++){
         let a=(x&7)+dx[dir],r=(x>>3)+dy[dir];
         while(a>=0&&a<8&&r>=0&&r<8){
           const y=r*8+a;if(y===k||y===b)break;
           edge(idx(k,b,y,1));a+=dx[dir];r+=dy[dir];
         }
       }
     }
   }
 }
 // After filling edges count[i] is the exclusive end of the parent list.
 for(let h=0;h<tail;h++){
   const n=queue[h];
   for(let i=n?count[n-1]:0;i<count[n];i++){
     const p=parents[i];
     if(!result[p]&&(!(p&1)||!--degree[p])){
       result[p]=result[n]+1;queue[tail++]=p;
     }
   }
 }
 console.log(piece,tail,edges,result.reduce((a,b)=>Math.max(a,b)));
 return result;
}
const q=solve('q'),r=solve('r'),p=solve('p',q,r);
const data=Buffer.alloc(size*3/2);
for(const [i,t] of [q,r,p].entries()){
 let j=i*size/2;
 for(let x=0;x<64;x++)if((x&7)<4)for(let k=0;k<64;k++)for(let b=0;b<64;b++)for(let turn=0;turn<2;turn++){
   const v=t[idx(k,b,x,turn)];
   if(v!==t[idx(k^7,b^7,x^7,turn)])throw Error('asymmetry');
   data[j++]=v;
 }
}
writeFileSync(new URL('three.bin',import.meta.url),gzipSync(data,{level:9}));
