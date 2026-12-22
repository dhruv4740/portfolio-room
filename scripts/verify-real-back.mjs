// Browser Back in the room as Chrome's own Back button does it. Playwright's goBack() does not skip
// entries added without a click; chrome.tabs.goBack() does, so a tiny extension presses Back here.
// The two controls prove that skipping is on. Needs a build in dist/. Run: node scripts/verify-real-back.mjs
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path';
import { chromium } from 'playwright';
const DIST = path.resolve('dist'); const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'real-back-'));
const EXT = path.join(TMP, 'ext'); fs.mkdirSync(EXT);
fs.writeFileSync(path.join(EXT, 'manifest.json'), '{"manifest_version":3,"name":"back","version":"1","permissions":["tabs"],"background":{"service_worker":"sw.js"}}');
fs.writeFileSync(path.join(EXT, 'sw.js'), 'self.back=async()=>{const [t]=await chrome.tabs.query({active:true});await chrome.tabs.goBack(t.id)}');
let failed = 0; const record = (name, ok, got) => { if (!ok) failed += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + JSON.stringify(got)}`); };
const BASE = 'http://127.0.0.1:8803';
const T={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',webp:'image/webp',jpg:'image/jpeg',png:'image/png',woff2:'font/woff2',wasm:'application/wasm'};
const srv=http.createServer((q,s)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/ctl'){s.setHeader('content-type','text/html');return s.end('<button onclick="history.pushState(1,0,\'#g\')">x</button><script>if(location.search)setTimeout(()=>history.pushState(1,0,\'#nogesture\'),300);window.pops=0;addEventListener("popstate",()=>window.pops++)</script>');}if(u.endsWith('/'))u+='index.html';const f=DIST+u;if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){s.statusCode=404;return s.end();}s.setHeader('content-type',T[f.split('.').pop()]||'application/octet-stream');fs.createReadStream(f).pipe(s);}).listen(8803,'127.0.0.1');
const c=await chromium.launchPersistentContext(path.join(TMP,'profile'),{channel:'chrome',headless:true,viewport:{width:1440,height:900},ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging','--use-angle=gl','--ignore-gpu-blocklist']});
try{
const p=c.pages()[0];
const cdp=await c.browser().newBrowserCDPSession();
const swp=c.waitForEvent('serviceworker',{timeout:10000}).catch(()=>null);
await cdp.send('Extensions.loadUnpacked',{path:EXT});
const sw=c.serviceWorkers()[0]||await swp;
const back=()=>sw.evaluate(()=>self.back());
// control: entry pushed without a click must be skipped
await p.goto(BASE+'/resume/');await p.goto(BASE+'/ctl?auto');await p.waitForTimeout(900);
await back();await p.waitForTimeout(800);record('control: an entry added without a click is skipped',p.url().endsWith('/resume/'),p.url());
await p.goto(BASE+'/resume/');await p.goto(BASE+'/ctl');await p.click('button');await back();await p.waitForTimeout(800);record('control: an entry added by a click is not skipped',p.url().endsWith('/ctl'),p.url());
const pc=await c.newCDPSession(p);const st=async()=>(await pc.send('Runtime.evaluate',{returnByValue:true,userGesture:false,expression:'('+(()=>({u:location.pathname+location.hash,ov:document.querySelector('.scan-root')?.dataset.overview,seat:document.querySelector('.scan-root')?.dataset.seated,app:document.querySelector('.phone-screen')?.dataset.app,mode:document.querySelector('.phone-presentation')?.dataset.phoneMode,ent:document.querySelector('.scan-root')?.dataset.entranceState})).toString()+')()'})).result.value;
await p.goto(BASE+'/');await p.addInitScript(()=>localStorage.setItem('v3:surface-override','scan'));
await p.goto(BASE+'/room/');await p.locator('.workspace-stage[data-room-revealed="1"]').waitFor({timeout:60000});
await p.locator('[data-launchpad-action="explore-room"]').click();await p.waitForTimeout(3000);
const t=p.getByRole('button',{name:/^Objects/});if(await t.getAttribute('aria-expanded')!=='true')await t.click();
await p.locator('.seat-exit button',{hasText:/^Phone$/}).click();await p.locator('.ps-nav').waitFor({timeout:30000});await p.locator('.ps-app-expense').click();await p.waitForTimeout(1500);
const steps=[['app to phone home',s=>s.app==='home'&&s.mode==='stage'],['phone put down, seated',s=>s.mode==='projected'&&s.seat==='true'],['opening screen',s=>s.ov==='true'],['leaves the room',s=>s.u==='/']];
for(const [name,ok] of steps){await back();await p.waitForTimeout(3000);const s=await st();record('Back without clicking: '+name,ok(s),s);}
}finally{await c.close();srv.close();fs.rmSync(TMP,{recursive:true,force:true});}
process.exit(failed ? 1 : 0);