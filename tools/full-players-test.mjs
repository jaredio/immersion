import {kickIdleScripts} from './kick-content-scripts.mjs';
import playwright from 'playwright';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';

const root=process.cwd(),engine=process.env.KR_ENGINE||'chromium';
const media=`data:audio/wav;base64,${(await readFile('tests/silence.wav')).toString('base64')}`;
const fixture=(await readFile('tests/fixture.html','utf8')).replace('</body>',`<script>${await readFile('tests/design-fixture.js','utf8')}</script></body>`);
function installSeekPreview(wrapped){
 const bar=document.querySelector('.z-controls.bottom-0');
 const input=bar.querySelector('[aria-label="Playback timeline"]')||document.createElement('input');
 input.type='range';input.setAttribute('aria-label','Playback timeline');
 const seekbar=document.createElement('div');seekbar.className='group/seekbar';seekbar.style.height='20px';
 seekbar.innerHTML=`<div class="absolute" style="position:absolute;top:10px;width:100%;pointer-events:none">
   <span class="tabular-nums" style="position:absolute;top:-40px;font-size:18px">-04:06:14</span>
   <div class="absolute" style="position:absolute;inset:-150px 0 auto;height:101px">
     <div data-storyboard-frame aria-hidden="true" class="overflow-hidden" style="position:absolute;inset:0 auto auto 0;height:100%;overflow:hidden;border:1px solid white">
       <div style="height:100%;aspect-ratio:16/9"><div style="position:relative;height:100%;overflow:hidden;aspect-ratio:16/9">
         <img alt="" style="position:absolute;width:400%;height:auto;left:-200%;top:-100%" />
       </div></div>
     </div>
   </div>
   <div data-legacy-frame aria-hidden="true" class="overflow-hidden" hidden style="position:absolute;top:-150px;height:101px"><div style="height:100%;aspect-ratio:16/9"></div></div>
   <img class="object-none" alt="" hidden style="position:absolute;top:-150px;width:180px;height:101px;object-fit:none;object-position:-180px -101px">
 </div>`;
 if(wrapped){
   const host=document.createElement('div');host.append(seekbar);bar.prepend(host);
   seekbar.style.cssText+=';position:relative;width:calc(100% - 24px);margin-inline:12px';
 }else bar.prepend(seekbar);
 input.style.cssText='inset:0;width:100%;height:20px;margin:0';
 seekbar.append(input);
 seekbar.addEventListener('pointermove',event=>{
   const {left,width}=seekbar.getBoundingClientRect(),overlay=seekbar.firstElementChild;
   const storyboard=overlay.querySelector('[data-storyboard-frame]');
   for(const item of [overlay.firstElementChild,storyboard,overlay.querySelector('[data-legacy-frame]'),overlay.querySelector('.object-none')]){
     if(!item)continue;
     const x=Math.max(0,Math.min(width-item.offsetWidth,event.clientX-left-item.offsetWidth/2));
     item.style.transform=`translateX(${x}px)`;
   }
 });
}
const fullFixture=slug=>`<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#202027;color:white;font:14px system-ui}nav{height:70px}main{margin-left:200px}.channel-player{position:relative;height:400px}.video-shell{height:100%;position:relative}.video-shell video{width:100%;height:100%;background:#202832}.z-controls{position:absolute;bottom:0;left:0;width:100%;display:flex;gap:6px;align-items:center;padding:8px}button{color:white;background:#333;cursor:pointer}.z-controls{box-sizing:border-box}.z-controls input[aria-label="Native volume"]{min-width:20px;width:40px;flex:1}.z-controls input[aria-label="Playback timeline"]{position:absolute;left:8px;bottom:100%;width:calc(100% - 16px)}aside{position:fixed;right:0;top:0}#clip-dialog{position:fixed;right:10px;top:20px;background:#222;z-index:30}</style></head><body><nav id="page-nav">Full Kick navigation</nav><div id="application"><aside id="page-sidebar">Sidebar</aside><main><div id="injected-channel-player" class="channel-player"><div class="video-shell"><video id="video-player" src="${media}" loop autoplay muted playsinline></video><div class="z-controls bottom-0"><button data-action="pause">Pause</button><input aria-label="Native volume" type="range" min="0" max="100" value="100"><input aria-label="Playback timeline" type="range" min="0" max="100" value="0"><button data-action="quality" aria-label="Quality" aria-haspopup="menu">Quality</button><button data-action="clip">Clip</button></div></div></div><section id="channel-content"><h1>${slug}</h1>Channel details</section></main><aside id="channel-chatroom"><header>Chat</header><div id="chatroom-messages">Hidden native chat</div></aside></div><script>
 window.playerMarkup=document.querySelector('#injected-channel-player').outerHTML;window.qualitySelections=0;
 document.addEventListener('click',event=>{const action=event.target.dataset.action,video=document.querySelector('video');if(action==='pause'){video.paused?video.play():video.pause();}if(action==='quality'){const portal=document.createElement('div');portal.setAttribute('data-radix-popper-content-wrapper','');portal.id='quality-portal';portal.style.cssText='position:fixed;right:12px;top:25px;z-index:30;background:#24242c;padding:12px';portal.innerHTML='<div role="menu"><button data-action="1080p">1080p</button></div>';document.body.append(portal);}if(action==='1080p'){qualitySelections++;document.getElementById('quality-portal').remove();}if(action==='clip'){const dialog=document.createElement('div');dialog.id='clip-dialog';dialog.setAttribute('role','dialog');dialog.textContent='Native clip dialog';document.body.append(dialog);}});
 document.addEventListener('input',event=>{const video=document.querySelector('video');if(event.target.getAttribute('aria-label')==='Native volume'){video.volume=Number(event.target.value)/100;video.muted=false;}if(event.target.getAttribute('aria-label')==='Playback timeline')video.currentTime=video.duration*Number(event.target.value)/100;});
 window.followChanges=[];
 function renderFollow(following){
   const button=document.createElement('button');button.dataset.testid='follow-button';
   button.setAttribute('aria-label',following?'Siguiendo':'Follow');
   button.innerHTML='<svg data-ds-icon="'+(following?'HeartFilled':'HeartOutline')+'"></svg>';
   button.onclick=()=>{
     if(!following){
       button.disabled=true;
       setTimeout(()=>{followChanges.push(true);renderFollow(true);},50);
       return;
     }
     const backdrop=document.createElement('div'),confirm=document.createElement('div');
     backdrop.className='fixed inset-0 z-alert-dialog';backdrop.dataset.modalWindow='1';
     backdrop.style.cssText='position:fixed;inset:0;z-index:49;background:#0009';
     confirm.className='z-alert-dialog';confirm.dataset.modalWindow='1';confirm.dataset.nosnippet='';
     confirm.setAttribute('role','alertdialog');confirm.setAttribute('aria-labelledby','unfollow-title');
     confirm.style.cssText='display:grid;gap:16px;padding:24px;position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:50;background:#222';
     confirm.innerHTML='<div><h2 id="unfollow-title" style="margin:0">Unfollow ${slug}<div><button aria-label="Close">×</button></div></h2><span>Are you sure you want to unfollow ${slug}?</span></div><div style="display:flex;flex-direction:column-reverse;gap:8px"><button style="height:40px;background:#383b40">Cancel</button><button class="bg-critical-bg-default" style="height:40px;background:#ea0044">Unfollow</button></div>';
     const [close,cancel,unfollow]=confirm.querySelectorAll('button');
     const dismiss=()=>{confirm.remove();backdrop.remove();};
     close.onclick=cancel.onclick=dismiss;
     unfollow.onclick=()=>{followChanges.push(false);renderFollow(false);dismiss();};
     document.body.append(backdrop,confirm);
   };
   const header=document.getElementById('channel-content'),previous=header.querySelector('[data-testid="follow-button"]');
   if(previous)previous.replaceWith(button);else header.append(button);
 }
 renderFollow(${slug==='alpha'});
 </script></body></html>`;
