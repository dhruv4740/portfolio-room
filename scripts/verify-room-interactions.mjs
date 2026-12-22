import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch(process.env.GPU === '1' ? {channel:'chromium',args:['--use-angle=d3d11','--ignore-gpu-blocklist']} : {});
try {
const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{localStorage.setItem('v3:surface-override','scan');localStorage.setItem('v3:seen-intro','1');localStorage.setItem('v3:perf-tier','low');localStorage.setItem('v3:test','1');sessionStorage.setItem('v3:arrival-seen','1');window.count=0;window.last=0;const r=requestAnimationFrame;window.requestAnimationFrame=f=>r(t=>{count++;last=performance.now();f(t);});});
const state=()=>page.locator('.workspace-stage').evaluate(e=>({...e.dataset}));
const click=async name=>{await page.locator('.seat-exit').getByRole('button',{name,exact:true}).click();await page.waitForTimeout(100);};
const openObjects=async onPage=>{const toggle=onPage.locator('.seat-exit-toggle');if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();};
// Idle = a 1.5 s window with no draws after the scene has gone quiet. One stray draw (the pixel-ratio governor re-evaluating) restarts the wait; a scene that keeps drawing still fails all 3 attempts.
async function idle(label){let a,b;for(let n=0;n<3;n++){await page.waitForFunction(()=>performance.now()-last>700,null,{polling:100});a=await page.evaluate(()=>count);await page.waitForTimeout(1500);b=await page.evaluate(()=>count);if(a===b)break;}assert.equal(b,a,label);console.log('PASS idle',label);}
await page.goto((process.env.BASE||'http://localhost:4173')+'/room/?sky=night');await page.locator('[data-testid="room-overview"]').waitFor();await page.locator('[data-launchpad-action="explore-room"]').click();
// First keystroke after sitting: no click, no focus, the text must land in the OS input.
await page.waitForFunction(()=>document.querySelector('.scan-root')?.dataset.seated==='true',null,{timeout:60000});
await page.waitForFunction(()=>document.querySelector('[data-testid="dhruv-os-frame"]')?.dataset.ready==='true',null,{timeout:60000});
{const askIn=page.frameLocator('[data-testid="dhruv-os-frame"]').locator('input[aria-label="Question about Dhruv"]');await page.keyboard.type('hi');await askIn.waitFor();await page.waitForTimeout(200);assert.equal(await askIn.inputValue(),'hi','first keystrokes after sitting reach the Ask input');await askIn.evaluate(e=>{e.value='';});}
await openObjects(page);
await click('Lamp');assert.equal((await state()).lampOn,'0');await idle('lamp off');await page.screenshot({path:'scripts/shots/seven-lamp-off.png'});await click('Lamp');assert.equal((await state()).lampOn,'1');await page.screenshot({path:'scripts/shots/seven-lamp-on.png'});
await click('Blinds');assert.equal((await state()).blindsOpen,'1');await idle('blinds open');await click('Blinds');assert.equal((await state()).blindsOpen,'0');
await click('Headphones');assert.equal((await state()).headphonesOn,'true');await idle('headphones on');await click('Headphones');assert.equal((await state()).headphonesOn,'false');
for(let i=0;i<5&&(await page.locator('.seat-exit').getByRole('button',{name:'Coffee',exact:true}).count());i++)await click('Coffee');await idle('coffee empty');assert.equal((await state()).coffeeLevel,'0');
await click('Refill coffee');await page.waitForFunction(()=>document.querySelector('.workspace-stage').dataset.coffeeLevel==='1'&&document.querySelector('.workspace-stage').dataset.actionState==='idle',null,{polling:100});await idle('coffee refilled');assert.equal((await state()).coffeeLevel,'1');
await click('Award');assert.equal((await state()).actionState,'award-reading');await idle('award reading');await page.keyboard.press('Escape');
await click('Resume');await page.waitForFunction(()=>document.querySelector('.workspace-stage').dataset.actionState==='resume-reading',null,{polling:100});await idle('resume reading');await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelector('.workspace-stage').dataset.actionState==='idle',null,{polling:100});
await click('Keyboard');await page.waitForTimeout(300);await page.keyboard.type('hello');const input=page.frameLocator('[data-testid="dhruv-os-frame"]').locator('input[aria-label="Question about Dhruv"]');await input.waitFor();await page.waitForTimeout(300);assert.equal(await input.inputValue(),'hello');await page.locator('canvas[data-engine]').focus();await page.keyboard.press('Backspace');await page.waitForTimeout(100);assert.equal(await input.inputValue(),'hell');await page.waitForTimeout(5500);await idle('live monitor typing');
await click('Monitor');await page.waitForFunction(()=>document.querySelector('.scan-root').dataset.entranceState==='inside',null,{polling:100});assert.equal(await input.inputValue(),'hell');await page.locator('[data-testid="back-to-room"]').click();await page.waitForFunction(()=>document.querySelector('.scan-root').dataset.entranceState==='room',null,{polling:100});await click('Keyboard');await page.waitForTimeout(200);await page.keyboard.type('o');await page.waitForTimeout(100);assert.equal(await input.inputValue(),'hello');
assert.deepEqual(errors,[]);console.log('PASS all room controls, depletion, cold/warm keyboard, no page errors');
await page.close();

} finally {
  await browser.close();
}
