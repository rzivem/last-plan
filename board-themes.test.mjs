import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BOARD_THEMES,boardTheme,applyBoardTheme,boardThemeButtons,coordinateOutline} from './board-themes.js';

test('sixteen distinct palettes with stable classic and graphite identifiers',()=>{
  assert.equal(BOARD_THEMES.length,16);
  assert.equal(new Set(BOARD_THEMES.map(t=>t.id)).size,16);
  assert.equal(new Set(BOARD_THEMES.map(t=>t.light+t.dark)).size,16);
  assert.deepEqual(boardTheme('classic'),{id:'classic',name:'Классика',light:'#f0d9b5',dark:'#b58863'});
  assert.deepEqual(boardTheme('gray'),{id:'gray',name:'Графит',light:'#9c9c9c',dark:'#727271'});
  assert.equal(boardTheme('obsolete').id,'classic');
  for(const t of BOARD_THEMES){
    assert.match(t.light,/^#[0-9a-f]{6}$/);
    assert.match(t.dark,/^#[0-9a-f]{6}$/);
    assert.ok(t.light!==t.dark);
  }
  assert.notEqual(coordinateOutline(boardTheme('blush')),'transparent');
});
test('theme changes update the full palette and keep unrelated body classes',()=>{
  const classes=new Set(['other','theme-gray']),style=new Map();
  const body={classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k)},style:{setProperty:(k,v)=>style.set(k,v)}};
  for(const t of BOARD_THEMES){
    assert.equal(applyBoardTheme(body,t.id),t.id);
    assert.deepEqual([...classes],['other','theme-'+t.id]);
    assert.equal(style.get('--board-light'),t.light);
    assert.equal(style.get('--board-dark'),t.dark);
    const html=boardThemeButtons(t.id);
    assert.equal((html.match(/<button /g)||[]).length,16);
    assert.equal((html.match(/aria-pressed="true"/g)||[]).length,1);
    assert.ok(html.includes('data-t="'+t.id+'" aria-pressed="true"'));
  }
  assert.equal(applyBoardTheme(body,'bad'),'classic');
});
test('four-column settings layout and shared alternating board colors',()=>{
  const css=readFileSync(new URL('./style.css',import.meta.url),'utf8');
  const boardCSS=readFileSync(new URL('./interface.css',import.meta.url),'utf8');
  assert.match(css,/\.themes\{[^}]*grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.doesNotMatch(css,/body\.theme-gray[^{}]*coords[^{}]*\{/);
  assert.match(boardCSS,/background-size:25% 25%/);
  assert.match(boardCSS,/coords:is\(\.files,\.ranks\):not\(\.black\) coord:nth-child\(odd\),\s*\.cg-wrap coords:is\(\.files,\.ranks\)\.black coord:nth-child\(even\)\{\s*color:var\(--board-light/);
  assert.match(boardCSS,/coords:is\(\.files,\.ranks\):not\(\.black\) coord:nth-child\(even\),\s*\.cg-wrap coords:is\(\.files,\.ranks\)\.black coord:nth-child\(odd\)\{\s*color:var\(--board-dark/);
});
