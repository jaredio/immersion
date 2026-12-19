import {kickIdleScripts} from './kick-content-scripts.mjs';
import playwright from 'playwright';import assert from 'node:assert/strict';import {readFile,mkdir} from 'node:fs/promises';import path from 'node:path';
const root=process.cwd(),engine=process.env.KR_ENGINE||'chromium';let fixture=(await readFile('tests/fixture.html','utf8')).replace('</body>',`<script>${await readFile('tests/design-fixture.js','utf8')}</script></body>`);
const first='clip_01M5VG3B8WEFY068DP0GCHKSGW',second='clip_01M5VG3B8WEFY068DP0GCHKSGX',vod='01a17936-c150-7263-8800-3dcf734e1a83';
const libraryVod='01a17936-c150-7263-8800-3dcf734e1a84';
fixture=fixture.replace('</main>',`<nav id="native-library-tabs"><a href="/aurora">Home</a><a href="/aurora/about">About</a><a href="/aurora/videos">Videos</a><a href="/aurora/clips">Clips</a></nav><section><h2>Stream Videos</h2><div><article data-testid="vods-card"><a data-testid="media-card-thumbnail" href="/aurora/videos/${libraryVod}"><img data-thumbnail src="https://files.kick.com/remote.webp" alt="Recording"><div>2:03:04</div></a><a href="/aurora/videos/${libraryVod}"><h3>Library recording</h3></a></article></div></section></main>`);
const clip=(id,title,views=500)=>({id,title,views,duration:30,created_at:'2026-10-20T10:00:00Z',privacy:'public',creator:{slug:'clipper'},channel:{slug:'cobbruvs'},category:{name:'IRL'},thumbnail_url:`https://clips.kick.com/${id}/thumbnail.webp`});
const catalog=`<!doctype html><html><head><title>xQc VODs &amp; Videos</title></head><body><main><div data-testid="vods-card"><a data-testid="media-card-thumbnail" href="/xqc/videos/${vod}"><img data-thumbnail src="https://files.kick.com/vod.webp"><div>2:03:04</div><span title="1500">1.5K</span></a><a href="/xqc/videos/${vod}" title="Road trip recording"><h3>Road trip recording</h3></a><a href="/category/irl">IRL</a><span title="10/20/2026, 05:16 PM">1 week ago</span></div><script>window.catalogScriptRan=true</script></main></body></html>`;
let browser,context,broken=true,requests=[];
if(engine==='chromium')context=await playwright.chromium.launchPersistentContext(path.join(root,`tmp/search-test-profile-${Date.now()}`),{executablePath:playwright.chromium.executablePath(),headless:true,viewport:{width:1600,height:1000},args:[`--disable-extensions-except=${path.join(root,'dist/chrome')}`,`--load-extension=${path.join(root,'dist/chrome')}`]});
else{browser=await playwright.firefox.launch({headless:true});context=await browser.newContext({viewport:{width:1600,height:1000}});await context.addInitScript(()=>{let stored={};const listeners=[];window.browser={runtime:{getURL:file=>`https://kick.com/__extension/${file}`},storage:{local:{get:async()=>structuredClone(stored),set:async patch=>{const changes=Object.fromEntries(Object.entries(patch).map(([key,value])=>[key,{oldValue:stored[key],newValue:value}]));stored={...stored,...patch};listeners.forEach(fn=>fn(changes,'local'));}},onChanged:{addListener:fn=>listeners.push(fn)}}};});}
context.setDefaultTimeout(15000);context.setDefaultNavigationTimeout(15000);
try{
 if(engine==='chromium'){const worker=context.serviceWorkers().find(worker=>worker.url().startsWith('chrome-extension:'))||await context.waitForEvent('serviceworker',{predicate:worker=>worker.url().startsWith('chrome-extension:'),timeout:15000});let ready=false;for(let i=0;i<40;i++){if(await worker.evaluate(()=>!!globalThis.chrome?.storage?.local)){ready=true;break;}await new Promise(resolve=>setTimeout(resolve,50));}if(!ready)throw Error('Extension storage did not initialize');await worker.evaluate(()=>chrome.storage.local.clear());}
 await context.route('https://kick.com/**',async route=>{const url=new URL(route.request().url());if(url.pathname.startsWith('/__extension/'))return route.fulfill({path:url.pathname.endsWith('.mjs')?path.join(root,'dist/firefox/vendor/hls.light.mjs'):path.join(root,'extension',url.pathname.split('/').pop())});
  if(url.pathname.startsWith('/api/v2/clips/')){requests.push(url.href);const id=url.pathname.split('/').pop();return route.fulfill({json:{clip:{id,title:'Road trip clip',video_url:`https://clips.kick.com/${id}/playlist.m3u8`}}});}
  if([`/api/v1/video/${vod}`,`/api/v1/video/${libraryVod}`].includes(url.pathname)){requests.push(url.href);const library=url.pathname.endsWith(libraryVod);return route.fulfill({json:{uuid:library?libraryVod:vod,source:'https://stream.kick.com/test/media/hls/master.m3u8',livestream:{session_title:'Road trip recording',channel:{slug:library?'aurora':'xqc'}}}});}
  if(url.pathname===`/xqc/videos/${vod}`||url.pathname===`/aurora/videos/${libraryVod}`){requests.push(url.href);return route.fulfill({contentType:'text/html',body:`<!doctype html><link rel="canonical" href="https://kick.com${url.pathname}"><meta property="og:title" content="Road trip recording"><meta property="og:video" content="https://stream.kick.com/test/media/hls/master.m3u8">`});}
  if(url.pathname==='/api/search'){requests.push(url.href);const term=url.searchParams.get('searched_word');if(term==='slow')await new Promise(resolve=>setTimeout(resolve,900));if(term==='broken'&&broken)return route.fulfill({status:503,body:'unavailable'});const slug=term==='remote'?'remotehost':term;return route.fulfill({json:{channels:[{slug,isLive:true,user:{username:slug==='remotehost'?'Remote Host':slug,profilePic:'https://files.kick.com/remote.webp'},livestream:{is_live:true,viewer_count:1234,categories:[{name:'IRL'}]}}]}});}
  if(url.pathname.endsWith('/clips')&&url.pathname.startsWith('/api/')){requests.push(url.href);const next=url.searchParams.has('cursor');return route.fulfill({json:{clips:[clip(next?second:first,next?'Road trip two':'Road trip one',next?1000:500),{...clip(first,'Private'),privacy:'private'}],nextCursor:next?'':'{"id":"next&safe"}'}});}
  if(url.pathname==='/xqc/videos'){requests.push(url.href);return route.fulfill({contentType:'text/html',body:catalog});}
  if(url.pathname.startsWith('/api/v2/channels/')){const slug=url.pathname.split('/').pop();return route.fulfill({json:{slug,user:{username:slug,profile_pic:'https://files.kick.com/remote.webp',bio:'Channel'},livestream:{is_live:true,session_title:'Live session',viewer_count:1234,categories:[{name:'IRL'}]}}});}
  if(url.pathname.endsWith('/links'))return route.fulfill({json:[]});return route.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
 });
 for(const pattern of ['https://files.kick.com/**','https://clips.kick.com/**'])await context.route(pattern,route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="400"><rect width="20" height="400" fill="#344438"/></svg>'}));await context.route('https://player.kick.com/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><video muted></video>'}));
 for(const pattern of ['https://stream.kick.com/**','https://clips.kick.com/**'])await context.route(pattern,route=>{const name=new URL(route.request().url()).pathname.split('/').pop(),headers={'access-control-allow-origin':'*'},mediaRoot=path.join(root,'tests/clip-media',engine==='chromium'?'vp9':'');if(name==='master.m3u8'||name==='playlist.m3u8')return route.fulfill({headers,contentType:'application/vnd.apple.mpegurl',path:path.join(mediaRoot,'playlist.m3u8')});if(name==='init.mp4'||/^segment-\d+\.(?:ts|m4s)$/.test(name))return route.fulfill({headers,contentType:name.endsWith('.ts')?'video/mp2t':'video/mp4',path:path.join(mediaRoot,name)});return route.abort();});
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto('https://kick.com/aurora');
 const installFirefox=async()=>{if(engine==='firefox'){await page.addScriptTag({path:path.join(root,'extension/native-search-bridge.js')});for(const file of ['theme.css','polish.css'])await page.addStyleTag({path:path.join(root,'extension',file)});const manifest=JSON.parse(await readFile('dist/firefox/manifest.json','utf8'));for(const file of kickIdleScripts(manifest))await page.addScriptTag({path:path.join(root,'extension',file)});}};await installFirefox();
 await page.locator('#kr-root').waitFor();const browserLibrary=page.locator('#kr-channel-library');await page.locator('#kr-channel-root').getByRole('button',{name:'Channel details for aurora',exact:true}).click();await browserLibrary.waitFor();const sourceCard=browserLibrary.locator('.feature .card');await sourceCard.scrollIntoViewIfNeeded();const sourceBox=await sourceCard.locator('.thumb').boundingBox();const beforeLibraryDrag=requests.filter(url=>url.includes(`/videos/${vod}`)).length;
 const dragData=await page.evaluateHandle(()=>new DataTransfer());
 await sourceCard.dispatchEvent('dragstart',{dataTransfer:dragData,clientX:sourceBox.x+30,clientY:sourceBox.y+30,composed:true});
 const dropLayer=page.locator('#kr-multi-drop');await dropLayer.waitFor();
 await dropLayer.dispatchEvent('drop',{dataTransfer:dragData,clientX:sourceBox.x+30,clientY:sourceBox.y+30,composed:true});
 await dropLayer.waitFor({state:'detached'});
 assert.equal(await page.locator('#kr-multi-root').count(),0,'returning a library drag cancels without opening a workspace');
 assert.equal(requests.filter(url=>url.includes(`/videos/${vod}`)).length,beforeLibraryDrag,'cancelled library drag loads no playback metadata');
 await browserLibrary.getByRole('link',{name:'Videos',exact:true}).click();
 await browserLibrary.getByRole('link',{name:'Videos',exact:true}).and(browserLibrary.locator('[aria-current=page]')).waitFor();
 assert.equal(new URL(page.url()).pathname,'/aurora','profile tabs leave the stream URL in place');
 await browserLibrary.getByRole('button',{name:'Watch together: Library recording',exact:true}).click();
 const libraryWorkspace=page.locator('#kr-multi-root');await libraryWorkspace.locator('[data-kind=vod] video').waitFor();
 assert.equal(await libraryWorkspace.locator('.multi-tile[data-channel=aurora][data-native-player=true]').count(),1,'profile library workspaces retain the current native player');
 await libraryWorkspace.getByRole('button',{name:'Close multiview',exact:true}).click();
 assert.equal(await browserLibrary.isVisible(),true,'watch-together returns to the channel browser');
 await browserLibrary.getByRole('link',{name:'Overview',exact:true}).click();
 await browserLibrary.locator('.overview').waitFor();
 await page.locator('main').evaluate(node=>node.scrollTop=0);
 const beforeOpeningSearch=requests.length;await page.keyboard.press('Alt+k');const palette=page.locator('#kr-root #switch-dialog'),input=palette.getByRole('combobox',{name:'Search Kick',exact:true});await input.waitFor();assert.equal(await palette.locator('.header').count(),0,'the intro header is removed');assert.equal(requests.length,beforeOpeningSearch,'opening only shows instant local results');

 // Floating geometry can be changed with a pointer or keyboard and survives reopening.
 const originalBounds=await palette.boundingBox(),bar=await palette.locator('.search-window-bar').boundingBox();
 await page.mouse.move(bar.x+90,bar.y+20);await page.mouse.down();await page.mouse.move(bar.x+170,bar.y+60,{steps:8});await page.mouse.up();
 const moved=await palette.boundingBox();assert.ok(moved.x>originalBounds.x+60&&moved.y>originalBounds.y+25,'title bar moves the window');
 const grip=await palette.locator('.search-resize').boundingBox();await page.mouse.move(grip.x+9,grip.y+9);await page.mouse.down();await page.mouse.move(grip.x+99,grip.y+59,{steps:8});await page.mouse.up();
 const resized=await palette.boundingBox();assert.ok(resized.width>moved.width+70&&resized.height>moved.height+30,'corner grip resizes the window');
 await input.press('Escape');await page.keyboard.press('Alt+k');assert.deepEqual(await palette.boundingBox(),resized,'window geometry survives reopen');
 await palette.locator('.search-window-bar').focus();await page.keyboard.press('ArrowLeft');assert.ok((await palette.boundingBox()).x<resized.x,'keyboard can move the window');
 await page.setViewportSize({width:390,height:620});await page.waitForTimeout(60);const small=await palette.boundingBox();assert.ok(small.x>=0&&small.x+small.width<=390&&small.y>=0&&small.y+small.height<=620,'viewport shrink keeps the full window reachable');await page.setViewportSize({width:1600,height:1000});
 await palette.getByRole('button',{name:'Reset search window',exact:true}).click();
 assert.equal(await page.locator('#kr-search-backdrop').count(),0,'floating search leaves the page usable');

 // The native bar uses the very same panel/query and suppresses competing page handlers.
 await input.press('Escape');
 const native=page.getByRole('searchbox',{name:'Search Kick',exact:true});await native.waitFor();
 await page.waitForFunction(()=>document.querySelector('nav input')?.hasAttribute('data-kr-native-search'));
 await page.evaluate(()=>{window.nativeSearchEvents=0;for(const type of ['input','keydown','focusin','change','focusout'])document.querySelector('nav').addEventListener(type,()=>nativeSearchEvents++);});
 await native.click();assert.equal(await native.evaluate(node=>document.activeElement===node),true,'native focus stays in the bar');assert.equal(await palette.getAttribute('data-search-mode'),'docked');
 await native.fill('');await native.press('ArrowDown');assert.equal(await palette.locator('#channel-results').getByRole('option').nth(1).getAttribute('aria-selected'),'true','native arrows use shared result selection');
 await native.fill('remote');await palette.locator('#channel-results').getByRole('option').filter({hasText:'Remote Host'}).waitFor();assert.equal(await input.isVisible(),false,'docked mode uses the native query field');
 const anchored=await palette.boundingBox(),nativeBounds=await native.evaluate(node=>{const r=(node.closest('[data-kr-search-field]')||node).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});assert.ok(anchored.y>=nativeBounds.y+nativeBounds.height&&Math.abs(anchored.x-nativeBounds.x)<1&&Math.abs(anchored.width-nativeBounds.width)<1,'results anchor beneath the native bar');
 await mkdir('artifacts',{recursive:true});await palette.screenshot({path:`artifacts/${engine}-native-search.png`});
 assert.equal(await page.evaluate(()=>nativeSearchEvents),0,'native React search handlers do not receive duplicate events');assert.equal(await native.getAttribute('aria-expanded'),'true');
 // Background page refreshes must leave an open native select popup alone.
 const sort=palette.getByRole('combobox',{name:'Search sort',exact:true});
 await sort.evaluate(node=>{window.sortChanges=0;window.sortObserver=new MutationObserver(records=>sortChanges+=records.length);sortObserver.observe(node,{subtree:true,childList:true,characterData:true});window.positionChanges=0;window.positionObserver=new MutationObserver(records=>positionChanges+=records.length);positionObserver.observe(node.closest('dialog'),{attributes:true,attributeFilter:['style']});const marker=document.createElement('span');marker.id='search-refresh-marker';marker.style.cssText='position:fixed;width:0;height:0;overflow:hidden';document.querySelector('nav').append(marker);window.sortRefreshTimer=setInterval(()=>marker.textContent=String(performance.now()),50);});
 if(engine==='chromium'&&process.platform==='darwin'){await sort.focus();await page.waitForTimeout(700);await sort.selectOption('views');}
 else{await sort.click();await page.waitForTimeout(700);await page.keyboard.press('End');await page.keyboard.press('Enter');}
 await page.waitForFunction(()=>document.getElementById('kr-root').shadowRoot.querySelector('#search-sort').value==='views');assert.equal(await native.inputValue(),'remote','visible filters do not add duplicate query syntax');assert.equal(await sort.inputValue(),'views','sort selection commits through background updates');
 const popupChanges=await page.evaluate(()=>{clearInterval(sortRefreshTimer);sortObserver.disconnect();positionObserver.disconnect();document.getElementById('search-refresh-marker').remove();return {options:sortChanges,position:positionChanges};});assert.deepEqual(popupChanges,{options:0,position:0},'background updates do not rewrite options or unchanged popup geometry');
 await sort.selectOption('recent');await native.fill('remote');await palette.locator('#channel-results').getByRole('option').filter({hasText:'Remote Host'}).waitFor();
 const resultBefore=await palette.locator('#channel-results').getByRole('option').textContent();
 await page.keyboard.press('Alt+k');assert.equal(await palette.getAttribute('data-search-mode'),'floating');assert.equal(await input.inputValue(),'remote');assert.equal(await palette.locator('#channel-results').getByRole('option').textContent(),resultBefore,'popout retains the same results');
 await input.fill('fast');await palette.locator('#channel-results').getByRole('option').filter({hasText:'fast'}).waitFor();assert.equal(await native.inputValue(),'fast','floating queries synchronize to the native bar');
 await native.click();assert.equal(await palette.getAttribute('data-search-mode'),'docked');assert.equal(await palette.locator('.search-window-bar').isVisible(),false,'attached search has no window header');await page.keyboard.press('Alt+k');assert.equal(await palette.getAttribute('data-search-mode'),'floating');assert.equal(await input.inputValue(),'fast');
 await input.press('Escape');await native.click();await native.press('Escape');await palette.waitFor({state:'hidden'});assert.equal(await native.getAttribute('aria-expanded'),'false');await native.click();await palette.waitFor();assert.equal(await palette.getAttribute('data-search-mode'),'docked','clicking a still-focused native bar reopens results');await native.press('Escape');await palette.waitFor({state:'hidden'});
 await page.evaluate(()=>{document.querySelector('nav input').value='';document.querySelector('nav').append(document.createElement('span'));});await page.waitForFunction(()=>document.querySelector('nav input').value==='fast');assert.equal(await palette.isVisible(),false,'React updates preserve the query without reopening search');
 // React can replace the bar: stale registrations are released and the replacement works.
 await page.evaluate(()=>{const input=document.querySelector('nav input');const next=input.cloneNode();next.removeAttribute('data-kr-native-search');input.replaceWith(next);});
 await page.waitForFunction(()=>document.querySelector('nav input')?.hasAttribute('data-kr-native-search'));await native.click();assert.equal(await palette.getAttribute('data-search-mode'),'docked');
 await page.mouse.click(20,20);await palette.waitFor({state:'hidden'});
 await page.evaluate(()=>{
  const nav=document.querySelector('nav'),field=document.createElement('div'),input=nav.querySelector('input');
  field.id='search-fixture-field';field.style.cssText='position:fixed;top:70px;left:20px;width:330px;padding:8px;display:flex;align-items:center;z-index:2147483646';field.className='border';input.before(field);field.append(input);
  const clear=document.createElement('button');clear.type='button';clear.setAttribute('aria-label','Clear search');clear.textContent='×';field.append(clear);
  const outside=document.createElement('button');outside.id='search-fixture-outside';outside.textContent='Outside search';outside.style.cssText='position:fixed;right:10px;bottom:10px;z-index:2147483647';document.body.append(outside);
  const launcher=document.createElement('button');launcher.dataset.testid='navbar-search';launcher.textContent='Mobile search';launcher.style.cssText='position:fixed;top:70px;right:20px;z-index:2147483646';nav.append(launcher);
  window.kickFallbacks=0;
  for(const type of ['change','focusout'])nav.addEventListener(type,event=>{if(event.target===input&&input.value)kickFallbacks++;});
  field.addEventListener('pointerdown',()=>kickFallbacks++);
  launcher.addEventListener('click',()=>kickFallbacks++);
 });
 await page.waitForFunction(()=>document.getElementById('search-fixture-field').hasAttribute('data-kr-search-field'));
 const field=page.locator('#search-fixture-field'),outside=page.locator('#search-fixture-outside'),launcher=page.getByTestId('navbar-search');
 await native.click();await native.fill('remote');await palette.getByText('Remote Host',{exact:true}).waitFor();
 await outside.click();await palette.waitFor({state:'hidden'});
 assert.equal(await outside.evaluate(node=>document.activeElement===node),true,'click-away keeps focus on the clicked control');
 assert.equal(await native.inputValue(),'remote');
 await field.click({position:{x:3,y:3}});await palette.getByText('Remote Host',{exact:true}).waitFor();
 await field.getByRole('button',{name:'Clear search'}).click();assert.equal(await native.inputValue(),'');
 await native.fill('remote');await palette.getByText('Remote Host',{exact:true}).waitFor();
 await outside.click();await palette.waitFor({state:'hidden'});
 await launcher.click();await palette.getByText('Remote Host',{exact:true}).waitFor();
 assert.equal(await palette.getAttribute('data-search-mode'),'floating');
 assert.equal(await input.inputValue(),'remote');
 assert.equal(await page.evaluate(()=>kickFallbacks),0,'click-around never hands the query back to Kick');
 await input.press('Escape');await palette.waitFor({state:'hidden'});
 await launcher.evaluate(node=>{node.removeAttribute('data-testid');node.setAttribute('aria-label','Search');node.closest('nav').setAttribute('data-header-scroll-nav','true');});
 await page.locator('nav[data-header-scroll-nav] button[aria-label="Search"]').click();await palette.waitFor({state:'visible'});assert.equal(await palette.getAttribute('data-search-mode'),'floating','new Kick search launcher opens our utility panel');assert.equal(await page.evaluate(()=>kickFallbacks),0);await input.press('Escape');
 await page.evaluate(()=>document.documentElement.dataset.krSearchReady='false');await page.locator('nav[data-header-scroll-nav] button[aria-label="Search"]').click();await palette.waitFor({state:'visible'});assert.equal(await page.evaluate(()=>kickFallbacks),0,'content-world launcher works even without the page bridge');await input.press('Escape');await page.evaluate(()=>document.documentElement.dataset.krSearchReady='true');
 await page.locator('nav[data-header-scroll-nav] button[aria-label="Search"]').evaluate(node=>node.remove());
 await page.evaluate(()=>{const field=document.getElementById('search-fixture-field');field.replaceWith(field.querySelector('input'));for(const selector of ['#search-fixture-outside','[data-testid="navbar-search"]'])document.querySelector(selector)?.remove();});

 async function enableExtension(enabled){
  if(engine==='chromium'){const worker=context.serviceWorkers().find(worker=>worker.url().startsWith('chrome-extension:'));await worker.evaluate(async enabled=>{const {settings}=await chrome.storage.local.get('settings');await chrome.storage.local.set({settings:{...settings,enabled}});},enabled);}
  else await page.evaluate(async enabled=>{const {settings}=await browser.storage.local.get('settings');await browser.storage.local.set({settings:{...settings,enabled}});},enabled);
 }
 await enableExtension(false);await page.waitForFunction(()=>!document.querySelector('nav input').hasAttribute('data-kr-native-search'));const nativeBefore=await page.evaluate(()=>nativeSearchEvents);await native.fill('native-only');assert.ok(await page.evaluate(()=>nativeSearchEvents)>nativeBefore,'disabling restores native event handling');assert.equal(await palette.isVisible(),false);
 await enableExtension(true);await page.waitForFunction(()=>document.querySelector('nav input').hasAttribute('data-kr-native-search'));

 await page.keyboard.press('Alt+k');
 const beforeShort=requests.length;await input.fill('jj');await palette.getByText('Type at least 3 characters to search all channels.',{exact:true}).waitFor();await page.waitForTimeout(220);assert.equal(requests.length,beforeShort,'short global queries never hit the rejecting endpoint');assert.equal(await palette.getByRole('button',{name:'Retry',exact:true}).count(),0);
 const unscopedRequests=requests.length;await input.fill('type:clips');await palette.getByText('Choose a channel to browse clips.',{exact:true}).waitFor();await page.waitForTimeout(280);assert.equal(requests.length,unscopedRequests,'an unscoped media tab makes no request');
 await input.fill('remote');await palette.locator('#channel-results').getByRole('option').filter({hasText:'Remote Host'}).waitFor();
 await palette.locator('#search-advanced-toggle').click();
 const originalSearchStyle=await palette.getAttribute('style');
 for(const [width,height]of [[680,680],[420,560],[360,520]]){
  await palette.evaluate((node,size)=>{node.style.width=size[0]+'px';node.style.height=size[1]+'px';},[width,height]);
  const geometry=await palette.evaluate(node=>{const box=n=>{const r=n.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right};};return {toolbar:box(node.querySelector('.search-sort')),advanced:box(node.querySelector('#search-advanced-panel')),results:box(node.querySelector('.results')),footer:box(node.querySelector('.footer')),panel:box(node)};});
  assert.ok(geometry.toolbar.bottom<=geometry.advanced.top,'sort toolbar stays above Advanced');assert.ok(geometry.advanced.bottom<=geometry.results.top,'Advanced never overlaps results');assert.ok(geometry.advanced.left>=geometry.panel.left&&geometry.advanced.right<=geometry.panel.right,'Advanced stays within the search window');assert.ok(geometry.results.bottom<=geometry.footer.top+1,'results stay above the footer');
 }
 await palette.evaluate((node,style)=>node.setAttribute('style',style),originalSearchStyle);
 await palette.getByRole('textbox',{name:'Search category',exact:true}).fill('IRL');await palette.getByRole('textbox',{name:'Search category',exact:true}).press('Tab');await palette.getByRole('textbox',{name:'Search category',exact:true}).fill('');await palette.getByRole('textbox',{name:'Search category',exact:true}).press('Tab');await palette.locator('#search-advanced-toggle').click();
 const mediaTabRequests=requests.length;const remoteAvatar=palette.locator('#channel-results').getByRole('option').filter({hasText:'Remote Host'}).locator('.avatar');await remoteAvatar.locator('img').evaluate(image=>image.decode());const avatarBox=await remoteAvatar.boundingBox(),photoBox=await remoteAvatar.locator('img').boundingBox();assert.equal(avatarBox.width,42);assert.equal(avatarBox.height,42);assert.deepEqual(photoBox,avatarBox,'portrait images stay inside the fixed avatar circle');
 await palette.getByRole('button',{name:'Clips',exact:true}).click();assert.equal(await palette.getByRole('textbox',{name:'Search channel',exact:true}).inputValue(),'remotehost','media tabs carry the matching channel without retyping');
 await palette.getByRole('button',{name:'VODs',exact:true}).click();assert.equal(await palette.getByRole('textbox',{name:'Search channel',exact:true}).inputValue(),'remotehost');assert.equal(await input.inputValue(),'','the query field is free to search titles');
 await page.waitForTimeout(280);assert.ok(requests.length>mediaTabRequests,'switching media tabs loads the carried channel catalog');
 await input.fill('clips:cobbruvs');await palette.locator('#channel-results').getByRole('option').filter({hasText:'Road trip one'}).waitFor();await palette.getByRole('button',{name:'VODs',exact:true}).click();assert.equal(await palette.getByRole('textbox',{name:'Search channel',exact:true}).inputValue(),'cobbruvs','explicit channel scopes survive type changes');
 await palette.getByRole('button',{name:'Clips',exact:true}).click();

 await palette.getByRole('textbox',{name:'Search channel',exact:true}).fill('cobbruvs');await palette.getByRole('textbox',{name:'Search channel',exact:true}).press('Enter');
 await palette.locator('#channel-results').getByRole('option').filter({hasText:'Road trip one'}).waitFor();
 await palette.getByRole('combobox',{name:'Search sort',exact:true}).selectOption('views');assert.match(await input.inputValue(),/sort:views/);
 await palette.getByRole('button',{name:'Channels',exact:true}).click();
 async function cancelBack(result){
  const source=await result.boundingBox(),target=await page.locator('main').boundingBox(),query=await input.inputValue(),before=requests.filter(url=>(url.includes('/api/v2/clips/')||url.includes('/api/v1/video/'))||url.includes('/videos/'+vod)).length;
  await page.mouse.move(source.x+30,source.y+20);await page.mouse.down();await page.mouse.move(source.x+100,source.y+20,{steps:6});await page.mouse.move(target.x+80,target.y+120,{steps:8});await page.locator('#kr-multi-drop').waitFor();
  await page.mouse.move(source.x+30,source.y+20,{steps:8});await page.mouse.up();await page.locator('#kr-multi-drop').waitFor({state:'detached'});
  assert.equal(await palette.isVisible(),true,'returning a drag keeps search open');assert.equal(await input.inputValue(),query);assert.equal(await page.locator('#kr-multi-root').count(),0,'cancelled drag adds no workspace');assert.equal(new URL(page.url()).pathname,'/aurora');
  assert.equal(requests.filter(url=>(url.includes('/api/v2/clips/')||url.includes('/api/v1/video/'))||url.includes('/videos/'+vod)).length,before,'cancelled drag fetches no media');
 }
 await input.fill('remote');await palette.locator('#channel-results').getByRole('option').filter({hasText:'Remote Host'}).waitFor();assert.equal(await palette.locator('#channel-results').getByRole('option').count(),1,'global channels outside the sidebar appear');assert.match(await palette.locator('.live-status').textContent(),/1.2K/i);assert.equal(await palette.locator('#pin-channel,#add-multi,#search-live,#search-context').count(),0);
 await input.fill('slow');await page.waitForTimeout(280);await input.fill('fast');await palette.locator('#channel-results').getByRole('option').filter({hasText:'fast'}).waitFor();await page.waitForTimeout(800);assert.equal(await palette.locator('#channel-results').getByRole('option').filter({hasText:'slow'}).count(),0,'stale responses never replace newer results');
 await input.fill('clips:cobbruvs "road trip" creator:clipper sort:views views:>100 after:2026-10-01');
 const clipOptions=palette.locator('#channel-results').getByRole('option'),firstClip=clipOptions.filter({hasText:'Road trip one'});
 await firstClip.waitFor();assert.equal(await clipOptions.count(),1);
 const firstClipNode=await firstClip.elementHandle();
 await palette.getByRole('button',{name:'Load more clips',exact:true}).click();
 await clipOptions.filter({hasText:'Road trip two'}).waitFor();
 assert.equal(await clipOptions.count(),2);assert.match(await clipOptions.first().textContent(),/Road trip two/);
 assert.equal(await firstClip.evaluate((node,previous)=>node===previous,firstClipNode),true,'loading and sorting another page preserves the existing option node');
 assert.equal(await firstClip.getAttribute('aria-selected'),'true','the selected clip stays selected when its position changes');
 assert.equal(await input.getAttribute('aria-activedescendant'),await firstClip.getAttribute('id'));
 assert.equal(await palette.getByRole('button',{name:'Load more clips',exact:true}).count(),0);assert.ok(requests.some(url=>new URL(url).searchParams.get('cursor')==='{"id":"next&safe"}'));
 await input.fill('vods:xqc "road trip" duration:>3600');await palette.locator('#channel-results').getByRole('option').filter({hasText:'Road trip recording'}).waitFor();assert.match(await palette.locator('#channel-results').getByRole('option').textContent(),/2:03:04/);assert.equal(await page.evaluate(()=>window.catalogScriptRan),undefined,'catalog HTML is parsed without executing scripts');
 const count=requests.length;await input.fill('clips:../../bad');await palette.locator('#search-status[data-error="true"]').waitFor();await page.waitForTimeout(300);assert.equal(requests.length,count,'invalid commands make no request');
 await input.fill('broken');await palette.getByRole('button',{name:'Retry',exact:true}).waitFor();broken=false;await palette.getByRole('button',{name:'Retry',exact:true}).click();await palette.locator('#channel-results').getByRole('option').filter({hasText:'broken'}).waitFor();
 await input.fill('remote');const remote=palette.locator('#channel-results').getByRole('option').filter({hasText:'Remote Host'});await remote.waitFor();await mkdir('artifacts',{recursive:true});await palette.screenshot({path:`artifacts/${engine}-global-search.png`});
 await cancelBack(remote);
 const from=await remote.boundingBox(),main=await page.locator('main').boundingBox();await page.mouse.move(from.x+30,from.y+20);await page.mouse.down();await page.mouse.move(from.x+90,from.y+20,{steps:6});await page.mouse.move(main.x+180,main.y+120,{steps:10});await page.locator('#kr-multi-drop').waitFor();assert.equal(await palette.evaluate(node=>node.matches(':modal')),false,'the modal no longer blocks dropping on the workspace');assert.equal(await page.locator('#kr-multi-root').count(),0,'drag preview does not start players');await page.mouse.up();
 const multi=page.locator('#kr-multi-root');await multi.locator('iframe[name="kick-refined-full:remotehost"],iframe[src*="player.kick.com/remotehost"]').waitFor();assert.equal(new URL(page.url()).pathname,'/aurora','dragging never navigates away from the current stream');await palette.waitFor({state:'hidden'});await multi.getByRole('button',{name:'Close multiview',exact:true}).click();
 // Search should remain usable when both chat-media preferences suppress chat cards.
 const settingsTarget = engine === 'chromium' ? context.serviceWorkers()[0] : page;
 await settingsTarget.evaluate(async () => {
   const local = (globalThis.browser || chrome).storage.local;
   const {settings} = await local.get('settings');
   await local.set({settings: {...settings, chatClips: false, textOnly: true}});
 });
 await page.waitForFunction(() => document.documentElement.dataset.krTextOnly === 'true');
 for(const [query,title,kind]of [['clips:cobbruvs','Road trip one','clip'],['vods:xqc','Road trip recording','vod']]){
  await page.keyboard.press('Alt+k');await input.fill(query);const result=palette.locator('#channel-results').getByRole('option').filter({hasText:title});await result.waitFor();const before=requests.filter(url=>(url.includes('/api/v2/clips/')||url.includes('/api/v1/video/'))||url.includes('/videos/'+vod)).length;await cancelBack(result);
  const source=await result.boundingBox(),target=await page.locator('main').boundingBox();await page.mouse.move(source.x+30,source.y+20);await page.mouse.down();await page.mouse.move(source.x+90,source.y+20,{steps:6});await page.mouse.move(target.x+180,target.y+120,{steps:10});await page.locator('#kr-multi-drop').waitFor();assert.equal(requests.filter(url=>(url.includes('/api/v2/clips/')||url.includes('/api/v1/video/'))||url.includes('/videos/'+vod)).length,before,'dragging does not fetch playback metadata');await page.mouse.up();await palette.waitFor({state:'hidden'});
  const tile=multi.locator('.multi-tile[data-kind="'+kind+'"]');await tile.waitFor();await tile.locator('video').waitFor();await page.waitForFunction(kind=>{const host=document.querySelector('#kr-multi-root');const tile=host?.shadowRoot.querySelector('.multi-tile[data-kind="'+kind+'"]');return tile?.querySelector('.kr-chat-clip')?.shadowRoot.querySelector('video')?.readyState>=2;},kind);assert.equal(new URL(page.url()).pathname,'/aurora');
  const wasFeatured=await tile.getAttribute('data-featured');if(kind==='clip')await tile.locator('.multi-clip-badge').dblclick();else await tile.getByRole('button',{name:/Focus vod /}).click();assert.equal(await tile.getAttribute('data-featured'),String(wasFeatured!=='true'));await tile.getByRole('button',{name:new RegExp('Pop out '+kind+' ')}).click();await page.locator('.kr-clip-floating video').waitFor();await tile.getByRole('button',{name:new RegExp('Remove '+kind+' ')}).click();await tile.waitFor({state:'detached'});if(await multi.isVisible())await multi.getByRole('button',{name:'Close multiview',exact:true}).click();
 }
 // Recorded media also works without dragging.
 await page.keyboard.press('Alt+k');await input.fill('clips:cobbruvs');await palette.locator('#channel-results').getByRole('option').filter({hasText:'Road trip one'}).waitFor();await input.press('Shift+Enter');await palette.waitFor({state:'hidden'});await multi.locator('.multi-tile[data-kind=clip]').waitFor();await multi.getByRole('button',{name:'Close multiview',exact:true}).click();
 if (engine === 'chromium') {
   const stored = await settingsTarget.evaluate(() => chrome.storage.local.get('multiview'));
   assert.ok(stored.multiview.channels.includes('remotehost'), 'temporary playback preserves the last stream workspace');
 }
 // A clip and recording must keep independent decoders, including across popout.
 async function dragMedia(query,title){
  await page.keyboard.press('Alt+k');await input.fill(query);const result=palette.locator('#channel-results').getByRole('option').filter({hasText:title});await result.waitFor();const a=await result.boundingBox(),b=await page.locator('main').boundingBox();await page.mouse.move(a.x+30,a.y+20);await page.mouse.down();await page.mouse.move(a.x+90,a.y+20,{steps:6});await page.mouse.move(b.x+180,b.y+120,{steps:10});await page.locator('#kr-multi-drop').waitFor();await page.mouse.up();await palette.waitFor({state:'hidden'});
 }
 await dragMedia('clips:cobbruvs','Road trip one');const clipTile=multi.locator('[data-kind="clip"].multi-tile'),clipVideo=clipTile.locator('video');await clipVideo.waitFor();await clipVideo.evaluate(async video=>{video.loop=true;await video.play();});const original=await clipVideo.elementHandle();
 await dragMedia('vods:xqc','Road trip recording');const vodTile=multi.locator('[data-kind="vod"].multi-tile'),vodVideo=vodTile.locator('video');await vodVideo.waitFor();await vodVideo.evaluate(async video=>{video.loop=true;await video.play();});
 assert.equal(await clipVideo.evaluate((video,original)=>video===original&&video.isConnected&&!video.paused,original),true,'adding a VOD keeps the existing clip playing');
 await vodTile.getByRole('button',{name:/Focus vod /}).click();assert.equal(await clipVideo.evaluate(video=>video.muted&&!video.paused),true,'focusing another tile mutes the clip without stopping it');
 await multi.locator('#multi-mix').evaluate(button=>{if(button.getAttribute('aria-pressed')!=='true')button.click();});await clipTile.getByRole('button',{name:/Audio for clip /}).click();assert.equal(await clipVideo.evaluate(video=>video.muted),false);assert.equal(await vodVideo.evaluate(video=>video.muted),false,'mixing permits both media audio sources');
 await clipTile.getByRole('button',{name:new RegExp('Pop out clip ')}).click();const floating=page.locator('.kr-clip-floating');assert.equal(await floating.locator('video').evaluate((video,original)=>video===original,original),true,'popout does not rebuild a workspace player');assert.equal(await vodVideo.evaluate(video=>!video.paused),true,'the recording keeps playing during clip popout');await floating.getByRole('button',{name:'Return clip to workspace',exact:true}).click();
 await vodTile.getByRole('button',{name:new RegExp('Remove vod ')}).click();assert.equal(await clipVideo.evaluate(video=>!video.paused),true,'closing a recording leaves the clip playing');await multi.getByRole('button',{name:'Close multiview',exact:true}).click();
 await page.keyboard.press('Alt+k');await input.fill('vods:xqc "road trip"');await palette.locator('#channel-results').getByRole('option').filter({hasText:'Road trip recording'}).waitFor();await input.press('Enter');await page.waitForURL(`https://kick.com/xqc/videos/${vod}`);
 assert.deepEqual(errors,[]);console.log(`${engine}: global search, query filters, stale-request cancellation, clip pagination, current VOD catalog, retry, native-bar integration/popout handoff, reversible input ownership, floating move/resize, visible filters, cancel-back drags, watch-together actions and navigation passed`);
}finally{await context.close();await browser?.close();}


