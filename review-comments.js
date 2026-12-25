import { openingVariantLabel } from './openings.js?v=3';
import { NEUTRAL_TEXTS } from './neutral-texts.js?v=1';

// Related labels often describe exactly the same event across sections.
const aliases = [
  '1.13 8.1','2.16 14.31 17.8','5.3 16.12','5.10 2.15','6.3 6.14',
  '6.12 24.17','6.13 24.16','7.1 21.1','7.9 24.6','7.2 13.40',
  '8.7 19.7','8.10 23.21','10.3 25.5','10.4 14.32 25.3 25.9',
  '10.5 20.2','10.6 19.5 25.18','10.7 25.19','10.8 25.20','10.9 25.21',
  '10.10 23.35 25.24','11.8 11.15 21.12','11.18 18.13 24.22',
  '12.5 5.8','13.17 25.2','13.19 26.8 19.3','13.13 26.3',
  '13.34 18.14','14.11 15.1','14.12 15.6','14.13 24.27',
  '14.14 19.12','14.20 26.9','16.1 16.11','16.9 19.1',
  '16.10 25.16','18.15 25.8','19.18 26.1','19.10 23.17',
  '19.13 23.6 23.8','19.14 23.7','22.11 23.13','13.1 22.12',
  '21.17 28.7','23.32 17.2','23.9 24.28'
];
const group = new Map(aliases.flatMap(line=>line.split(' ').map(id=>[id,line])));
const order = [6,7,8,1,2,4,3,5,9,10,24,25,19,23,17,20,16,14,15,13,12,11,18,21,26,22,27,28];
const special = new Map('28.13 28.1 28.2 28.3 28.8 28.9 28.11 28.12 28.14'.split(' ').map((id,i)=>[id,i]));
const section = id => Number(id.split('.')[0]);
const number = id => Number(id.split('.')[1]);
function priority(id,grade) {
  if(section(id)===28) return -100 + (special.get(id)??30);
  // An actual checkmate or missed mate stays ahead of generic position advice.
  if(id==='8.3') return -90;
  if(id==='7.10') return -80;
  if(id==='27.10') return -75;
  if(['mistake','blunder','miss'].includes(grade)) {
    if(section(id)===9 || section(id)===10 || section(id)===25) return -40+order.indexOf(section(id));
  }
  return order.indexOf(section(id))*100;
}

export function neutralNotes(events,grade) {
  const ids=[...new Set(events.map(e=>e.id))].filter(id=>Object.hasOwn(NEUTRAL_TEXTS,id));
  ids.sort((a,b)=>priority(a,grade)-priority(b,grade)||section(a)-section(b)||number(a)-number(b));
  const seen=new Set();
  return ids.flatMap(id=>{
    const key=group.get(id)||id;
    if(seen.has(key)) return [];
    seen.add(key);
    const [title,body]=NEUTRAL_TEXTS[id];
    return [{id,title,body}];
  });
}
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const note = ({id,title,body})=>`<article class="rv-note" data-motif="${id}"><h4>${esc(title)}</h4><p>${esc(body)}</p></article>`;

export function neutralCommentCard(events,grade,ply,san,expanded=false,opening=null) {
  const notes=neutralNotes(events,grade);
  if((!notes.length && !opening) || ply<=0) return '';
  const variant=openingVariantLabel(opening);
  const heading=opening ? `<article class="rv-opening"><div class="rv-opening-head"><h4>${esc(opening.label)}</h4><span class="rv-opening-eco">${esc(opening.eco)}</span></div>${variant?`<p>${esc(variant)}</p>`:''}</article>` : '';
  const [first,...rest]=notes;
  const white=ply%2===1;
  return `<section class="rv-neutral-card">
    <div class="rv-note-meta"><span>${white?'♔ Белые':'♚ Чёрные'} · ${Math.ceil(ply/2)}${white?'.':'…'} ${esc(san)}</span><span>${first?'Учебный совет':'Дебют'}</span></div>
    ${heading}${first?note(first):''}
    ${rest.length?`<details class="rv-more-notes"${expanded?' open':''}><summary>Другие ситуации (${rest.length})</summary>${rest.map(note).join('')}</details>`:''}
  </section>`;
}
