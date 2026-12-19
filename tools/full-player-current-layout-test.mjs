import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage();
 await page.route('https://kick.com/**',route=>route.fulfill({contentType:'text/html',body:new URL(route.request().url()).pathname==='/demo'?`<!doctype html><style>body{margin:0} .contents{display:contents}.frame{position:relative;width:calc(100% - 32px);height:500px;max-height:400px;margin:6px 16px}.video-shell{position:absolute;inset:0}video{width:100%;height:100%}</style><div data-page-background><canvas class="saturate-[var(--ambient-saturate,1.5)]"></canvas></div><nav>Navigation</nav><main><div class="contents"><div style="display:flex;flex-direction:column"><div class="group/frame frame"><div class="video-shell"><video></video></div><button>Native control</button></div><section>Channel details</section></div></div></main>`:'<!doctype html><iframe name="kick-refined-full:demo" src="/demo" style="width:960px;height:540px;border:0"></iframe>'}));
 await page.goto('https://kick.com/');
 const frame=page.frames().find(frame=>frame.name()==='kick-refined-full:demo');
 for(const file of ['player-dom.js','full-player-frame.js'])await frame.addScriptTag({path:`extension/${file}`});
 const check=async()=>{
  const result=await frame.evaluate(()=>{const box=node=>{const r=node.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};return {root:box(document.querySelector('[data-kr-full-player-root]')),video:box(document.querySelector('video')),viewport:[0,0,innerWidth,innerHeight],glow:getComputedStyle(document.querySelector('[data-page-background]')).display,ambient:getComputedStyle(document.querySelector('canvas')).display,details:getComputedStyle(document.querySelector('section')).display};});
  assert.deepEqual(result.root,result.viewport,'native frame fills the iframe viewport');
  assert.deepEqual(result.video,result.viewport,'video fills the frame without wrapper padding');
  assert.equal(result.glow,'none','page glow stays hidden inside secondary players');assert.equal(result.ambient,'none','ambient canvases stay hidden inside secondary players');
  assert.equal(result.details,'none','channel details stay outside the player');
 };
 await check();await page.locator('iframe').evaluate(node=>{node.style.width='640px';node.style.height='360px';});await check();
 console.log('PASS current Kick wrappers: full player and video fill both viewport sizes');
}finally{await browser.close();}
