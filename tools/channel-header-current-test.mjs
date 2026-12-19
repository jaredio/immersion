import {chromium,firefox} from 'playwright';
import {readFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';

const engine=process.env.KR_ENGINE==='firefox'?firefox:chromium;
const browser=await engine.launch({headless:true});
let releaseStyles;const stylesGate=new Promise(resolve=>releaseStyles=resolve);
try{
  const page=await browser.newPage({viewport:{width:1180,height:600}});
  const header=await readFile('tests/channel-header-current.html','utf8');
  const goal=(kind,title,count,time='')=>`<article class="native-goal" data-goal="${kind}"><h3>${title}</h3><p>${time}</p><button aria-label="${kind} goal">Act</button><div><img src="https://files.kick.com/contributor.webp" alt="Latest supporter"><span class="native-count">${count}</span></div></article>`;
  const goals=goal('follow','378 followers to go!','7,622 / 8K')+goal('gift','1,958 KICKs to go!','42 / 2K','in 22 hours')+goal('subscribe','5 subscriptions to go!','0 / 5','in 22 hours');
  await page.route('https://kick.com/**',async route=>route.request().url().endsWith('/ui.css')
    ?(await stylesGate,route.fulfill({path:path.resolve('extension/ui.css')}))
    :route.fulfill({contentType:'text/html',body:`<!doctype html><html data-kr-enabled="true"><head><meta charset="utf-8"><style>body{margin:20px;background:#09090b;font:14px system-ui}#workspace{margin-top:24px}</style></head><body><main><div id="channel-content"><div id="player-slot" style="height:120px"><div id="injected-channel-player" aria-busy="true"></div></div><div class="contents mobile-header">${header}</div><div id="captured-native" class="contents desktop-header">${header}</div><div id="native-goals">${goals}</div></div></main><div id="workspace"></div></body></html>`}));
  await page.route('https://files.kick.com/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#333"/></svg>'}));
  await page.goto('https://kick.com/soultravels');
  await page.addStyleTag({path:'extension/theme.css'});
  await page.evaluate(()=>{window.chrome={runtime:{getURL:file=>`https://kick.com/${file}`}};});
  for(const file of ['shared.js','dom.js','profile.js','channel-panel.js'])await page.addScriptTag({path:`extension/${file}`});
  const result=await page.evaluate(()=>{
    const original=document.querySelector('[data-ds-icon=VerifiedBadge] path').getAttribute('d');
    const meta={title:'SoulTravels',live:'live',verified:true};
    const support={channel:async()=>meta,panels:async()=>[],makeButton:()=>{const button=document.createElement('button');button.className='kr-support-button';button.textContent='Donate';return button;}};
    window.testPanel=KickRefinedChannelPanel.create({support,onChange:()=>testPanel.refresh()});
    window.goalActions=[];for(const button of document.querySelectorAll('.native-goal button'))button.addEventListener('click',()=>goalActions.push(button.closest('[data-goal]').dataset.goal));
    const fallback=testPanel.card('another-channel',meta,{});
    testPanel.refresh();window.initialChannelHost=document.getElementById('kr-channel-root');
    const single=document.getElementById('kr-channel-root').shadowRoot;
    const workspace=document.getElementById('workspace').attachShadow({mode:'open'});
    const css=document.createElement('link');css.rel='stylesheet';css.href=chrome.runtime.getURL('ui.css');
    const style=document.createElement('style');style.textContent=KickRefinedChannelPanel.styles;
    workspace.append(css,style,testPanel.card('soultravels',meta,{expanded:true}));
    return {original,single:single.querySelector('.channel-name-button svg path').getAttribute('d'),multi:workspace.querySelector('.channel-name-button svg path').getAttribute('d'),fallback:fallback.querySelector('.channel-name-button svg path').getAttribute('d')};
  });
  assert.equal(result.single,result.original,'single stream retains the exact native verification path');
  assert.equal(result.multi,result.original,'multistream retains the exact native verification path');
  assert.equal(result.fallback,result.original,'other channels use the exact native badge too');
  assert.equal(await page.locator('#kr-channel-root').isVisible(),false,'the replacement never flashes before its stylesheet loads');
  assert.equal(await page.locator('#captured-native > div').first().isVisible(),true,'native details remain visible while the replacement styles load');
  releaseStyles();await page.locator('#kr-channel-root[data-styles-ready]').waitFor({state:'visible'});
  const headerBelowPlayer=()=>page.evaluate(()=>document.getElementById('kr-channel-root').getBoundingClientRect().top>=document.getElementById('player-slot').getBoundingClientRect().bottom);
  assert.ok(await headerBelowPlayer(),'the loading player stays above the styled channel card before a video exists');
  await page.evaluate(()=>{
    const slot=document.getElementById('player-slot');
    document.querySelector('#captured-native').before(slot);
    slot.firstElementChild.append(document.createElement('video'));
    return new Promise(resolve=>requestAnimationFrame(()=>resolve()));
  });
  assert.ok(await headerBelowPlayer(),'player hydration keeps the same card below the stream');
  await page.evaluate(()=>document.getElementById('player-slot').remove());
  assert.equal(await page.locator('#kr-channel-root > .channel-goals').count(),0,'goals are absent from the main title card');
  await page.locator('#kr-channel-root').getByRole('button',{name:'Channel details for soultravels',exact:true}).click();
  const mentions=await page.evaluate(()=>{
    const text='‼ 🌴 MIAMI IRL 🌴 ‼ w/ @sheep_xing, (@Other-Channel)! mail@example.com <b> @Third';
    const card=testPanel.card('mentions',{title:'Mentions',streamTitle:text,live:'live'},{}),title=card.querySelector('.channel-title');
    return {text:title.textContent,markup:title.querySelector('b')!==null,links:[...title.querySelectorAll('a')].map(a=>[a.textContent,a.href])};
  });
  assert.equal(mentions.text,'‼ 🌴 MIAMI IRL 🌴 ‼ w/ @sheep_xing, (@Other-Channel)! mail@example.com <b> @Third');
  assert.equal(mentions.markup,false,'title content remains plain text');
  assert.deepEqual(mentions.links,[['@sheep_xing','https://kick.com/sheep_xing'],['@Other-Channel','https://kick.com/other-channel'],['@Third','https://kick.com/third']]);
  assert.equal(await page.locator('#captured-native>[data-kr-channel-source]').isVisible(),false,'the actual native desktop header is replaced');
  const single=page.locator('#kr-channel-root'),multi=page.locator('#workspace');
  assert.equal(await single.evaluate(node=>node.parentElement.id),'channel-content','replacement mounts outside responsive native wrappers');
  // Reproduce styles arriving after the first header render, then React replacing its desktop header.
  await page.addStyleTag({content:'@media(min-width:1000px){.mobile-header{display:none}}'});
  await page.evaluate(()=>{const desktop=document.querySelector('#captured-native');desktop.replaceChildren(desktop.firstElementChild.cloneNode(true));for(let i=0;i<5;i++)testPanel.refresh();const workspace=document.getElementById('workspace').shadowRoot;workspace.querySelector('.channel-panel').replaceWith(testPanel.card('soultravels',{title:'SoulTravels',live:'live',verified:true},{expanded:true}));});
  assert.equal(await page.evaluate(()=>initialChannelHost===document.getElementById('kr-channel-root')),true,'responsive hydration reuses the already styled host');
  assert.equal(await single.isVisible(),true,'header survives delayed responsive styles and React replacement');
  assert.equal(await page.locator('#kr-channel-root').count(),1,'refreshing leaves one replacement');
  await page.addScriptTag({path:'extension/page-ready.js'});
  const stableTitle=await single.locator('.channel-title').textContent();
  await page.evaluate(()=>{
    window.__next_f=[];for(const node of document.querySelectorAll('body *'))node.__reactFiber$fixture={};
    const title=document.querySelector('#captured-native [data-testid="livestream-title"]');window.savedStreamTitle=title.textContent;title.textContent='Partial startup title';delete title.__reactFiber$fixture;testPanel.refresh();
  });
  assert.equal(await single.locator('.channel-title').textContent(),stableTitle,'a partially hydrated header never replaces the stable styled title');
  await page.evaluate(()=>{const title=document.querySelector('#captured-native [data-testid="livestream-title"]');title.__reactFiber$fixture={};testPanel.refresh();});
  assert.equal(await single.locator('.channel-title').textContent(),'Partial startup title','the title updates once its native owner finishes hydration');
  await page.evaluate(()=>{document.querySelector('#captured-native [data-testid="livestream-title"]').textContent=savedStreamTitle;testPanel.refresh();});
  await page.evaluate(()=>{
    const container=document.getElementById('channel-content'),native=document.querySelector('#captured-native').firstElementChild,host=document.getElementById('kr-channel-root'),goals=document.getElementById('native-goals');
    container.replaceChildren(host,...native.children,goals);for(const node of container.querySelectorAll('*'))node.__reactFiber$fixture={};container.__reactFiber$fixture={};testPanel.refresh();
    const workspace=document.getElementById('workspace').shadowRoot;workspace.querySelector('.channel-panel').replaceWith(testPanel.card('soultravels',{title:'SoulTravels',live:'live',verified:true},{expanded:true}));
  });
  assert.equal(await single.isVisible(),true,'a wider native header never hides the replacement inside itself');
  assert.equal(await single.evaluate(node=>!!node.closest('[data-kr-channel-source]')),false,'the replacement moves outside its new native source');
  assert.equal(await page.evaluate(()=>initialChannelHost===document.getElementById('kr-channel-root')),true,'relocating the header preserves its existing styles and profile');
  await single.locator('.channel-title').waitFor();
  assert.equal(await single.locator('.channel-title').textContent(),await multi.locator('.channel-title').textContent());
  assert.deepEqual(await single.locator('.channel-tag').allTextContents(),['English','18+'],'nested native tags are retained');
  assert.equal(await single.locator('.channel-name-button svg path').evaluate(node=>getComputedStyle(node).fill),'rgb(176, 255, 140)');
  for(const selector of ['.multi-channel-card','.channel-identity','.channel-title','.channel-tags','.channel-actions']){
    const box=panel=>panel.locator(selector).evaluate(node=>{const r=node.getBoundingClientRect();return {width:r.width,height:r.height};});
    assert.deepEqual(await box(single),await box(multi),`${selector} has the same dimensions in both views`);
  }
  for(const panel of [single,multi]){
    assert.equal(await panel.locator('.channel-panel > .channel-goals').count(),0,'goals stay inside About');
    assert.equal(await panel.locator('.multi-expanded-profile .channel-goals').count(),1);
    const about=await panel.locator('.channel-about-main').boundingBox();
    const goals=await panel.locator('.channel-goals').boundingBox();
    assert.ok(goals.x>about.x+about.width&&Math.abs(goals.y-about.y)<1,'goals align to the right of About');
    const goalCards=await panel.locator('.channel-goal').all();
    const firstGoal=await goalCards[0].boundingBox(),lastGoal=await goalCards.at(-1).boundingBox();
    assert.ok(Math.abs(firstGoal.x-lastGoal.x)<1&&lastGoal.y>firstGoal.y+firstGoal.height,'desktop goal cards stack in the side column');
    assert.deepEqual(await panel.locator('.channel-goal-title').allTextContents(),['378 followers to go!','1,958 KICKs to go!','5 subscriptions to go!']);
    assert.deepEqual(await panel.locator('.channel-goal-count').allTextContents(),['7,622 / 8K','42 / 2K','0 / 5']);
    assert.equal(await panel.locator('.channel-goal progress').count(),3);
    for(const button of await panel.locator('.channel-goal-action').all())await button.click();
  }
  assert.deepEqual(await page.evaluate(()=>goalActions),['follow','gift','subscribe','follow','gift','subscribe'],'goal actions keep their native handlers in both views');
  assert.equal(await page.locator('.native-goal:visible').count(),0,'native goal cards do not remain duplicated');
  await page.evaluate(()=>{document.querySelector('[data-goal=gift] .native-count').textContent='50 / 2K';testPanel.refresh();});
  assert.equal(await single.locator('.channel-goal-count').nth(1).textContent(),'50 / 2K','live goal counts update');
  await page.evaluate(()=>{window.savedGoals=document.createDocumentFragment();const native=document.getElementById('native-goals');while(native.firstChild)savedGoals.append(native.firstChild);testPanel.refresh();});
  assert.equal(await single.locator('.channel-goals').count(),0,'channels without active goals have no empty goals row');
  assert.equal(await single.locator('.multi-expanded-profile').evaluate(node=>getComputedStyle(node).display),'block','About keeps the full width when goals disappear');
  await page.evaluate(()=>{document.getElementById('native-goals').append(savedGoals);testPanel.refresh();});
  assert.equal(await single.locator('.channel-goal').count(),3,'goals loaded after the header appear automatically');
  await page.evaluate(()=>{window.extraGoals=[...document.querySelectorAll('.native-goal')].slice(1);for(const goal of extraGoals)goal.remove();testPanel.refresh();});
  assert.equal(await single.locator('.channel-goal').count(),1);
  assert.ok(await single.locator('.channel-goal').evaluate(node=>node.getBoundingClientRect().width<=340),'a single goal keeps a compact width');
  await page.evaluate(()=>{document.getElementById('native-goals').append(...extraGoals);testPanel.refresh();});
  for(const width of [760,430]){await page.setViewportSize({width,height:900});await page.evaluate(()=>testPanel.refresh());assert.equal(await single.isVisible(),true);assert.equal(await single.locator('.channel-panel').evaluate(node=>node.scrollWidth<=node.clientWidth+1),true,'goals fit narrow layouts');}
  const about=await single.locator('.channel-about-main').boundingBox(),stackedGoals=await single.locator('.channel-goals').boundingBox();
  assert.ok(Math.abs(about.x-stackedGoals.x)<1&&stackedGoals.y>=about.y+about.height,'narrow layouts put goals below About');
  await page.setViewportSize({width:1180,height:900});
  await mkdir('artifacts',{recursive:true});
  await page.screenshot({path:`artifacts/${engine.name()}-current-native-header.png`,fullPage:true});
  await page.evaluate(()=>{const workspace=document.getElementById('workspace').shadowRoot,list=document.createElement('div');list.id='multi-channel-list';list.append(testPanel.card('soultravels',{title:'SoulTravels',live:'live',verified:true},{expanded:true}),testPanel.card('other-channel',{title:'Other channel',streamTitle:'Channel without active goals',live:'live'},{expanded:true}));workspace.querySelector('.channel-panel').replaceWith(list);});
  const gridCards=multi.locator('#multi-channel-list>.channel-panel');
  const tall=await gridCards.nth(0).boundingBox(),short=await gridCards.nth(1).boundingBox();
  assert.ok(short.height<tall.height-100,'a channel without goals keeps its natural height beside one with goals');
  await multi.screenshot({path:`artifacts/${engine.name()}-channel-grid-natural-heights.png`});
  await page.evaluate(()=>testPanel.setEnabled(false));assert.equal(await page.locator('.native-goal:visible').count(),3,'disabling restores native goals');
  console.log(`${engine.name()}: persistent responsive header, React replacement, matching layouts, exact badge, goal progress, native goal actions, live updates and restoration passed`);
}finally{await browser.close();}
