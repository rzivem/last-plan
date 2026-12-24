# Run from repo root. Requires Python Playwright and Chromium.
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import threading
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(server.server_port)
with sync_playwright() as p:
 browser=p.chromium.launch(args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True)
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.on('console',lambda m:print(m.text) if m.type in ('warning','error') else None)
 page.route('**/vendor/chessground.min.js',lambda r:r.fulfill(content_type='application/javascript',body='export const Chessground=()=>({set(){},setAutoShapes(){}})'))
 page.route('**/vendor/maia3/index.web.js',lambda r:r.fulfill(content_type='application/javascript',body='export class Maia3 {load(){return new Promise(()=>{})}}'))
 page.route('**/book.json',lambda r:r.fulfill(json={'p':''}))
 page.route('**/app.js*',lambda r:r.fulfill(content_type='application/javascript',body=open('app.js').read()+'\nwindow.api={goto,neutral:()=>rv.neutral,DB,openProfile,openReview,exportData,importBackup,styleCache};'))
 page.add_init_script('window.workers=0; window.Worker=class {constructor(){workers++;throw Error("unexpected engine")}};window.alert=()=>{};')
 page.goto(url)
 assert not errors,errors
 page.evaluate("""async()=>{let {fixture}=await import('./tests/fixture.mjs');await api.DB.put(fixture());await api.openProfile()}""")
 page.wait_for_function("document.querySelector('#playerStyle').innerText.includes('Стиль игрока')")
 page.wait_for_function("async()=> (await api.DB.all())[0]?.sc?.v===4")
 print(page.evaluate("""async()=>{
 const {DB,openReview,exportData,importBackup}=api;
 const [g]=await DB.all(), s=JSON.stringify(g.sc);
 await openReview(g,'profile');await openReview(g,'profile');
 for(const [ply,id] of [[33,'6.1'],[31,'7.10'],[3,'11.11'],[31,'7.10']]){
   api.goto(ply);if(!api.neutral().some(x=>x.id===id))throw Error('missing '+id);
   if(!document.querySelector('#rvComments [data-motif="'+id+'"]'))throw Error('comment missing '+id);
   const area=document.querySelector('#rvComments').getBoundingClientRect();
   const board=document.querySelector('#rboard').getBoundingClientRect();
   if(area.width>document.documentElement.clientWidth || area.bottom>board.top)throw Error('comment layout');

 }
 api.goto(0);if(api.neutral().length || !document.querySelector('#rvComments').classList.contains('hidden'))throw Error('stale neutral data');
 const data=await exportData();if(data.games[0].sc)throw Error('cache exported');
 await DB.clear();data.games.push(data.games[0]);await importBackup(JSON.stringify(data));
 window.expected=s;return [g.sc.v,g.sc.me.rows.length,workers];
 }"""))
 page.wait_for_function("async()=> (await api.DB.all())[0]?.sc?.v===4")
 assert page.evaluate("async()=>{const a=await api.DB.all();return a.length===1&&JSON.stringify(a[0].sc)===expected&&a[0].notes.brush==='green'&&workers===0}")
 assert not errors,errors
 print('PASS IndexedDB, reopen, duplicate import, exact cache regeneration, no Workers')
 browser.close()
server.shutdown()
