import {kickIdleScripts} from './kick-content-scripts.mjs';
import {chromium,firefox} from 'playwright';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {workspaceFixtures} from './workspace-benchmark-fixture.mjs';

const root=process.cwd(),engine=process.env.KR_ENGINE||'chromium';
const {frame,fixture:legacyFixture}=await workspaceFixtures();
// Kick's current player has no legacy IDs and lives inside a contents wrapper.
const fixture=legacyFixture.replace('<main>','<main><div data-page-background><canvas class="saturate-[var(--ambient-saturate,1.5)]"></canvas></div><div style="display:contents"><div style="display:flex;flex-direction:column">').replace('</main>','</div></div></main>').replace('id="injected-channel-player"','class="group/frame"').replace('id="video-player"','');
const manifest=JSON.parse(await readFile('dist/firefox/manifest.json','utf8'));
let browser,context;
if(engine==='firefox'){
  browser=await firefox.launch({headless:true});context=await browser.newContext({viewport:{width:1500,height:1000}});
  await context.addInitScript(()=>{const values={};window.browser={runtime:{getURL:file=>`https://kick.com/__extension/${file}`},storage:{local:{get:async()=>values,set:async patch=>Object.assign(values,patch)},onChanged:{addListener(){},removeListener(){}}}};});
}else{
  const extension=path.join(root,'dist/chrome');
  context=await chromium.launchPersistentContext('',{executablePath:chromium.executablePath(),headless:true,viewport:{width:1500,height:1000},args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
  if(!context.serviceWorkers().length)await context.waitForEvent('serviceworker');
}
try{
  await context.route('https://kick.com/**',route=>{
    const url=new URL(route.request().url());
    if(url.pathname.startsWith('/__extension/'))return route.fulfill({path:path.join(root,'extension',url.pathname.split('/').pop())});
    if(url.pathname.startsWith('/api/v2/channels/')){const slug=url.pathname.split('/').pop();return route.fulfill({json:{slug,user:{username:slug},livestream:{is_live:true,session_title:slug,viewer_count:100,categories:[{name:'Music'}]}}});}
    if(url.pathname.endsWith('/links'))return route.fulfill({json:[]});
    return route.fulfill({contentType:'text/html',body:url.searchParams.get('immersion-frame')==='full'?frame:fixture});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('https://kick.com/native?refined-multi=native,a,b,c,d,e&immersion-player=full&refined-layout=focus');
  if(engine==='firefox'){
    for(const file of ['theme.css','polish.css'])await page.addStyleTag({path:`extension/${file}`});
    for(const file of kickIdleScripts(manifest))await page.addScriptTag({path:`extension/${file}`});
  }
  const workspace=page.locator('#kr-multi-root');
  await workspace.locator('.multi-tile').nth(5).waitFor({timeout:10000});
  await page.waitForFunction(()=>document.getElementById('kr-multi-root').shadowRoot.querySelector('#multi-grid').style.gridTemplateColumns.includes('px'));
  if(engine==='firefox')for(const child of page.frames().filter(frame=>frame!==page.mainFrame()&&frame.url().includes('immersion-frame=full'))){
    for(const file of ['stream-clock.js','performance.js','player-dom.js','full-player-frame.js','player-controls.js','player-frame.js'])await child.addScriptTag({path:`extension/${file}`});
  }
  await page.waitForTimeout(500);
  const inspect=()=>workspace.locator('#multi-grid').evaluate(grid=>{
    const cards=[...grid.children].filter(card=>card.matches('.multi-tile'));
    const box=card=>{const r=card.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    const featured=cards.find(card=>card.dataset.featured==='true'),main=box(featured);
    return {main,others:cards.filter(card=>card!==featured).map(box),dividerHeight:grid.parentElement.querySelector('.multi-divider').getBoundingClientRect().height};
  });
  const verify=async()=>{
    const {main,others,dividerHeight}=await inspect();
    assert.equal(await page.locator('[data-page-background]').evaluate(n=>getComputedStyle(n).display),'none','workspace hides the page glow');
    const native=await page.evaluate(()=>{const pane=document.getElementById('kr-multi-root').shadowRoot.querySelector('[data-channel="native"] .multi-player').getBoundingClientRect(),player=document.querySelector('[data-kr-native-player]').getBoundingClientRect();return ['x','y','width','height'].every(key=>Math.abs(pane[key]-player[key])<2);});assert.equal(native,true,'native player fills its workspace pane without extra inset');
    const below=others.filter(box=>box.y>=main.bottom-1),side=others.filter(box=>box.y<main.bottom-1);
    assert.ok(below.some(box=>box.x<main.right-1),'overflow streams occupy the space beneath the focused stream');
    assert.ok(side.length>0&&side.every(box=>box.x>=main.right),'side panes stay beside the focused stream');
    assert.ok(Math.abs(side.at(-1).bottom-main.bottom)<2,'the side column ends at the focused bottom');
    assert.ok(Math.abs(Math.min(...below.map(box=>box.y))-main.bottom-8)<2,'overflow starts directly below the focused player');
    for(const [i,a]of others.entries())for(const b of others.slice(i+1))assert.ok(a.right<=b.x+1||b.right<=a.x+1||a.bottom<=b.y+1||b.bottom<=a.y+1,'stream panes never overlap');
    assert.ok(Math.abs(dividerHeight-main.height)<2,`divider ends with the focused stream: ${JSON.stringify({main,dividerHeight})}`);
  };
  await verify();
  // Simulate Kick rerendering its native wrapper after the workspace mounts.
  await page.evaluate(()=>document.querySelector('[data-kr-native-player]').setAttribute('style','position:relative;width:100%;height:700px'));
  await page.waitForFunction(()=>{
    const native=document.querySelector('[data-kr-native-player]'),tile=document.getElementById('kr-multi-root').shadowRoot.querySelector('.multi-tile[data-channel="native"] .multi-player');
    const a=native.getBoundingClientRect(),b=tile.getBoundingClientRect();
    return getComputedStyle(native).position==='absolute'&&['x','y','width','height'].every(key=>Math.abs(a[key]-b[key])<2);
  });

  await page.evaluate(()=>{
    window.keptFrames=[...document.getElementById('kr-multi-root').shadowRoot.querySelectorAll('.multi-player iframe')];
    window.keptViewports=keptFrames.map(frame=>[frame.contentWindow.innerWidth,frame.contentWindow.innerHeight]);
    window.keptNative=document.querySelector('main video');
  });
  const grip=workspace.getByRole('separator',{name:'Resize native',exact:true});
  async function dragGrip(grip,delta){
    await grip.scrollIntoViewIfNeeded();
    const edge=await grip.boundingBox(),x=edge.x+edge.width/2,y=edge.y+edge.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+delta,y,{steps:8});
    await page.mouse.up();
  }
  assert.equal(await grip.evaluate(node=>{
    const pane=node.parentElement.getBoundingClientRect(),edge=node.getBoundingClientRect();
    return Math.abs(edge.bottom-pane.bottom)<2&&Math.abs(edge.right-pane.right)<2;
  }),true,'the main stream uses the same bottom-right resize grip');
  const sideGrip=workspace.getByRole('separator',{name:'Resize a',exact:true});
  for(const [key,width] of [['Home',20],['ArrowRight',22],['End',55],['ArrowLeft',53]]){
    await sideGrip.dispatchEvent('keydown',{key,bubbles:true});
    assert.equal(await sideGrip.getAttribute('aria-valuenow'),String(width));
    assert.equal(await grip.getAttribute('aria-valuenow'),String(100-width));
  }
  await sideGrip.dispatchEvent('dblclick');
  await page.waitForFunction(()=>document.getElementById('kr-multi-root').shadowRoot.querySelector('.multi-divider').getAttribute('aria-valuenow')==='74');
  const beforeDrag=(await inspect()).main.width;
  await dragGrip(grip,-100);
  await page.waitForFunction(width=>document.getElementById('kr-multi-root').shadowRoot.querySelector('[data-channel="native"].multi-tile').getBoundingClientRect().width<width-20,beforeDrag);
  assert.equal(await page.evaluate(()=>document.querySelector('main video')===keptNative),true);
  assert.deepEqual(await page.evaluate(()=>keptFrames.map(frame=>[frame.contentWindow.innerWidth,frame.contentWindow.innerHeight])),await page.evaluate(()=>keptViewports),'resizing scales each full player without changing its viewport');
  await page.evaluate(()=>{
    const previous=document.getElementById('channel-chatroom'),replacement=previous.cloneNode(false);
    replacement.innerHTML='<header><h2>Chat</h2></header><div id="chatroom-messages"></div>';previous.replaceWith(replacement);
  });
  await page.locator('#channel-chatroom #kr-multi-chat-picker').waitFor({state:'attached'});
  assert.equal(await page.evaluate(()=>keptFrames.every(frame=>frame.isConnected)),true,'a replaced native chat keeps the workspace players mounted');
  const divider=workspace.getByRole('separator',{name:'Resize featured stream',exact:true});
  // The divider is also available while the workspace toolbar is collapsed.
  await divider.evaluate(node=>{node.focus();node.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}));});
  await page.waitForTimeout(250);await verify();
  await workspace.locator('.multi-tile[data-channel="a"] .multi-tile-header').dblclick({position:{x:5,y:5}});
  await page.waitForTimeout(250);await verify();
  assert.equal(await page.evaluate(()=>keptFrames.every(frame=>frame.isConnected&&[...document.getElementById('kr-multi-root').shadowRoot.querySelectorAll('.multi-player iframe')].includes(frame))),true,'repacking and refocusing preserve iframe instances');
  await page.setViewportSize({width:850,height:1000});await page.waitForTimeout(250);
  assert.equal(await workspace.locator('#multi-grid').evaluate(grid=>grid.style.gridTemplateColumns),'','narrow layouts release desktop placement');
  await page.setViewportSize({width:1500,height:1000});await page.waitForTimeout(250);await verify();
  assert.deepEqual(await page.evaluate(()=>keptFrames.map(frame=>[frame.contentWindow.innerWidth,frame.contentWindow.innerHeight])),await page.evaluate(()=>keptViewports),'browser resizing also preserves full-player viewports');
  await mkdir('artifacts',{recursive:true});await page.screenshot({path:`artifacts/${engine}-focus-wrap.png`,fullPage:true});
  await workspace.getByRole('button',{name:'Remove e',exact:true}).click();
  await divider.evaluate(node=>{node.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true}));for(let i=0;i<29;i++)node.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));});
  await page.waitForTimeout(250);await verify();
  const five=await inspect(),bottom=five.others.filter(box=>box.y>=five.main.bottom-1);
  assert.equal(bottom.length,2,'five streams have a balanced pair below the main player');
  assert.ok(Math.abs(bottom[0].width-bottom[1].width)<2,'the lower panes share the full width evenly');
  assert.ok(bottom[0].width>five.others[0].width*1.5,'overflow panes are larger than rail thumbnails');
  await page.waitForTimeout(250);assert.deepEqual(await inspect(),five,'fitted pane heights stabilize instead of feeding back into measurements');
  await page.screenshot({path:`artifacts/${engine}-focus-five-balanced.png`,fullPage:true});
  await workspace.getByRole('button',{name:'Remove d',exact:true}).click();
  await divider.evaluate(node=>{node.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true}));for(let i=0;i<21;i++)node.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));});
  await page.waitForTimeout(250);await verify();
  const four=await inspect();assert.equal(four.others.filter(box=>box.y<four.main.bottom-1).length,2,'four streams at a two-thirds split fill two right-side slots');
  await page.screenshot({path:`artifacts/${engine}-focus-four-66.png`,fullPage:true});
  for(const slug of ['c','b'])await workspace.getByRole('button',{name:`Remove ${slug}`,exact:true}).click();
  const header=workspace.locator('.multi-tile[data-channel="native"] .multi-tile-header');
  const middle=await header.evaluate(node=>({x:node.clientWidth/2,y:node.clientHeight/2}));
  const cursor=await header.evaluate((node,point)=>{
    const rect=node.getBoundingClientRect(),target=node.getRootNode().elementFromPoint(rect.left+point.x,rect.top+point.y);
    const link=node.querySelector('.multi-tile-identity a');
    return {cursor:getComputedStyle(target).cursor,isLink:!!target.closest('a'),linkWidth:link.getBoundingClientRect().width,headerWidth:rect.width};
  },middle);
  assert.equal(cursor.cursor,'default','blank header space uses the regular arrow cursor');
  assert.equal(cursor.isLink,false,'the channel link does not cover the blank header');
  assert.ok(cursor.linkWidth<cursor.headerWidth/2,'the profile link occupies only its label');
  await page.evaluate(()=>window.singleFrame=document.getElementById('kr-multi-root').shadowRoot.querySelector('.multi-player iframe'));
  await header.dblclick({position:middle});
  await page.waitForFunction(()=>document.getElementById('kr-multi-root').shadowRoot.querySelector('.multi-tile[data-channel="native"]').dataset.featured==='true');
  for(const focusSize of [45,66,74,80]){
    await divider.evaluate((node,size)=>{node.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true}));for(let i=45;i<size;i++)node.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));},focusSize);
    await page.waitForTimeout(200);
    const geometry=await workspace.locator('#multi-grid').evaluate(grid=>{
      const side=grid.querySelector('.multi-tile:not([data-featured="true"])'),player=side.querySelector('.multi-player').getBoundingClientRect(),main=grid.querySelector('[data-featured="true"]').getBoundingClientRect(),card=side.getBoundingClientRect(),area=grid.getBoundingClientRect();
      return {playerWidth:player.width,playerHeight:player.height,sideHeight:card.height,mainHeight:main.height,sideTop:card.top,mainTop:main.top,gridBottom:area.bottom,lastBottom:Math.max(card.bottom,main.bottom)};
    });
    assert.ok(Math.abs(geometry.playerHeight-geometry.playerWidth*9/16)<2,`single side video retains 16:9 at ${focusSize}%: ${JSON.stringify(geometry)}`);
    assert.ok(Math.abs(geometry.sideTop-geometry.mainTop)<2,'the single side pane stays top-aligned');
    assert.ok(geometry.gridBottom>=geometry.lastBottom-2,'both panes remain inside the grid');
    if(focusSize>50)assert.ok(geometry.sideHeight<geometry.mainHeight,'the single side pane does not stretch to the featured height');
  }
  await page.screenshot({path:`artifacts/${engine}-focus-two-natural.png`,fullPage:true});
  await header.dblclick({position:middle});await page.waitForFunction(()=>document.getElementById('kr-multi-root').shadowRoot.querySelector('#multi-grid').dataset.layout==='grid');
  const secondary=workspace.locator('.multi-tile[data-channel="a"]'),secondaryFrame=secondary.locator('iframe').contentFrame();
  await secondaryFrame.locator('video').evaluate(async video=>{await video.play();window.beforeResizeVideo=video;});
  await dragGrip(workspace.getByRole('separator',{name:'Resize a',exact:true}),140);
  await page.waitForFunction(()=>Number(document.getElementById('kr-multi-root').shadowRoot.querySelector('.multi-tile[data-channel="a"]').dataset.span)>3);
  assert.equal(await secondaryFrame.locator('video').evaluate(video=>video===beforeResizeVideo&&!video.paused&&video.readyState>=2),true,'dragging an additional stream in Grid keeps its video playing');
  await header.dblclick({position:middle});await page.waitForFunction(()=>document.getElementById('kr-multi-root').shadowRoot.querySelector('#multi-grid').dataset.layout==='focus');
  assert.equal(await page.evaluate(()=>singleFrame.isConnected&&singleFrame===document.getElementById('kr-multi-root').shadowRoot.querySelector('.multi-player iframe')),true,'header double-clicks preserve the existing player');
  assert.deepEqual(errors,[]);console.log(`${engine}: focus overflow, resizing, refocusing, iframe preservation and responsive reset passed`);
}finally{await context.close();await browser?.close();}
