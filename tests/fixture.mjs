import {Chess} from '../vendor/chess.js';
// Morphy, Paris 1858. Legal game, deliberately synthetic equal root scores for replay tests.
export function fixture(){
 const c=new Chess(),san='e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'.split(' ');
 const mpv=[],moves=[];
 for(const s of san){
  const legal=c.moves({verbose:true}).map(m=>m.lan);
  const u=c.move(s).lan;moves.push(u);
  mpv.push([u,...legal.filter(x=>x!==u).slice(0,4)].map(x=>[x,0]));
 }
 mpv.push([]);
 const zeros=mpv.map(()=>0);
 return {date:123456,color:'white',source:'pgn',nick:'W',opp:{name:'B'},text:'Мат.',result:'w',moves,san,
  notes:{shapes:[],brush:'green'},sc:{v:3},analysis:{v:3,accV:3,clsV:3,whiteCp:zeros,gap:zeros,best:mpv.map(l=>l[0]?.[0]||null),mpv,mp:mpv.map(l=>l.map(()=>.1)),acc:{w:90,b:90},ph:{},cls:san.map(()=> 'best'),phase:san.map(()=>'mid'),accM:san.map(()=>90)}};
}
