// Board palettes are independent of the interface accent.
export const BOARD_THEMES=[
  {id:'classic',name:'Классика',light:'#f0d9b5',dark:'#b58863'},
  {id:'gray',name:'Графит',light:'#9c9c9c',dark:'#727271'},
  {id:'green',name:'Зелёная',light:'#ebebd0',dark:'#769456'},
  {id:'slate',name:'Сланец',light:'#687181',dark:'#242d39'},
  {id:'ice',name:'Ледяная',light:'#eeeeee',dark:'#bfd5e3'},
  {id:'brick',name:'Кирпич',light:'#edd8bf',dark:'#b55343'},
  {id:'sand',name:'Песок',light:'#dfd1c1',dark:'#c0ae9b'},
  {id:'wood',name:'Дерево',light:'#ebc8a4',dark:'#d1a069'},
  {id:'azure',name:'Лазурь',light:'#f0f3fb',dark:'#5291e8'},
  {id:'rose',name:'Розовая',light:'#f3eef0',dark:'#ef94a7'},
  {id:'stone',name:'Камень',light:'#d4d2d2',dark:'#838079'},
  {id:'ochre',name:'Охра',light:'#faf9e6',dark:'#cca461'},
  {id:'beige',name:'Бежевая',light:'#f5f5f5',dark:'#c9a868'},
  {id:'amber',name:'Янтарь',light:'#fae4b3',dark:'#d28f1e'},
  {id:'denim',name:'Синяя',light:'#eae9d5',dark:'#49688b'},
  {id:'blush',name:'Пудра',light:'#fcf1ef',dark:'#f8cbd1'},
];
export function boardTheme(id){
  return BOARD_THEMES.find(t=>t.id===id)||BOARD_THEMES[0];
}
function luminance(hex){
  return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
    .map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
    .reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
}
// A fine outline preserves the exact opposite square color on low-contrast palettes.
export function coordinateOutline(theme){
  const light=luminance(theme.light),dark=luminance(theme.dark);
  return (light+.05)/(dark+.05)<3.2?(light+dark>.46?'rgba(15,17,20,.75)':'rgba(250,250,250,.72)'):'transparent';
}
export function applyBoardTheme(body,id){
  const t=boardTheme(id);
  for(const item of BOARD_THEMES)body.classList.toggle('theme-'+item.id,item.id===t.id);
  body.style.setProperty('--board-light',t.light);
  body.style.setProperty('--board-dark',t.dark);
  body.style.setProperty('--board-coordinate-outline',coordinateOutline(t));
  return t.id;
}
export function boardThemeButtons(id){
  const selected=boardTheme(id).id;
  return BOARD_THEMES.map(t=>`<button type="button" class="theme ${t.id===selected?'sel':''}" data-t="${t.id}" aria-pressed="${t.id===selected}">
    <i aria-hidden="true" style="--preview-light:${t.light};--preview-dark:${t.dark}"></i><span>${t.name}</span></button>`).join('');
}