let browser,context;
if(engine==='chromium'){
 context=await playwright.chromium.launchPersistentContext(path.join(root,`tmp/full-players-profile-${Date.now()}`),{executablePath:playwright.chromium.executablePath(),headless:true,viewport:{width:1600,height:1000},args:[`--disable-extensions-except=${path.join(root,'dist/chrome')}`,`--load-extension=${path.join(root,'dist/chrome')}`]});
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 await worker.evaluate(async()=>{
  for(let attempt=0;attempt<40;attempt++){
   if(globalThis.chrome?.storage?.local){await chrome.storage.local.clear();return;}
   await new Promise(resolve=>setTimeout(resolve,50));
  }
  throw Error('Extension storage did not initialize');
 });
}else{
 browser=await playwright.firefox.launch({headless:true});context=await browser.newContext({viewport:{width:1600,height:1000}});
 await context.addInitScript(()=>{const values={};window.browser={runtime:{getURL:file=>`https://kick.com/__extension/${file}`},storage:{local:{get:async()=>values,set:async patch=>Object.assign(values,patch)},onChanged:{addListener(){}}}};});

}
try{
 await context.route('https://files.kick.com/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#334438"/></svg>'}));
 await context.route('https://kick.com/**',route=>{
  const url=new URL(route.request().url());
  if(url.pathname.startsWith('/__extension/'))return route.fulfill({path:path.join(root,'extension',url.pathname.split('/').pop())});
  if(['full','clip'].includes(url.searchParams.get('immersion-frame')))return route.fulfill({contentType:'text/html',...(url.pathname==='/blocked'?{headers:{'content-security-policy':"frame-ancestors 'none'"},body:'<h1>Frame blocked</h1>'}:{body:fullFixture(url.pathname.slice(1))})});
  if(url.pathname.startsWith('/api/v2/channels/')){const slug=url.pathname.split('/').pop();return route.fulfill({json:{slug,user:{username:slug,bio:'Channel'},livestream:{is_live:true,start_time:new Date(Date.now()-3*3600000).toISOString(),session_title:`${slug} live`,viewer_count:100,categories:[{name:'IRL'}]}}});}
  if(url.pathname.endsWith('/links'))return route.fulfill({json:[]});
  return route.fulfill({contentType:'text/html',body:fixture});
 });
 await context.route('https://player.kick.com/**',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><video src="${media}" loop autoplay muted></video>`}));
 const page=await context.newPage(),errors=[];page.on('pageerror',error=>{if(engine==='firefox'&&error.message==='RPMGetBoolPref is not defined'&&error.stack?.includes('chrome://global/content/aboutNetError.mjs'))return;errors.push(error.message);});await page.goto('https://kick.com/nightshift');
 if(engine==='firefox'){for(const file of ['theme.css','polish.css'])await page.addStyleTag({path:`extension/${file}`});const manifest=JSON.parse(await readFile('dist/firefox/manifest.json','utf8'));for(const file of kickIdleScripts(manifest))await page.addScriptTag({path:`extension/${file}`});}
 await page.evaluate(()=>{
   const bar=document.createElement('div');bar.className='z-controls bottom-0';bar.style.cssText='position:absolute;inset:auto 0 0';
   const trigger=document.createElement('button');trigger.textContent='Quality';trigger.setAttribute('aria-haspopup','menu');
   trigger.addEventListener('pointerdown',event=>{
     event.preventDefault();
     const portal=document.createElement('div');portal.dataset.radixPopperContentWrapper='';
     portal.style.cssText='position:fixed;transform:translate(0,-200%)';
     portal.innerHTML='<div role="menu" id="main-quality"><button>1080p</button></div>';
     const menu=portal.firstElementChild;trigger.setAttribute('aria-controls',menu.id);
     menu.addEventListener('keydown',event=>{if(event.key==='Escape')portal.remove();});
     menu.firstElementChild.onclick=()=>{window.mainQuality=1080;portal.remove();};
     document.querySelector('.stage').append(portal);
   });
   bar.append(trigger);document.querySelector('.stage').append(bar);
 });
 await page.getByRole('button',{name:'Immersion settings',exact:true}).click();
 await page.getByRole('button',{name:'Multiview',exact:true}).click();const workspace=page.locator('#kr-multi-root');
 const mainGear=page.locator('[data-kr-action=settings]');
 await mainGear.waitFor();
 await mainGear.press('Enter');
 const mainQuality=page.locator('#main-quality[data-kr-player-settings]');
 await mainQuality.getByRole('button',{name:'1080p'}).click();
 assert.equal(await page.evaluate(()=>window.mainQuality),1080,'the workspace gear activates the retained player’s pointerdown trigger');
 await mainGear.click();await mainQuality.waitFor();await mainGear.click();await mainQuality.waitFor({state:'detached'});
 await mainGear.click();await mainQuality.waitFor();await page.mouse.click(1,1);await mainQuality.waitFor({state:'detached'});
 await workspace.getByRole('button',{name:'Manage',exact:true}).click();
 assert.equal(await workspace.getByRole('combobox',{name:'Player mode',exact:true}).inputValue(),'full','new multistreams default to Full Kick players');
 const add=async slug=>{await workspace.getByRole('combobox',{name:'Add channel to multiview',exact:true}).fill(slug);await workspace.getByRole('button',{name:'Add stream',exact:true}).click();};
 await add('alpha');await add('beta');
 const frameFor=slug=>page.frames().find(frame=>frame.url().includes(`/${slug}?immersion-frame=full`));
 await workspace.getByRole('group',{name:'Switch stream details'}).getByRole('button',{name:'beta',exact:true}).click();
 await workspace.locator('.channel-pool-title').filter({hasText:'beta live'}).waitFor();
 await page.evaluate(()=>{const root=document.getElementById('kr-multi-root').shadowRoot;window.keptDirectoryCard=root.querySelector('.multi-channel-card[data-channel="beta"]').closest('.channel-panel');window.keptChatOption=root.querySelector('#multi-chat-channel option[value="beta"]');});
 await workspace.getByRole('combobox',{name:'Multiview layout',exact:true}).selectOption('columns');
 assert.equal(await workspace.getByRole('slider',{name:'Featured stream size'}).count(),0,'featured width applies only to focus layout');
 assert.equal(await workspace.locator('[data-channel-pool] .channel-pool-avatar').count(),3,'Columns also shows the stream pool');
 assert.equal(await page.evaluate(()=>{const root=document.getElementById('kr-multi-root').shadowRoot;return keptDirectoryCard===root.querySelector('.multi-channel-card[data-channel="beta"]').closest('.channel-panel')&&keptChatOption===root.querySelector('#multi-chat-channel option[value="beta"]');}),true,'unrelated layout updates preserve directory cards and chat options');
 await workspace.getByRole('combobox',{name:'Multiview layout',exact:true}).selectOption('grid');
 await workspace.locator('.multi-player-loading:visible').waitFor({state:'detached'}).catch(()=>{});
 for(const slug of ['alpha','beta']){
  const frame=frameFor(slug);assert.ok(frame,`${slug} uses the full channel page`);
  if(engine==='firefox'){await frame.waitForSelector('video',{state:'attached'});await frame.addStyleTag({path:'extension/polish.css'});for(const file of ['stream-clock.js','performance.js','player-dom.js','full-player-frame.js','player-controls.js','player-frame.js'])await frame.addScriptTag({path:`extension/${file}`});}
  await frame.waitForSelector('[data-kr-full-player-root]');await frame.waitForFunction(()=>document.querySelector('video')?.readyState>=2);
  await frame.waitForFunction(()=>document.querySelector('[data-kr-elapsed]')?.textContent?.startsWith('3:'));assert.match(await frame.locator('[data-kr-elapsed]').textContent(),/^3:\d{2}:\d{2}$/,'new players show total broadcast uptime');
  assert.equal(await frame.locator('#kr-root,#kr-multi-root').count(),0,'full frames do not recursively create Immersion workspaces');
  for(const selector of ['#page-nav','#page-sidebar','#channel-content','#channel-chatroom'])assert.equal(await frame.locator(selector).isVisible(),false,`${selector} is hidden in the player-only frame`);
  const geometry=await frame.locator('[data-kr-full-player-root]').evaluate(node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,viewportWidth:innerWidth,viewportHeight:innerHeight};});
  assert.ok(Math.abs(geometry.x)<1&&Math.abs(geometry.y)<1&&Math.abs(geometry.width-geometry.viewportWidth)<2&&Math.abs(geometry.height-geometry.viewportHeight)<2,'the full player fills its pane');
  await frame.getByRole('button',{name:'Quality',exact:true}).click();await frame.getByRole('button',{name:'1080p',exact:true}).click();assert.equal(await frame.evaluate(()=>qualitySelections),1,'native quality menu remains interactive');
  await frame.getByRole('button',{name:'Clip',exact:true}).click();await frame.locator('#clip-dialog').waitFor();assert.equal(await page.locator('#kr-clip-studio-root').count(),0,'clipping uses the native editor');await frame.locator('#clip-dialog').evaluate(node=>node.remove());
  await frame.getByRole('slider',{name:'Playback timeline',exact:true}).fill('50');assert.ok(await frame.locator('video').evaluate(video=>video.currentTime>0),'native timeline keeps its seeking handler');
  if(slug==='beta'){
   await frame.evaluate(()=>{document.querySelector('[data-action=quality]').remove();const overlay=document.createElement('div');overlay.className='z-controls top-0';overlay.innerHTML='<button data-action="quality" aria-label="Quality" aria-haspopup="menu">Quality</button><button aria-label="Pause">Pause</button>';document.querySelector('#injected-channel-player').append(overlay);});
   await frame.locator('.z-controls.top-0 [data-kr-unified-source]').first().waitFor({state:'attached'});assert.equal(await frame.locator('.z-controls.top-0').isVisible(),false,'compact top controls do not duplicate the shared strip');
   await frame.getByRole('button',{name:'Quality',exact:true}).click();await frame.getByRole('button',{name:'1080p',exact:true}).click();assert.equal(await frame.evaluate(()=>qualitySelections),2,'a native action from the compact top overlay works through the same bottom strip');
  }
 }
 const alpha=frameFor('alpha'),beta=frameFor('beta');
 const alphaTile=workspace.locator('.multi-tile[data-channel=alpha]'),betaTile=workspace.locator('.multi-tile[data-channel=beta]');
 const toolbar=workspace.getByRole('group',{name:'Workspace toolbar',exact:true});
 const chatToggle=toolbar.getByRole('button',{name:'Chat',exact:true});
 const chatLink=toolbar.getByRole('link',{name:'Open chat in a new tab'});
 assert.match(await chatLink.getAttribute('href'),/\/popout\/nightshift\/chat$/);
 await chatToggle.click();
 assert.equal(await chatToggle.getAttribute('aria-pressed'),'false');
 await page.locator('#channel-chatroom').waitFor({state:'hidden'});
 await chatToggle.click();
 assert.equal(await chatToggle.getAttribute('aria-pressed'),'true');
 await page.locator('#channel-chatroom').waitFor({state:'visible'});
 await toolbar.getByRole('button',{name:'Fullscreen multiview',exact:true}).click();
 await toolbar.getByRole('button',{name:'Exit workspace fullscreen',exact:true}).click();
 await toolbar.getByRole('button',{name:'Fullscreen multiview',exact:true}).waitFor();
 await workspace.getByRole('button',{name:'Hide settings bar',exact:true}).click();
 assert.equal(await toolbar.getByRole('button',{name:'Close multiview',exact:true}).isVisible(),true);
 assert.equal(await workspace.locator('.multi-options').isVisible(),false);
 await toolbar.getByRole('button',{name:'Show settings bar',exact:true}).click();
 assert.equal(await workspace.locator('.multi-options').isVisible(),true,'expanding the toolbar restores the Manage panel');
 const manageCaption=toolbar.getByRole('button',{name:'Manage',exact:true}).locator('.multi-action-label');
 assert.equal(await manageCaption.isVisible(),true);
 await toolbar.evaluate(node=>{node.style.width='310px';});
 assert.equal(await manageCaption.isVisible(),false,'narrow toolbars retain compact icon buttons with accessible names');
 assert.ok(await toolbar.evaluate(node=>{
   const bounds=node.getBoundingClientRect();
   return [...node.querySelectorAll('button,select,a[href]')].filter(control=>control.getClientRects().length).every(control=>{
     const rect=control.getBoundingClientRect();
     return rect.left>=bounds.left&&rect.right<=bounds.right&&rect.bottom<=bounds.bottom;
   });
 }),'narrow toolbar controls stay within the toolbar bounds');
 await toolbar.evaluate(node=>{node.style.removeProperty('width');});
 if(engine==='chromium'){
   const cdp=await context.newCDPSession(page);
   try{
     await cdp.send('Browser.setPermission',{permission:{name:'clipboard-write',allowWithoutSanitization:false},setting:'denied',origin:'https://kick.com'});
     assert.equal(await page.evaluate(async()=> (await navigator.permissions.query({name:'clipboard-write'})).state),'denied');
     const addField=workspace.getByRole('combobox',{name:'Add channel to multiview'});
     await addField.fill('draft-channel');
     await workspace.getByRole('button',{name:'Copy link',exact:true}).click();
     const shareField=workspace.getByRole('textbox',{name:'Workspace link',exact:true});
     await shareField.waitFor();
     assert.equal(new URL(await shareField.inputValue()).searchParams.get('refined-multi'),'nightshift,alpha,beta');
     assert.equal(await shareField.evaluate(input=>input.readOnly&&input.selectionStart===0&&input.selectionEnd===input.value.length),true);
     assert.equal(await addField.inputValue(),'draft-channel','manual copying preserves the add-stream draft');
     await addField.clear();
   }finally{await cdp.send('Browser.resetPermissions');await cdp.detach();}
 }
 await page.evaluate(installSeekPreview,true);
 await alpha.evaluate(installSeekPreview,false);
 const seekbar=alpha.locator('[data-kr-native-timeline][class~="group/seekbar"]');
 const verifySeekPreview=async (thumbnail='[data-storyboard-frame]',timeline=seekbar)=>{
   await timeline.scrollIntoViewIfNeeded();
   const track=await timeline.boundingBox(),preview=timeline.locator(thumbnail),time=timeline.locator('.tabular-nums');
   assert.ok(await time.evaluate(node=>parseFloat(getComputedStyle(node).fontSize)<=12),'the timestamp uses the workspace control scale');
   for(const fraction of [.02,.43,.98]){
     const x=track.x+track.width*fraction;
     await page.mouse.move(x,track.y+track.height/2);
     const box=await preview.boundingBox(),label=await time.boundingBox();
     assert.ok(box.width<=Math.min(182,track.width*.24),`thumbnail fits the tile (${box.width} of ${track.width})`);
     assert.ok(box.width>20&&label.width>20,'both preview elements have visible dimensions');
     const half=Math.max(box.width,label.width)/2;
     const center=Math.max(track.x+half,Math.min(track.x+track.width-half,x));
     for(const overlay of [box,label])assert.ok(Math.abs(overlay.x+overlay.width/2-center)<2,`the thumbnail and timestamp share an anchor at ${fraction}`);
     const gap=label.y-box.y-box.height;
     assert.ok(gap>0&&gap<7&&label.y+label.height<track.y+track.height,'thumbnail and timestamp stack just above the timeline');
     assert.ok(await preview.evaluate(node=>{
       const player=node.closest('[data-kr-full-player-root],[data-kr-native-player]');
       return node.getBoundingClientRect().top>=player.getBoundingClientRect().top-1;
     }),'the thumbnail stays below the top of the player');
   }
 };
 await verifySeekPreview();
 await verifySeekPreview('[data-storyboard-frame]',page.locator('[data-kr-native-timeline] [class~="group/seekbar"]'));
 const betaBar=beta.locator('.z-controls.bottom-0'),betaFallback=betaTile.locator('.multi-tile-controls');
 await betaFallback.waitFor({state:'hidden'});
 await beta.evaluate(()=>{
   window.waitingForControls=true;
   document.addEventListener('kick-refined:surface-ready',event=>{
     if(waitingForControls&&event.target.matches('.z-controls.bottom-0'))event.preventDefault();
   },true);
   window.originalVideo=document.querySelector('video');
   const parsed=new DOMParser().parseFromString(playerMarkup,'text/html');
   document.querySelector('.z-controls.bottom-0').replaceWith(parsed.querySelector('.z-controls.bottom-0'));
 });
 await betaTile.hover();
 await workspace.locator('.multi-tile[data-channel=beta]:not([data-native-chrome])').waitFor({timeout:2000});
 assert.equal(await betaFallback.isVisible(),false,'the workspace fallback stays hidden when hovering a rebuilding full player');
 assert.equal(await betaBar.isVisible(),false,'an unhydrated replacement never exposes Kick’s raw buttons');
 await beta.evaluate(()=>{waitingForControls=false;});
 await beta.locator('[data-kr-unified-row]').waitFor({timeout:2000});
 await betaFallback.waitFor({state:'hidden'});
 assert.equal(await beta.evaluate(()=>document.querySelector('video')===originalVideo),true,'restoring Immersion controls preserves the secondary video');
 const alphaViewport=await alpha.evaluate(()=>{window.videoBeforeFocus=document.querySelector('video');return [innerWidth,innerHeight];});
 const verifyControlSize=async featured=>{
   await page.waitForFunction(featured=>{
     const tile=document.getElementById('kr-multi-root')?.shadowRoot.querySelector('.multi-tile[data-channel=alpha]');
     const frame=tile?.querySelector('iframe'),bar=frame?.contentDocument?.querySelector('[data-kr-unified-bar]');
     const button=bar?.querySelector('[data-kr-action=play]');
     if(!button||tile.dataset.featured!==String(featured))return false;
     const width=frame.getBoundingClientRect().width,scale=width/frame.clientWidth;
     return (featured?scale>1.1:scale<.9)&&
       Math.abs(button.getBoundingClientRect().height*scale-28)<.5&&
       Math.abs(bar.getBoundingClientRect().width*scale-width)<1&&bar.scrollWidth<=bar.clientWidth+1;
   },featured,{timeout:3000});
   assert.deepEqual(await alpha.evaluate(()=>[innerWidth,innerHeight]),alphaViewport,'control sizing preserves the player viewport');
   assert.equal(await alpha.evaluate(()=>document.querySelector('video')===videoBeforeFocus),true,'refocusing keeps the same video');
 };
 await alpha.getByRole('button',{name:'Focus stream',exact:true}).click();await alpha.waitForFunction(()=>!document.querySelector('video').muted);assert.equal(await beta.locator('video').evaluate(video=>video.muted),true);
 assert.equal(await workspace.getByRole('slider',{name:'Featured stream size'}).isVisible(),true);
 await verifyControlSize(true);
 await verifySeekPreview();
 const focusFollow=slug=>workspace.locator(`.multi-channel-card[data-channel="${slug}"] .channel-action[data-kind="follow"]`);
 const alphaFollow=focusFollow('alpha');
 await workspace.locator('.multi-channel-card[data-channel="alpha"] .channel-action[data-kind="follow"][aria-pressed="true"]').waitFor({timeout:3000});
 await alphaFollow.hover();assert.equal(await alphaFollow.locator('.channel-unfollow-icon').isVisible(),true,'a followed secondary stream shows the broken heart on hover');
 const currentURL=page.url(),openPages=context.pages().length;
 const alphaConfirm=alpha.getByRole('alertdialog',{name:'Unfollow alpha'});
 await alphaFollow.click();
 assert.equal(await alphaConfirm.evaluate(dialog=>dialog.offsetWidth),320,'featured confirmation uses the dialog width cap');
 const confirmationPalette=await alphaConfirm.evaluate(dialog=>{
   const [close,cancel,unfollow]=dialog.querySelectorAll('button');
   return [dialog,dialog.querySelector('h2'),close,cancel,unfollow].map(node=>getComputedStyle(node).backgroundColor);
 });
 assert.deepEqual(confirmationPalette,['rgb(20, 20, 24)','rgb(24, 24, 30)','rgba(255, 255, 255, 0.02)','rgba(255, 255, 255, 0.02)','rgba(255, 147, 158, 0.075)'],'confirmation uses Immersion surfaces and the muted destructive action');
 await mkdir('artifacts',{recursive:true});
 await alphaConfirm.screenshot({path:`artifacts/${engine}-unfollow-confirmation.png`});
 await alphaConfirm.getByRole('button',{name:'Cancel'}).click();
 assert.deepEqual(await alpha.evaluate(()=>followChanges),[],'cancel leaves the followed state unchanged');
 await alphaFollow.click();
 await alphaConfirm.getByRole('button',{name:'Unfollow',exact:true}).click();
 await workspace.locator('.multi-channel-card[data-channel="alpha"] .channel-action[data-kind="follow"][aria-pressed="false"]').waitFor();
 assert.deepEqual(await alpha.evaluate(()=>followChanges),[false],'unfollow uses the full player’s native confirmation');
 await alphaFollow.click();
 await workspace.locator('.multi-channel-card[data-channel="alpha"] .channel-action[data-kind="follow"][aria-pressed="true"]').waitFor();
 assert.deepEqual(await alpha.evaluate(()=>followChanges),[false,true],'follow mirrors Kick’s asynchronously replaced button');
 assert.equal(page.url(),currentURL);assert.equal(context.pages().length,openPages,'follow and unfollow leave the workspace in place');
 const volume=alpha.getByRole('slider',{name:'Volume',exact:true});await volume.dispatchEvent('pointerdown');await volume.fill('29');await beta.getByRole('button',{name:'Focus stream',exact:true}).click();
 await beta.waitForFunction(()=>!document.querySelector('video').muted&&Math.abs(document.querySelector('video').volume-.29)<.001);assert.equal(await alpha.locator('video').evaluate(video=>video.muted),true,'focus mutes the previous full player');
 assert.equal(await focusFollow('beta').getAttribute('aria-pressed'),'false','changing focus uses the selected channel’s follow state');
 await verifyControlSize(false);
 await verifySeekPreview();
 assert.equal(await seekbar.locator('[data-storyboard-frame] img').evaluate(node=>[node.style.width,node.style.left,node.style.top].join(' ')),'400% -200% -100%','the storyboard keeps its native crop offsets');
 const featureSize=workspace.getByRole('slider',{name:'Featured stream size'}),defaultSize=await featureSize.inputValue();
 await featureSize.fill('80');
 await alpha.waitForFunction(()=>{
   const track=document.querySelector('[data-kr-native-timeline][class~="group/seekbar"]');
   const scale=Number(document.documentElement.style.getPropertyValue('--kr-player-scale'))||1;
   return track?.getBoundingClientRect().width*scale<220;
 });
 await verifySeekPreview();
 await alpha.locator('#channel-content [data-testid="follow-button"]').evaluate(node=>node.click());
 await alphaConfirm.waitFor();
 const smallConfirmation=await alphaConfirm.evaluate(dialog=>{
   const bounds=dialog.getBoundingClientRect();
   const actions=[...dialog.lastElementChild.children].map(button=>button.getBoundingClientRect());
   return bounds.top>=0&&bounds.bottom<=innerHeight&&bounds.left>=0&&bounds.right<=innerWidth&&
     actions.every(button=>button.top>=bounds.top&&button.bottom<=bounds.bottom&&button.left>=bounds.left&&button.right<=bounds.right);
 });
 assert.ok(smallConfirmation,'Cancel and Unfollow are both within the visible dialog on a narrow side tile');
 await alphaConfirm.screenshot({path:`artifacts/${engine}-unfollow-confirmation-narrow.png`});
 await alphaConfirm.getByRole('button',{name:'Cancel'}).click();
 assert.deepEqual(await alpha.evaluate(()=>followChanges),[false,true],'canceling in a small tile preserves the follow');
 await alpha.evaluate(()=>{
   const portal=document.createElement('div');portal.dataset.radixPortal='';
   const backdrop=document.createElement('div');backdrop.className='fixed inset-0';backdrop.id='reward-backdrop';backdrop.style.cssText='position:fixed;inset:0;z-index:29;background:#000';
   const panel=document.createElement('div');panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Claim Your Rewards');
   panel.style.cssText='position:fixed;inset:0;min-width:460px;min-height:430px;z-index:30;display:flex;flex-direction:column;gap:28px;background:#222;padding:16px';
   panel.innerHTML=`<div style="display:flex;align-items:center;gap:8px;padding:16px;margin:-16px;text-align:center;border-bottom:1px solid">
     <div style="width:36px;height:36px;flex:none"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M0 4H16V12H0Z" fill="currentColor"/></svg></div>
     <h2 style="flex:1;font-size:20px;line-height:1.6;margin:0">Claim Your Rewards</h2>
     <button aria-label="Close rewards" style="width:36px;height:36px;padding:0;flex:none">×</button>
   </div>
   <div class="overflow-y-auto" style="display:flex;flex:1;flex-direction:column;min-height:0;margin-inline:-16px;overflow-y:auto">
     <div style="display:flex;flex:1;flex-direction:column;gap:16px">
       <div style="position:relative">
         <section aria-roledescription="carousel" aria-label="Claim your reward" style="display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding-inline:16px">
           <div data-carousel-slide style="flex:none;width:calc(100% - 32px);margin-left:16px;scroll-snap-align:start"><section style="display:flex;flex-direction:column;align-items:center;gap:16px;padding:16px">
             <div style="display:grid;gap:8px"><h3 style="font-size:16px;margin:0">Christmas Reward Case</h3><p style="font-size:16px;margin:0">Claim your Christmas Reward Case for a chance to win big!</p></div>
             <div class="aspect-1200/952" style="width:100%;aspect-ratio:1200/952;background:#542f73"></div>
           </section></div>
           <div data-carousel-slide style="flex:none;width:calc(100% - 32px);margin-right:16px;scroll-snap-align:start"><section style="padding:16px"><h3>Daily Reward</h3></section></div>
         </section>
         <button type="button" aria-keyshortcuts="ArrowRight" aria-label="Next reward" style="position:absolute;right:0;inset-block:0;width:48px">›</button>
       </div>
       <div class="px-4" style="padding-inline:16px"><button data-slot="button" style="width:100%;min-height:40px">Claim reward</button></div>
     </div>
   </div>`;
   panel.querySelector('[aria-label="Close rewards"]').onclick=()=>portal.remove();
   panel.querySelector('[aria-label="Next reward"]').onclick=()=>{
     const carousel=panel.querySelector('[aria-roledescription="carousel"]');
     carousel.scrollTo({left:carousel.scrollWidth,behavior:'smooth'});
   };
   panel.querySelector('[data-slot="button"]').onclick=()=>{window.rewardClaimed=true;portal.remove();};
   portal.append(backdrop,panel);document.body.append(portal);
 });
 const rewards=alpha.getByRole('dialog',{name:'Claim Your Rewards'});
 const checkDialogBounds=async dialog=>assert.ok(await dialog.evaluate(node=>{
   const box=node.getBoundingClientRect(),close=node.querySelector('button').getBoundingClientRect();
   return box.left>0&&box.top>0&&box.right<innerWidth&&box.bottom<innerHeight&&
     box.width<=innerWidth*.89&&box.height<=innerHeight*.83&&close.bottom<box.bottom;
 }),'the panel leaves room around its edges and keeps its close button visible in the side tile');
 await checkDialogBounds(rewards);
 assert.equal(await alpha.locator('#reward-backdrop').evaluate(node=>getComputedStyle(node).backgroundColor),'rgba(9, 9, 11, 0.19)','the modal backdrop leaves the video visible');
 const tinyRewards=await rewards.boundingBox(),closeReward=rewards.getByRole('button',{name:'Close rewards'}),closeBefore=await closeReward.boundingBox();
 assert.ok((await rewards.getByRole('heading',{name:'Claim Your Rewards'}).boundingBox()).height<25,'the rewards heading fits on one compact line in the small tile');
 const rewardBody=rewards.locator('.overflow-y-auto');
 assert.ok(await rewardBody.evaluate(node=>node.clientHeight>30&&node.scrollHeight>node.clientHeight&&getComputedStyle(node).overflowY==='auto'),'the scrollable body has room for reward content');
 assert.ok(await rewards.evaluate(node=>node.scrollHeight<=node.clientHeight+1),'the dialog has one vertical scroller');
 await rewardBody.evaluate(node=>{node.scrollTop=node.scrollHeight;});
 assert.deepEqual(await closeReward.boundingBox(),closeBefore,'the close button stays visible while the rewards scroll');
 await rewardBody.evaluate(node=>{node.scrollTop=0;});
 await rewards.getByRole('button',{name:'Next reward',exact:true}).click();
 await alpha.waitForFunction(()=>document.querySelector('[aria-roledescription="carousel"]').scrollLeft>0,null,{timeout:2000});
 await featureSize.evaluate((input,size)=>{input.value=size;input.dispatchEvent(new Event('input',{bubbles:true}));},defaultSize);
 await alpha.waitForFunction(tinyWidth=>{
   const modal=document.querySelector('[role="dialog"]:has([data-carousel-slide])');
   const scale=Number(document.documentElement.style.getPropertyValue('--kr-player-scale'))||1;
   return modal.getBoundingClientRect().width*scale>tinyWidth+12;
 },tinyRewards.width);
 await checkDialogBounds(rewards);
 assert.ok((await rewards.boundingBox()).height>tinyRewards.height+8,'the rewards panel also gains height when the player grows');
 await rewards.getByRole('button',{name:'Claim reward',exact:true}).click();
 assert.equal(await alpha.evaluate(()=>rewardClaimed),true,'the claim action stays reachable after scrolling');
 await alpha.evaluate(()=>{
   const panel=document.createElement('dialog');panel.setAttribute('aria-label','Season event');
   panel.style.cssText='min-width:460px;min-height:430px;background:#222;color:white';
   panel.innerHTML='<form method="dialog"><button>Close event</button><div style="height:320px">Season event details</div></form>';
   document.body.append(panel);panel.showModal();
 });
 const eventPanel=alpha.getByRole('dialog',{name:'Season event'});
 await checkDialogBounds(eventPanel);
 await eventPanel.getByRole('button',{name:'Close event'}).click();
 await eventPanel.waitFor({state:'hidden'});
 await seekbar.locator('[data-storyboard-frame]').evaluate(node=>node.parentElement.remove());
 await seekbar.locator('[data-legacy-frame]').evaluate(node=>{node.hidden=false;});
 await verifySeekPreview('[data-legacy-frame]');
 await seekbar.locator('[data-legacy-frame]').evaluate(node=>{node.hidden=true;node.nextElementSibling.hidden=false;});
 await verifySeekPreview('.object-none');
 assert.equal(await seekbar.locator('.object-none').evaluate(node=>getComputedStyle(node).objectPosition),'-180px -101px','shrinking a sprite preview preserves its native crop');
 const muteAll=toolbar.getByRole('button',{name:'Mute all',exact:true}),mixAudio=toolbar.getByRole('button',{name:'Mix audio',exact:true});
 await mixAudio.click();await muteAll.click();
 await mixAudio.click();
 assert.equal(await mixAudio.getAttribute('aria-pressed'),'false');
 assert.equal(await muteAll.isDisabled(),true,'disabling Mix audio keeps an explicitly muted workspace silent');
 for(const frame of [alpha,beta])await frame.waitForFunction(()=>document.querySelector('video').muted);
 await beta.getByRole('button',{name:'Unmute',exact:true}).click();
 await alphaTile.evaluate(tile=>{tile.style.height=`${tile.clientHeight+70}px`;});
 await alpha.locator('[data-kr-unified-bar]').evaluate(bar=>{bar.style.bottom='18px';});
 await page.waitForFunction(()=>{
   const tile=document.getElementById('kr-multi-root').shadowRoot.querySelector('.multi-tile[data-channel=alpha]');
   const player=tile.querySelector('.multi-player').getBoundingClientRect();
   const frame=tile.querySelector('iframe'),box=frame.getBoundingClientRect();
   const bar=frame.contentDocument.querySelector('[data-kr-unified-bar]').getBoundingClientRect();
   const barBottom=box.top+bar.bottom*box.height/frame.clientHeight;
   return player.height-box.height>20&&Math.abs(barBottom-player.bottom)<1;
 },null,{timeout:2000});
 await alpha.locator('[data-kr-unified-bar]').evaluate(bar=>{bar.style.removeProperty('bottom');});
 await alphaTile.evaluate(tile=>{tile.style.removeProperty('height');});
 await alpha.getByRole('button',{name:'Quality',exact:true}).click();await alpha.getByRole('button',{name:'1080p',exact:true}).click();
 assert.equal(await alpha.evaluate(()=>qualitySelections),2,'quality controls still work in the side tile');
 await alpha.evaluate(()=>{
   const trigger=document.querySelector('[data-action=quality]');trigger.removeAttribute('data-action');trigger.setAttribute('aria-haspopup','dialog');
   trigger.onclick=event=>{
     const source=event.currentTarget;
     const portal=document.createElement('div'),backdrop=document.createElement('div'),drawer=document.createElement('div');
     backdrop.dataset.vaulOverlay='';backdrop.style.cssText='position:fixed;inset:0;z-index:30;background:#0009';
     drawer.id='compact-quality';drawer.dataset.vaulDrawer='';drawer.setAttribute('role','dialog');drawer.setAttribute('aria-label','Quality');
     drawer.style.cssText='position:fixed;inset:auto 0 0;min-width:460px;min-height:420px;padding:32px;font-size:32px;z-index:31;display:flex;flex-direction:column;gap:8px';
     drawer.innerHTML=`<div class="cursor-grab rounded-full" style="flex:none;margin:16px auto 0;width:32px;height:4px;background:#8b8d94"></div>
       <div class="no-scrollbar overflow-y-auto" style="display:flex;flex-direction:column;flex:1 1 auto;overflow-y:auto;padding-bottom:24px">
         <div role="radiogroup" style="display:flex;flex-direction:column;gap:8px"></div>
       </div>`;
     const choices=drawer.querySelector('[role="radiogroup"]');
     for(const quality of ['Auto','1080p60','720p60','480p','360p','160p']){
       const row=document.createElement('div');row.style.display='flex';
       const choice=document.createElement('div');choice.style.display='flex';
       const radio=document.createElement('button');radio.id=quality;radio.setAttribute('role','radio');radio.setAttribute('aria-checked',String(quality==='Auto'));
       const label=document.createElement('label');label.htmlFor=quality;label.textContent=quality;
       radio.onclick=()=>{window.compactQuality=quality;portal.remove();};choice.append(radio,label);row.append(choice);choices.append(row);
     }
     drawer.dataset.state='open';
     portal.addEventListener('keydown',event=>{
       const openDrawer=portal.querySelector('[data-vaul-drawer]');
       if(event.key!=='Escape'||openDrawer.dataset.state==='closed')return;
       openDrawer.dataset.state='closed';setTimeout(()=>portal.remove(),220);
     });
     source.setAttribute('aria-controls',drawer.id);portal.append(backdrop,drawer);document.body.append(portal);
   };
 });
 const sideGear=alpha.getByRole('button',{name:'Quality',exact:true}),drawer=alpha.locator('#compact-quality[data-kr-player-settings]');
 const paneSize=workspace.getByRole('slider',{name:'Featured stream size'}),originalSize=await paneSize.inputValue();
 await paneSize.fill('80');await sideGear.click();await drawer.waitFor();
 const sidePlayer=await alphaTile.locator('.multi-player').boundingBox();
 await page.mouse.move(sidePlayer.x+2,sidePlayer.y+2);
 await drawer.evaluate(panel=>{
   panel.addEventListener('mouseenter',()=>{
     const bar=document.querySelector('[data-kr-unified-bar]'),source=bar.querySelector('button[aria-haspopup="dialog"]:not([data-kr-action])');
     const replacement=document.createElement('div');replacement.className=bar.className;
     const button=source.cloneNode(true);button.removeAttribute('data-kr-unified-source');button.onclick=source.onclick;
     replacement.append(button);bar.replaceWith(replacement);
     // Kick can replace the dialog's contents separately from its trigger.
     panel.querySelector('[data-kr-settings-header]')?.remove();
     window.qualityHoverRebuilt=true;
   },{once:true});
 });
 await drawer.hover();
 assert.equal(await alpha.evaluate(()=>window.qualityHoverRebuilt),true,'hovering the side menu exercises the native controls rebuild');
 await sideGear.waitFor();
 await drawer.getByRole('button',{name:'Close player settings'}).waitFor({timeout:2000});
 assert.equal(await sideGear.getAttribute('aria-expanded'),'true','the rebuilt gear remains connected to the open menu');
 await drawer.evaluate(panel=>{
   const replacement=panel.cloneNode(false);
   replacement.removeAttribute('data-kr-player-settings');replacement.removeAttribute('data-kr-settings-layer');
   replacement.style.cssText=panel.style.cssText;
   for(const name of ['left','bottom','width','height','font','row'])replacement.style.removeProperty(`--kr-settings-${name}`);
   replacement.append(...panel.querySelectorAll(':scope > :not([data-kr-settings-header])'));
   panel.replaceWith(replacement);
 });
 await drawer.getByRole('button',{name:'Close player settings'}).waitFor({timeout:2000});
 const narrow=await drawer.boundingBox();
 assert.ok(narrow.x>sidePlayer.x&&narrow.y>=sidePlayer.y&&narrow.x+narrow.width<sidePlayer.x+sidePlayer.width&&narrow.y+narrow.height<sidePlayer.y+sidePlayer.height,'the compact drawer stays inside the scaled side player');
 assert.equal(await drawer.evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(20, 20, 24)','the drawer uses Immersion’s player styling');
 assert.equal(await drawer.locator('.cursor-grab.rounded-full').isVisible(),false,'the native decorative handle takes no space');
 const list=drawer.locator('.overflow-y-auto');
 const listBox=await list.boundingBox(),closeBox=await drawer.getByRole('button',{name:'Close player settings'}).boundingBox();
 assert.ok(listBox.y-closeBox.y-closeBox.height<7,'quality options start directly below the Immersion header');
 const secondChoice=await list.locator('label[for="1080p60"]').boundingBox();
 assert.ok(secondChoice.y+secondChoice.height<=listBox.y+listBox.height,'a very short tile shows Auto and the next quality without scrolling');
 assert.ok(Math.abs((await drawer.getByRole('radio',{name:'Auto',exact:true}).boundingBox()).width-14)<1,'native radio buttons stay compact in scaled panes');
 assert.ok(await list.evaluate(node=>node.scrollHeight>node.clientHeight),'quality options scroll when the tile is short');
 await list.evaluate(node=>{node.scrollTop=node.scrollHeight;});
 const lastChoice=await list.locator('label[for="160p"]').boundingBox();
 assert.ok(lastChoice.y>=listBox.y&&lastChoice.y+lastChoice.height<=listBox.y+listBox.height,'scrolling exposes the last quality in a very short tile');
 assert.deepEqual(await drawer.getByRole('button',{name:'Close player settings'}).boundingBox(),closeBox,'scrolling the last quality into view keeps the close button in place');
 await list.evaluate(node=>{node.scrollTop=0;});
 await paneSize.evaluate(input=>{input.value='45';input.dispatchEvent(new Event('input',{bubbles:true}));});
 await alpha.waitForFunction(()=>parseFloat(document.querySelector('#compact-quality')?.style.getPropertyValue('--kr-settings-width'))>150);
 assert.ok((await drawer.boundingBox()).width>narrow.width+8,'the open menu grows with the pane');
 await drawer.getByRole('button',{name:'Close player settings'}).click();
 assert.ok(await alpha.locator('#compact-quality[data-state=closed]').evaluate(node=>new Promise(resolve=>{
   requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(node.isConnected&&getComputedStyle(node).display==='none')));
 })),'the native exit animation cannot flash an unstyled drawer');
 await alpha.locator('#compact-quality').waitFor({state:'detached'});
 await sideGear.click();await drawer.getByRole('button',{name:'Close player settings'}).press('Escape');await drawer.waitFor({state:'detached'});
 await sideGear.click();await drawer.locator('label[for="720p60"]').click();
 assert.equal(await alpha.evaluate(()=>compactQuality),'720p60','the drawer keeps Kick’s quality actions');
 await paneSize.fill(originalSize);
 await alpha.evaluate(()=>{const video=document.querySelector('video');video.muted=false;});await alpha.waitForFunction(()=>document.querySelector('video').muted===true);
 await beta.evaluate(()=>{document.getElementById('injected-channel-player').outerHTML=window.playerMarkup;});await beta.waitForSelector('[data-kr-full-player-root]');await beta.waitForFunction(()=>!document.querySelector('video').muted&&Math.abs(document.querySelector('video').volume-.29)<.001);
 assert.equal(await beta.locator('#page-sidebar').isVisible(),false,'isolation recovers after React replaces the player');
 await beta.evaluate(()=>{
   document.querySelector('[data-kr-full-player-root]').remove();
   document.getElementById('channel-chatroom').append(Object.assign(document.createElement('div'),{role:'dialog'}));
 });
 await page.waitForTimeout(150);
 assert.equal(await beta.locator('#channel-chatroom').isVisible(),false,'native chat stays hidden even when a responsive player replacement has a gap');
 await beta.evaluate(()=>document.querySelector('main').insertAdjacentHTML('afterbegin',window.playerMarkup));
 await beta.waitForSelector('[data-kr-full-player-root]');
 await beta.waitForFunction(()=>!!document.querySelector('video')?.readyState);
 await beta.getByRole('button',{name:'Return to grid',exact:true}).click();assert.equal(frameFor('alpha'),alpha,'layout changes retain the same full player');
 // Reproduce Kick's narrow-pane layout: centre playback only, collapsed volume.
 await beta.evaluate(()=>{document.querySelector('[data-action=pause]').style.display='none';document.querySelector('[aria-label="Native volume"]').style.display='none';document.querySelector('.z-controls').append(document.createElement('span'));});
 const supplemental=beta.locator('[data-kr-unified-row]');await supplemental.getByRole('button',{name:'Pause',exact:true}).click();await beta.waitForFunction(()=>document.querySelector('video').paused);
 await supplemental.getByRole('button',{name:'Play',exact:true}).click();await beta.waitForFunction(()=>!document.querySelector('video').paused);
 await supplemental.getByRole('slider',{name:'Volume',exact:true}).fill('37');await beta.waitForFunction(()=>!document.querySelector('video').muted&&Math.abs(document.querySelector('video').volume-.37)<.001);
 assert.equal(await alpha.locator('video').evaluate(video=>video.muted),true,'supplemental volume keeps exclusive audio ownership');
 await beta.getByRole('button',{name:'Mute',exact:true}).hover();await beta.locator('[aria-label="Native volume"]').evaluate(node=>node.style.display='block');
 assert.equal(await beta.getByRole('slider',{name:'Volume',exact:true}).count(),1,'hover exposes exactly one volume slider');assert.equal(await beta.locator('[aria-label="Native volume"]').isVisible(),false,'Kick volume expansion stays hidden behind the shared strip');
 const sizeOnScreen=()=>Number(document.documentElement.style.getPropertyValue('--kr-player-scale'))||1;
 const liveHeight=await beta.getByRole('button',{name:'Go live',exact:true}).evaluate((node,scale)=>node.getBoundingClientRect().height*scale,await beta.evaluate(sizeOnScreen));
 assert.ok(Math.abs(liveHeight-28)<.5,'LIVE matches the shared button height');
 assert.equal(await beta.getByRole('button',{name:'Clip',exact:true}).evaluate(node=>node.textContent.trim()),'','Clip uses the same padded icon treatment as other actions');
 const compact=await supplemental.locator('[data-kr-action=play]').evaluate((button,scale)=>({height:button.getBoundingClientRect().height*scale,gap:getComputedStyle(button.parentElement).gap}),await beta.evaluate(sizeOnScreen));assert.ok(Math.abs(compact.height-28)<.5);assert.ok(['5px','8px'].includes(compact.gap));
 await workspace.getByRole('button',{name:'Manage',exact:true}).click();await workspace.getByRole('button',{name:'Manage',exact:true}).click();
 await add('blocked');await workspace.getByRole('button',{name:'Use embed for blocked',exact:true}).click();await workspace.locator('.multi-tile[data-channel=blocked][data-player-mode=embed-fallback]').waitFor();await workspace.locator('.multi-tile[data-channel=blocked] iframe').contentFrame().locator('video').waitFor({state:'attached'});assert.ok(page.frames().some(frame=>frame.url().startsWith('https://player.kick.com/blocked')),'a blocked full page can fall back without relaxing framing protections');
 await workspace.getByRole('button',{name:'Switch alpha to standard embed',exact:true}).click();await workspace.locator('.multi-tile[data-channel=alpha][data-player-mode=embed]').waitFor();
 await workspace.locator('.multi-tile[data-channel=alpha] iframe').contentFrame().locator('video').waitFor({state:'attached'});assert.ok(page.frames().some(frame=>frame.url().startsWith('https://player.kick.com/alpha')),'a loaded full player can also fall back');
 await workspace.getByRole('button',{name:'Use full player for alpha',exact:true}).click();
 await workspace.locator('iframe[name="kick-refined-full:alpha"]').contentFrame().locator('video').waitFor({state:'attached'});
 const retried=frameFor('alpha');if(engine==='firefox')for(const file of ['stream-clock.js','performance.js','player-dom.js','full-player-frame.js','player-controls.js','player-frame.js'])await retried.addScriptTag({path:`extension/${file}`});
 await retried.waitForSelector('[data-kr-full-player-root]');await workspace.getByRole('button',{name:'Switch alpha to standard embed',exact:true}).waitFor({state:'visible'});
 await workspace.getByRole('checkbox',{name:'Unload offscreen muted streams'}).check();
 for(const tile of [alphaTile,betaTile])await tile.evaluate(node=>{node.style.transform='translateY(4000px)';});
 await alphaTile.locator('iframe').waitFor({state:'detached'});
 assert.equal(await alphaTile.getAttribute('data-player-state'),'suspended');
 assert.equal(await betaTile.locator('iframe').count(),1,'offscreen audio retains its existing player');
 await alphaTile.evaluate(node=>{node.style.transform='';});
 await alphaTile.locator('iframe').waitFor();
 await betaTile.evaluate(node=>{node.style.transform='';});
 await workspace.getByRole('checkbox',{name:'Unload offscreen muted streams'}).uncheck();
 await mkdir('artifacts',{recursive:true});await workspace.screenshot({path:`artifacts/${engine}-full-players.png`});
 await workspace.getByRole('combobox',{name:'Player mode',exact:true}).selectOption('embed');assert.equal(page.frames().some(frame=>frame.url().includes('immersion-frame=full')),false,'switching modes disposes full player pages');
 await workspace.getByRole('group',{name:'Switch stream details'}).getByRole('button',{name:'beta',exact:true}).click();
 assert.ok(await focusFollow('beta').isDisabled(),'the standard embed never falls back to navigating the channel page');
 assert.equal(await focusFollow('beta').getAttribute('aria-pressed'),null,'an embed does not guess the viewer’s follow state');
 await workspace.getByRole('button',{name:'Use full player for beta',exact:true}).click();
 await workspace.locator('iframe[name="kick-refined-full:beta"]').contentFrame().locator('video').waitFor({state:'attached'});
 assert.ok(page.frames().some(frame=>frame.url().includes('/beta?immersion-frame=full')),'a pane can choose full mode while the workspace uses embeds');
 await workspace.getByRole('button',{name:'Close multiview',exact:true}).click();assert.equal(await page.locator('#kr-multi-root').count(),0);
 assert.deepEqual(errors,[]);console.log(`${engine}: workspace toolbar, full channel isolation, native quality/timeline/dialogs, focus audio, carried volume, player replacement, embed fallback and teardown passed`);
}catch(error){for(const page of context.pages())if(page.url().startsWith('https://kick.com/'))await page.screenshot({path:`artifacts/${engine}-full-players-failure.png`}).catch(()=>{});throw error;}finally{await context.close();await browser?.close();}
