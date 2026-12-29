import fs from 'node:fs';
import assert from 'node:assert/strict';
import {open} from './repertoire-screen.js';
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.classList={add(){},contains(){return true}}}
 append(e){e.parent=this;this.children.push(e)}
 setAttribute(k,v){this[k]=v}
 remove(){this.parent.children=this.parent.children.filter(x=>x!==this)}
 replaceChildren(){this.children=[]}
 all(){return [this,...this.children.flatMap(x=>x.all())]}
}
const map=new Map(),$=id=>{if(!map.has(id))map.set(id,new Element(id));return map.get(id)};
globalThis.document={createElement:t=>new Element(t)};
globalThis.localStorage={getItem(){},setItem(){}};
globalThis.window={scrollTo(){}};
globalThis.alert=msg=>{throw Error(msg)};
globalThis.fetch=async p=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(p.split('?')[0]))});
const books=new Map(),history=[];
const request=result=>{let r={result};queueMicrotask(()=>r.onsuccess({target:r}));return r};
globalThis.indexedDB={open:()=>request({transaction(){
 const tx={objectStore:()=>({getAll:()=>request([...books.values()]),get:k=>request(books.get(k)),put:b=>books.set(b.id,b),add:h=>history.push(h),index:()=>({getAll:()=>request(history),openCursor(){
   const req={};let i=0;
   const next=()=>queueMicrotask(()=>req.onsuccess({target:{result:i<history.length?{value:history[i++],continue:next}:null}}));
   next();return req;
 }})})};
 setTimeout(()=>tx.oncomplete(),0);return tx;
}})};
let config;
const api={set(x){config=x},setAutoShapes(){},cancelMove(){},destroy(){}};
const args={$,Chessground:(n,c)=>{config=c;return api},games:[],entry:{path:['e2e4','e7e5','g1f3']},bots:[{name:'Maia',id:'a'}],preferred:'a',cancel(){},back(){},evaluate:async()=>({cp:20,mpv:[]}),accuracy:()=>99};
const ui=()=>[...$('repTop').all(),...$('repBody').all()];
const click=async text=>{
 const b=ui().find(e=>e.textContent===text);
 assert.ok(b,text+': '+ui().map(x=>x.textContent).slice(0,20));assert.ok(!b.disabled);await b.onclick()
};
await open(args);
await click('Добавить в репертуар');await click('Стрелки ✓');await click('|‹');await click('Тренировать отсюда');
const mode=ui().find(e=>e.tag==='select');mode.value='test';await mode.onchange();
await click('Начать');await config.movable.events.after('e2','e4');
assert.equal(config.turnColor,'white');await config.movable.events.after('g1','f3');
assert.equal(history.length,1);assert.equal(history[0].hits,2);assert.equal(history[0].acc,99);
await $('repBack').onclick();await click('Каталог');
assert.ok(ui().some(e=>e.textContent?.startsWith('Английское начало')));
console.log('OK: preview, write, editor, test, history, catalog');
await click('Репертуар');await click('Мои позиции и повторение');
const filter=ui().find(e=>e['aria-label']==='Показать позиции');
filter.value='all';await filter.onchange();
await click('Повторить · 2');
await config.movable.events.after('d2','d4');
await config.movable.events.after('e2','e4');
assert.equal(history[1].drill,true);assert.equal(history[1].hits,0);
await click('Дальше');await config.movable.events.after('g1','f3');
assert.equal(history[2].hits,1);
await click('Итог');
assert.ok(ui().some(e=>e.textContent==='Без подсказки · 1 из 2'));
await $('repBack').onclick();await $('repBack').onclick();await click('История');
assert.ok(ui().some(e=>e.textContent==='Повторения позиций · 2'));
console.log('OK: due list, retry, series, persistence, history separation');
