import {kickIdleScripts} from './kick-content-scripts.mjs';
import playwright from 'playwright';
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const root = fileURLToPath(new URL('../', import.meta.url));
const fixture = (await readFile(path.join(root, 'tests/fixture.html'), 'utf8')).replace('<header>Stream chat</header>','<header style="position:relative"><span>Stream chat</span><button style="position:absolute;right:8px;top:5px;width:36px;height:36px;padding:0" aria-label="Show active chatters" onclick="window.mainChatterOpens=(window.mainChatterOpens||0)+1">People</button></header>').replace('</body>', `<script>${await readFile(path.join(root, 'tests/design-fixture.js'), 'utf8')}</script></body>`);
await mkdir(path.join(root, 'artifacts'), { recursive: true });
const report = [];
const {version}=JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
const mediaFixture=`data:audio/wav;base64,${(await readFile(path.join(root,'tests/silence.wav'))).toString('base64')}`;

// Keep browser runtimes in separate processes on this Windows runner.
if (!process.env.KR_ENGINE) {
  for (const engine of ['chromium', 'firefox']) {
    const run = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
      cwd: root, env: { ...process.env, KR_ENGINE: engine }, stdio: 'inherit', windowsHide: true
    });
    if (run.status !== 0) process.exit(run.status || 1);
    report.push(...JSON.parse(await readFile(path.join(root, `artifacts/${engine}-results.json`), 'utf8')));
  }
  await writeFile(path.join(root, 'artifacts/browser-results.json'), `${JSON.stringify(report, null, 2)}\n`);
  process.exit(0);
}

for (const engine of (process.env.KR_ENGINE ? [process.env.KR_ENGINE] : ['chromium', 'firefox'])) {
  let context, browser;
  const errors = [];
  const extension = path.join(root, 'dist/chrome');
  if (engine === 'chromium') {
    context = await playwright.chromium.launchPersistentContext(path.join(root, `tmp/test-profile-${Date.now()}`), {
      executablePath: process.env.KR_CHROMIUM || playwright.chromium.executablePath(),
      headless: true, viewport: { width: 1600, height: 1000 },
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
    });
  } else {
    browser = await playwright.firefox.launch({ executablePath: process.env.KR_FIREFOX || playwright.firefox.executablePath(), headless: true });
    context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    await context.addInitScript({path:path.join(root,'extension/scroll.js')});await context.addInitScript({path:path.join(root,'extension/native-search-bridge.js')});
    // Firefox engine check. The API shim is explicit: this does not claim a signed add-on install test.
    await context.addInitScript(() => {
      const listeners = [];
      let stored = {};
      window.browser = {
        runtime: { getURL: file => `https://kick.com/__extension/${file}` },
        storage: {
          local: {
            get: async () => structuredClone(stored),
            set: async patch => { const oldValue = stored.settings; stored = structuredClone({ ...stored, ...patch }); for (const cb of listeners) cb({ settings: { oldValue, newValue: stored.settings } }, 'local'); }
          }, onChanged: { addListener: cb => listeners.push(cb) }
        }
      };
    });
    await context.route('https://kick.com/__extension/ui.css', route => route.fulfill({ contentType: 'text/css', path: path.join(root, 'extension/ui.css') }));
  }
  let panelFetches=0;
  try {
    await context.route('https://files.kick.com/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="180"><rect width="640" height="180" fill="#263b45"/><text x="32" y="105" font-family="sans-serif" font-size="30" fill="#b8e8df">TEST CHANNEL PANEL</text></svg>'}));
    await context.route('https://kick.com/**', route => {
      if (route.request().url().includes('/__extension/')) return route.fallback();
      if(/^\/api\/v1\/channels\/[^/]+\/links$/.test(new URL(route.request().url()).pathname)){
        panelFetches++;return route.fulfill({json:[{title:'Studio',image:{url:'https://files.kick.com/test-panel.webp'},link:'https://example.com/studio',description:'# Welcome\n\n**Live music** and [studio updates](https://example.com).\n\n- Weekly sets\n- New tracks'},{title:'Info',description:'<p>Readable <strong>formatted text</strong></p><img src="javascript:alert(1)" onerror="window.badProfileMarkup=true"><script>window.badProfileMarkup=true</script><iframe src="https://evil.test"></iframe>'}]});
      }
      if(new URL(route.request().url()).pathname==='/api/v2/channels/aurora/clips')return route.fulfill({json:{clips:[{id:`clip_${'1'.padStart(26,'0')}`,title:'Aurora profile clip',duration:32,views:17}]}});
      if(new URL(route.request().url()).pathname.startsWith('/api/v2/channels/')){
        const slug=new URL(route.request().url()).pathname.split('/').pop();
        if(slug==='third')return route.fulfill({status:403,body:'Unavailable'});
        return route.fulfill({json:{slug,user:{username:slug,bio:`**About ${slug}**\n\nLive sessions and new music.`,twitter:`${slug}_live`,instagram:'https://evil.test/untrusted'},livestream:{is_live:true,session_title:`${slug} live session`,viewer_count:1428,categories:[{name:slug==='aurora'?'Music':'Just Chatting'}]}}});
      }
      if (new URL(route.request().url()).pathname.startsWith('/popout/')) return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><body style="margin:0;background:#101014;color:#eee;font:13px system-ui"><header style="height:50px;display:flex;align-items:center;justify-content:space-between;padding:0 12px"><span>Chat</span><button aria-label="Show active chatters" onclick="document.getElementById('active-chatters').showModal()">People</button></header><dialog id="active-chatters" style="position:fixed;inset:10px;max-width:calc(100% - 20px);background:#24242c;color:white"><h2>Active chatters <span title="123">(123)</span></h2><input aria-label="Search active chatters" type="search"><button onclick="this.closest('dialog').close()">Close chatters</button></dialog><div id="chatroom-messages">Native chat fixture <button id="frame-username">fixture-user</button></div><div id="user-identity" role="dialog" hidden style="position:fixed;top:40px;right:var(--chat-width,340px);width:356px;padding:16px;background:#24242c"><strong>fixture-user</strong><button id="frame-reply">Reply</button><button id="frame-close">Close user card</button></div><script>window.frameReplies=0;document.getElementById("frame-username").onclick=()=>document.getElementById("user-identity").hidden=false;document.getElementById("frame-reply").onclick=()=>window.frameReplies++;document.getElementById("frame-close").onclick=()=>document.getElementById("user-identity").hidden=true;</script></body></html>` });
      return route.fulfill({ contentType: 'text/html', body: fixture });
    });
    await context.route('https://player.kick.com/**', route => route.fulfill({ contentType: 'text/html', body: `<html><body style="margin:0;background:#0b0b0e;color:#858592;display:grid;place-items:center;font:12px system-ui"><div>Kick player fixture · silent local audio</div><video src="${mediaFixture}" loop autoplay muted playsinline style="width:1px;height:1px;position:absolute;opacity:0"></video><script>
      window.controlMessages=0;
      window.addEventListener('message',e=>{if(e.data?.type==='kick-refined:control')window.controlMessages++;});
    </script></body></html>` }));
    const pageReady = context.waitForEvent('page');
    const page = await context.newPage().catch(error => {
      // Firefox 142 can return its target ID before Playwright registers the page.
      // The page was created; await its public event rather than creating another.
      if (engine === 'firefox' && error.message.includes("reading '_page'")) return pageReady;
      throw error;
    });
    await pageReady;
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('https://kick.com/aurora');
    if (engine === 'firefox') {
      await page.addStyleTag({ path: path.join(root, 'extension/theme.css') });
      await page.addStyleTag({ path: path.join(root, 'extension/polish.css') });
      for (const file of kickIdleScripts(JSON.parse(await readFile(path.join(root,'dist/firefox/manifest.json'),'utf8')))) await page.addScriptTag({ path: path.join(root, 'extension', file) });
    }
    await page.locator('#kr-root').waitFor();
    await page.waitForFunction(() => document.documentElement.dataset.krEnabled === 'true');
    if (engine === 'chromium') {
      const extensionURL = await page.locator('#kr-root').evaluate(el => el.shadowRoot.querySelector('link').href.replace('ui.css', 'popup.html'));
      const setup = await context.newPage(); await setup.goto(extensionURL);
      // This is the project-owned test profile, never the user's extension store.
      await setup.evaluate(() => chrome.storage.local.clear()); await setup.close();
      await page.reload(); await page.locator('#kr-root').waitFor();
      await page.waitForFunction(() => document.documentElement.dataset.krEnabled === 'true');
    }
    const button = page.locator('#kr-root').getByRole('button', { name: 'Immersion settings' });
    await page.waitForFunction(() => document.querySelector('[data-kr-search-field]'));
    // Extension controls must not compete with the native account area.
    assert.equal(await page.evaluate(() => document.querySelector('nav').contains(document.getElementById('kr-root'))), false);
    const profile = page.getByRole('button', { name: 'Your profile', exact: true });
    await profile.click();
    await page.getByRole('menuitem', { name: 'Profile settings' }).waitFor({ state: 'visible' });
    await profile.click();
    await page.getByRole('searchbox', { name: 'Search Kick' }).fill('music');
    assert.equal(await page.getByRole('searchbox', { name: 'Search Kick' }).inputValue(), 'music');
    const surface = await page.locator('#chat-input-wrapper').evaluate(el => ({ border: getComputedStyle(el).borderTopWidth, editorBorder: getComputedStyle(el.querySelector('[data-testid="chat-input"]')).borderTopWidth }));
    assert.deepEqual(surface, { border: '1px', editorBorder: '0px' });
    await page.getByRole('button', { name: 'Emotes', exact: true }).hover();
    assert.equal(await page.locator('#fixture-tooltip').evaluate(el => getComputedStyle(el).color), 'rgb(220, 220, 228)');
    await page.screenshot({ path: path.join(root, `artifacts/${engine}-tooltip-v2.png`) });
    const liveNotice=page.locator('#fixture-live-notice');
    await page.locator('#fixture-notice-zone').evaluate(el=>el.hidden=false);
    await liveNotice.getByRole('link',{name:'Watch',exact:true}).waitFor();
    assert.equal(await liveNotice.getByRole('link',{name:'Watch',exact:true}).getAttribute('href'),'/cuffem');
    assert.equal(await page.locator('#fixture-generic-watch').textContent(),'Watch now','unrelated links retain their label');
    await liveNotice.locator(':scope > div > a > span').evaluate(el=>el.textContent='Watch now');
    await page.waitForFunction(()=>document.querySelector('#fixture-live-notice > div > a > span')?.textContent==='Watch');
    await liveNotice.screenshot({path:path.join(root,`artifacts/${engine}-live-notice.png`)});
    await liveNotice.getByRole('link',{name:'Watch',exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>window.nativeNoticeActions),['watch'],'native watch handler is preserved');
    await page.locator('#fixture-notice-zone').evaluate(el=>el.hidden=false);
    await liveNotice.getByRole('button',{name:'Dismiss notification',exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>window.nativeNoticeActions),['watch','dismiss'],'native dismiss handler is preserved');
    await page.locator('#chatroom-messages button[data-prevent-expand]').click();
    await page.locator('#user-identity').waitFor({ state: 'visible' });
    await page.locator('#fixture-card-reply').click(); await page.locator('#fixture-card-mute').click();
    assert.deepEqual(await page.evaluate(() => window.nativeCardActions), ['reply', 'mute']);
    await page.screenshot({ path: path.join(root, `artifacts/${engine}-usercard-v2.png`) });
    await page.getByRole('button', { name: 'Close user card' }).click();
    await page.locator('#fixture-reply-trigger').hover();
    const replyPreview=page.locator('.kr-reply-preview');
    await replyPreview.waitFor();
    assert.equal(await replyPreview.locator('header strong').textContent(),'synthwave','preview shows the original author');
    assert.equal(await replyPreview.locator('.message').textContent(),'Original message: this track has such a clean transition. What is the title?','quote comes directly from the reply line');
    assert.equal(await page.locator('#fixture-reply-tooltip').isVisible(),false,'native duplicate is suppressed');
    assert.equal(await page.locator('#fixture-reply-shell').isVisible(),false,'the entire native portal is hidden, including its background');
    const longWidth=(await replyPreview.boundingBox()).width;
    const triggerBox=await page.locator('#fixture-reply-trigger').boundingBox();
    assert.ok(Math.abs((await replyPreview.boundingBox()).x-triggerBox.x)<30,'preview stays aligned with the reply line');
    await page.screenshot({path:path.join(root,`artifacts/${engine}-reply-preview-long.png`)});
    await replyPreview.hover();await page.waitForTimeout(220);
    assert.equal(await replyPreview.count(),1,'moving onto the preview keeps it open');
    await page.mouse.move(0,0);await replyPreview.waitFor({state:'detached'});
    await page.locator('#fixture-second-reply .inline').evaluate(el=>el.textContent='lol');
    await page.locator('#fixture-second-reply').hover();await replyPreview.waitFor();
    assert.equal(await replyPreview.locator('header strong').textContent(),'another_author');
    assert.equal(await replyPreview.locator('.message').textContent(),'lol');
    assert.ok((await replyPreview.boundingBox()).width<longWidth-40,'short replies shrink to their content');
    await page.screenshot({path:path.join(root,`artifacts/${engine}-reply-preview-short.png`)});
    await page.keyboard.press('Escape');await replyPreview.waitFor({state:'detached'});
    await page.mouse.move(0,0);
    await page.locator('#fixture-reply-shell').evaluate(el=>el.remove());
    for(let attempt=0;attempt<3;attempt++){
      await page.locator('#fixture-reply-trigger').hover();await replyPreview.waitFor();
      assert.equal(await replyPreview.locator('header strong').textContent(),'synthwave','reopens consistently without a native tooltip');
      await page.mouse.move(0,0);await replyPreview.waitFor({state:'detached'});
    }
    await page.locator('#fixture-reply-trigger').focus();await replyPreview.waitFor();
    await page.locator('#fixture-reply-trigger').evaluate(el=>el.blur());await replyPreview.waitFor({state:'detached'});
    await button.click();
    const settings = page.locator('#kr-root #settings-dialog');
    await settings.waitFor({ state: 'visible' });
    assert.equal(await page.locator('#kr-root .toolbar button').count(), 1);
    assert.equal(await page.locator('#kr-root .toolbar').innerText(), 'Immersion');
    await settings.getByRole('tab', {name:'Chat', exact:true}).click();
    assert.equal(await settings.locator('#performance').isChecked(), false);
    await settings.locator('#performance').check();
    await page.waitForFunction(() => document.documentElement.dataset.krPerformance === 'true');
    await settings.getByRole('tab', {name:'Privacy'}).click();
    assert.equal(await settings.locator('#compat-status').textContent(), '● Native chat detected · Sidebar detected');
    await settings.getByRole('tab', {name:'Appearance'}).click();
    await settings.locator('#compact').check();
    await settings.locator('#hideRecommended').check();
    await page.waitForFunction(() => document.documentElement.dataset.krHideRecommended === 'true');
    assert.equal(await page.locator('[data-kr-section="recommended"]').isVisible(), false);
    await settings.getByRole('radio',{name:'Violet'}).check();
    await settings.locator('#chatWidth').fill('400');
    await settings.locator('#fontSize').fill('16');
    await page.waitForFunction(() => document.querySelector('#channel-chatroom').getBoundingClientRect().width === 400);
    await page.screenshot({ path: path.join(root, `artifacts/${engine}-settings.png`) });
    await settings.getByRole('button', { name: 'Close settings' }).click();

    assert.equal(await page.locator('#kr-sidebar-filter').count(),0,'the sidebar search and label are removed');

    await page.keyboard.press('Alt+k');
    const palette = page.locator('#kr-root #switch-dialog');
    await palette.waitFor({ state: 'visible' });
    const search = palette.getByRole('combobox',{name:'Search Kick',exact:true});
    await page.evaluate(()=>{window.nativeHotkeys=[];});
    await search.pressSequentially('tmTM');
    assert.equal(await search.inputValue(),'tmTM');
    assert.deepEqual(await page.evaluate(()=>window.nativeHotkeys),[],'Kick capture-phase T/M shortcuts are isolated from the switcher');
    await search.fill('');
    assert.ok(await palette.locator('.option .avatar img').count() > 0);
    assert.ok(await palette.locator('.live-status[data-live="live"]').count() > 0);
    assert.ok(await palette.locator('.live-status[data-live="offline"]').count() > 0);
    const searchGeometry = await palette.locator('.search').evaluate(el => {
      const outer = el.getBoundingClientRect(), input = el.querySelector('input').getBoundingClientRect(), esc = el.querySelector('kbd').getBoundingClientRect();
      return { fits: input.right <= esc.left && esc.right < outer.right, outline: getComputedStyle(el.querySelector('input')).outlineStyle };
    });
    assert.equal(searchGeometry.fits, true, 'Keyboard shortcut has its own space beside the focus highlight');
    assert.equal(searchGeometry.outline, 'none');
    const liveAvatar=page.locator('[data-testid="sidebar-following-channel-1"] img');
    assert.equal(await liveAvatar.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
    assert.equal(await page.locator('[data-testid="sidebar-following-channel-2"] img').evaluate(el => getComputedStyle(el).outlineStyle), 'none');
    await page.evaluate(()=>{
      const sidebar=document.getElementById('sidebar-wrapper');
      const row=sidebar.querySelector('[data-testid="sidebar-following-channel-1"]');
      row.querySelector('.count').innerHTML='<span class="bg-brand-bg-default" style="display:inline-block;width:8px;height:8px"></span><span>2.4K</span>';
      const dot=document.createElement('span');dot.className='fixture-extra-dot bg-brand-bg-default';dot.style.cssText='display:inline-block;width:6px;height:6px';row.prepend(dot);
    });
    assert.equal(await page.locator('[data-testid="sidebar-following-channel-1"] .fixture-extra-dot').isVisible(),false);
    assert.equal(await page.locator('[data-testid="sidebar-following-channel-1"] .count .bg-brand-bg-default').isVisible(),true);
    assert.equal(await page.locator('[data-testid="sidebar-following-channel-1"] .count').isVisible(),true);
    await liveAvatar.hover();
    assert.equal(await page.evaluate(()=>{
      const row=document.querySelector('[data-testid="sidebar-following-channel-1"]');
      row.querySelector('.count span:last-child').title='2417';
      const rect=row.getBoundingClientRect(),portal=document.createElement('div');
      portal.setAttribute('data-radix-popper-content-wrapper','');
      portal.style.cssText=`position:fixed;left:${rect.right+4}px;top:${rect.top}px`;
      portal.innerHTML='<div class="z-tooltip" data-state="delayed-open" data-side="right"><div class="flex w-80" style="width:320px"><div class="pt-0.5"><div class="aspect-video w-full" style="position:relative;aspect-ratio:16/9"><div class="ui-skeleton" aria-hidden="true" style="width:320px;aspect-ratio:16/9;background:grey"></div></div></div><div><div title="Late night music">Late night music</div></div></div><span role="tooltip" hidden>Late night music</span></div>';
      document.body.append(portal);
      const pane=portal.firstElementChild,outer=pane.getBoundingClientRect(),skeleton=pane.querySelector('.ui-skeleton').getBoundingClientRect();
      return row.matches(':hover')&&!pane.hasAttribute('data-kr-sidebar-preview')&&getComputedStyle(pane).opacity==='0'&&skeleton.left>outer.left&&skeleton.right<outer.right;
    }),true,'the loading skeleton fits before the video mounts or Immersion annotates the card');
    const sidebarPreview=page.locator('[data-kr-sidebar-preview-ready]');
    await sidebarPreview.waitFor();
    assert.deepEqual(await sidebarPreview.evaluate(async pane=>{
      const outer=pane.getBoundingClientRect(),frame=pane.querySelector('.aspect-video'),skeleton=frame.firstElementChild.getBoundingClientRect();
      const title=pane.querySelector('[data-kr-sidebar-preview-title]'),viewers=title.querySelector('[data-kr-sidebar-preview-count]');
      const player=document.createElement('video');player.style.cssText='position:absolute;inset:0;width:100%;height:100%';
      frame.replaceChildren(player);
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const media=player.getBoundingClientRect(),after=pane.getBoundingClientRect();
      const colorProbe=document.createElement('span');colorProbe.style.color='var(--kr-accent)';pane.append(colorProbe);
      const icon=viewers.querySelector('svg'),accent=getComputedStyle(colorProbe).color;
      const result={fits:media.left>outer.left&&media.right<outer.right,steady:outer.width===after.width&&outer.height===after.height&&skeleton.width===media.width&&skeleton.height===media.height&&getComputedStyle(pane).opacity==='1'&&pane.hasAttribute('data-kr-sidebar-preview-ready'),caption:title.firstChild.textContent,count:viewers.textContent,accent:getComputedStyle(viewers).color===accent&&getComputedStyle(icon).color===accent,white:getComputedStyle(title).color==='rgb(255, 255, 255)',icon:icon.getBoundingClientRect().width>0&&icon.getAttribute('stroke')==='currentColor'&&icon.getAttribute('aria-hidden')==='true'};
      pane.parentElement.remove();return result;
    }),{fits:true,steady:true,caption:'Late night music',count:'2,417 viewers',accent:true,white:true,icon:true});
    await page.evaluate(()=>{
      const sidebar=document.getElementById('sidebar-wrapper');
      sidebar.classList.add('w-(--sidebar-collapsed-width)');sidebar.style.width='68px';
      for(const node of sidebar.querySelectorAll('.info,.count'))node.style.display='none';
    });
    const collapsedRow=page.locator('[data-testid="sidebar-following-channel-1"]');
    await page.addStyleTag({content:'.fixture-dot::before { content:"•";color:#b0ff8c }'});
    await collapsedRow.evaluate(row=>{row.parentElement.classList.add('fixture-dot');const dot=document.createElement('i');dot.className='fixture-unknown-dot';dot.textContent='•';row.prepend(dot);});
    assert.equal(await collapsedRow.locator('.fixture-unknown-dot').isVisible(),false);
    assert.equal(await collapsedRow.evaluate(row=>getComputedStyle(row.parentElement,'::before').content),'none');
    await collapsedRow.hover();
    assert.equal(await collapsedRow.evaluate(row=>{
      const outer=row.getBoundingClientRect(),image=row.querySelector('img').getBoundingClientRect(),rail=row.closest('#sidebar-wrapper').getBoundingClientRect();
      return Math.abs(outer.width-outer.height)<1&&Math.abs(outer.x+outer.width/2-image.x-image.width/2)<1&&Math.abs(outer.x+outer.width/2-rail.x-rail.width/2)<1;
    }),true,'collapsed hover tile is square and centered on both the avatar and the rail');
    await page.evaluate(()=>{
      const sidebar=document.getElementById('sidebar-wrapper');
      sidebar.classList.remove('w-(--sidebar-collapsed-width)');sidebar.style.removeProperty('width');
      sidebar.querySelector('.fixture-unknown-dot').remove();sidebar.querySelector('.fixture-dot').classList.remove('fixture-dot');
      for(const node of sidebar.querySelectorAll('.info,.count'))node.style.removeProperty('display');
    });
    await page.evaluate(()=>{
      const preview=document.createElement('div');preview.id='fixture-watch-preview';
      preview.className='z-popover lg:w-[370px] lg:h-[264px]';
      preview.style.cssText='position:absolute;z-index:10;display:flex;flex-direction:column;align-items:start;width:370px;height:264px;padding:20px';
      preview.innerHTML='<div><span>LIVE</span></div><div style="display:flex"><span>Fixture stream preview</span><button aria-label="Mute">Audio</button></div><div>152 watching</div><button style="width:100%">Watch now</button>';
      preview.addEventListener('click',event=>{preview.dataset.action=event.target.textContent;});
      document.querySelector('main').append(preview);
    });
    const preview=page.locator('#fixture-watch-preview');
    const previewBox=await preview.boundingBox();
    assert.ok(previewBox.width<=276&&previewBox.height<190,'the Watch now overlay fits a compact player card');
    await preview.getByRole('button',{name:'Mute',exact:true}).click();
    assert.equal(await preview.getAttribute('data-action'),'Audio');
    await preview.getByRole('button',{name:'Watch now',exact:true}).click();
    assert.equal(await preview.getAttribute('data-action'),'Watch now');
    await preview.evaluate(node=>node.remove());
    assert.equal(await page.locator('[data-testid="sidebar-following-channel-1"]').evaluate(el => getComputedStyle(el).boxShadow), 'none');
    await search.fill('night');
    assert.equal(await palette.locator('#channel-results').getByRole('option').count(), 1);
    const navigationsBeforeSwitch=await page.evaluate(()=>window.nativeNavigations);
    await search.press('Enter');
    assert.equal(new URL(page.url()).pathname, '/nightshift');
    assert.equal(await page.evaluate(() => window.nativeNavigations), navigationsBeforeSwitch+1, 'uses native link handler');
    await page.keyboard.press('Alt+k');
    await palette.waitFor({ state: 'visible' });
    assert.equal(await palette.locator('#channel-results').getByRole('option').filter({hasText:'nightshift'}).count(),1);
    await page.screenshot({ path: path.join(root, `artifacts/${engine}-switcher.png`) });
    await search.press('Escape');
    await palette.waitFor({state:'hidden'});
    await page.locator('main').click({position:{x:20,y:20}});
    await page.keyboard.press('t'); await page.keyboard.press('m');
    assert.deepEqual(await page.evaluate(()=>window.nativeHotkeys),['KeyT','KeyM'],'native shortcuts still work outside Refined');

    // Native sidebar dragging starts inline multiview, without navigation/reload.
    assert.equal(await page.locator('#kr-multi-root').count(), 0);
    let originalTabTitle=await page.title();
    const source=page.locator('[data-testid="sidebar-following-channel-1"]');
    const dragSource=await source.boundingBox(),dragDestination=await page.locator('main').boundingBox();
    await page.waitForFunction(()=>document.querySelector('[data-testid="sidebar-following-channel-1"]')?.draggable);
    const grabX=dragSource.x+dragSource.width/2,grabY=dragSource.y+dragSource.height/2;
    await page.mouse.move(grabX,grabY);await page.mouse.down();
    await page.mouse.move(grabX+30,grabY,{steps:5});await page.mouse.move(dragDestination.x+180,dragDestination.y+120,{steps:8});
    const dragPreview=page.locator('#kr-multi-drop');await dragPreview.waitFor();
    assert.equal(await dragPreview.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)','the overlay stays transparent above the playing stream');
    assert.equal(await page.locator('#kr-multi-root').count(),0,'preview does not activate or load multiview');
    assert.equal(await dragPreview.locator('.preview-tile,.multi-header,.multi-grid').count(),0,'dragging does not clone a fake workspace');
    assert.equal(await dragPreview.locator('.stream-drop-zone[data-allowed="true"]').count(),1);
    assert.equal(await dragPreview.locator('.stream-drop-zone').textContent(),'','stream dragging uses a border without instructional captions');
    assert.equal(await dragPreview.locator('iframe,video').count(),0,'dragging never creates media players');
    assert.equal(await dragPreview.locator('.stream-drop-zone').evaluate(el=>getComputedStyle(el).backdropFilter),'none','dragging does not blur the playing stream');
    assert.equal(await page.locator('#kr-drag-chip').isVisible(),true);
    await page.screenshot({path:path.join(root,`artifacts/${engine}-drag-preview-v9.png`)});
    await page.mouse.up();
    const multi = page.locator('#kr-multi-root .multiview');
    await multi.waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(()=>document.querySelector('main').contains(document.getElementById('kr-multi-root'))),true);
    assert.equal(await page.locator('dialog.multiview').count(),0);
    assert.equal(new URL(page.url()).pathname,'/nightshift');
    assert.equal(await page.evaluate(()=>window.nativeNavigations),navigationsBeforeSwitch+1);
    assert.equal(await page.evaluate(()=>document.getElementById('video-player')===window.originalVideo && window.originalVideo.parentElement===window.originalPlayer),true);
    assert.equal(await page.locator('.stream-info').isVisible(),false,'single-channel info is hidden in multiview');
    assert.equal(await page.locator('main .below').isVisible(),false,'the original channel bio panels are hidden');
    await page.locator('#chatroom-messages button[data-prevent-expand]').click();
    await page.waitForTimeout(220);
    await page.locator('#user-identity').waitFor({state:'visible',timeout:2000});
    await page.locator('#fixture-card-reply').click();
    assert.equal(await page.evaluate(()=>window.nativeCardActions.at(-1)),'reply','native username cards work during multiview');
    await page.getByRole('button',{name:'Close user card'}).click();
    await page.evaluate(()=>{const portal=document.createElement('div');portal.id='fixture-late-user-portal';document.querySelector('main').append(portal);});
    await page.waitForFunction(()=>document.getElementById('fixture-late-user-portal').dataset.krSingleInfo==='true');
    const lateDisplay=await page.evaluate(()=>{const portal=document.getElementById('fixture-late-user-portal');portal.append(document.getElementById('user-identity'));document.querySelector('#chatroom-messages button[data-prevent-expand]').click();return getComputedStyle(portal).display;});
    assert.notEqual(lateDisplay,'none','a newly mounted user card is immediately visible before the next refresh');
    await page.waitForFunction(()=>!document.getElementById('fixture-late-user-portal').hasAttribute('data-kr-single-info'));
    await page.locator('#fixture-card-mute').click();
    assert.equal(await page.evaluate(()=>window.nativeCardActions.at(-1)),'mute');
    await page.getByRole('button',{name:'Close user card'}).click();
    assert.equal(await multi.locator('.multi-summary-channel').count(),0);
    await page.waitForFunction(()=>document.title.startsWith('Multistream:')&&document.title.includes('aurora')&&document.title.includes('nightshift'));
    await page.evaluate(()=>{document.title='Updated original channel title';});
    originalTabTitle='Updated original channel title';
    await page.waitForFunction(()=>document.title.startsWith('Multistream:'));
    const channelPicker=multi.getByRole('group',{name:'Switch stream details'});
    await channelPicker.getByRole('button',{name:'aurora',exact:true}).click();
    await channelPicker.getByText('aurora live session',{exact:true}).waitFor();
    assert.equal(await channelPicker.getByRole('button',{name:'aurora',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await channelPicker.getByRole('button',{name:'nightshift',exact:true}).isVisible(),true);
    assert.equal(await multi.locator('.multi-channel-card').count(),1,'the workspace shows one shared channel card');
    const detailsButton=multi.getByRole('button',{name:'Channel details for aurora',exact:true});
    const tileProfile=multi.locator('.multi-tile[data-channel="aurora"] .multi-tile-identity a');
    assert.equal(await channelPicker.evaluate(node=>node.parentElement.hasAttribute('data-channel-pool')),true,'Grid has one dedicated pool card');
    assert.equal(await channelPicker.locator('.channel-pool-avatar').count(),2);
    assert.equal(await multi.locator('.multi-channel-card .channel-actions').isVisible(),false,'channel actions stay tucked away until expanded');
    assert.equal(await tileProfile.isVisible(),true,'Grid retains the name on each player');
    assert.equal(await tileProfile.getAttribute('href'),'/aurora?tab=overview');
    assert.equal(await tileProfile.getAttribute('target'),'_blank');
    await detailsButton.hover();assert.equal(await multi.locator('.multi-expanded-profile').count(),0,'hover never opens the channel profile');
    const panelsBeforeExpansion=panelFetches;
    assert.equal(await multi.locator('.profile-panel img').count(),0,'support discovery does not render or load panel images');
    await detailsButton.click();const expanded=multi.getByRole('region',{name:'About aurora',exact:true});await expanded.waitFor();
    await expanded.locator('.profile-panel').first().waitFor();assert.equal(panelFetches,panelsBeforeExpansion,'profile expansion reuses channel panel data from support discovery');
    const summary=multi.locator('.multi-channel-card[data-channel="aurora"]');
    assert.equal(await summary.locator('.channel-actions').isVisible(),true);
    assert.equal(await summary.locator('.channel-viewers').textContent(),'1,428 watching');
    assert.equal(await summary.locator('.channel-viewers svg').count(),1,'viewer count has an icon');
    assert.equal(await expanded.locator('.profile-identity').count(),0,'expanded bio does not repeat the channel heading');
    assert.equal(await expanded.getByText('1,428 viewers',{exact:true}).count(),0,'viewer count appears only in the summary');
    assert.equal(await detailsButton.locator('svg').count(),1,'expansion uses a chevron');
    assert.equal(await expanded.locator('.profile-socials a').count(),2,'only the validated social and channel link render');
    assert.equal(await expanded.locator('[data-social-platform="X"]').getAttribute('href'),'https://x.com/aurora_live');
    assert.equal(await expanded.locator('.profile-bio strong').textContent(),'About aurora');
    assert.equal(await expanded.locator('.profile-panel li').count(),2,'panel markdown lists are formatted');
    assert.equal(await expanded.locator('script,iframe,[onerror]').count(),0,'publisher markup cannot introduce active content');
    assert.equal(await page.evaluate(()=>window.badProfileMarkup),undefined);
    // Larger workspace controls can place lazy panel images below the viewport.
    await expanded.locator('.profile-panel').first().scrollIntoViewIfNeeded();
    await expanded.locator('.profile-panel img').first().waitFor();
    await page.waitForTimeout(180);await expanded.screenshot({path:path.join(root,`artifacts/${engine}-expanded-profile-v10.png`)});
    for(const slug of ['nightshift','aurora','nightshift','aurora']){
      await channelPicker.getByRole('button',{name:slug,exact:true}).click();
      await multi.getByRole('region',{name:`About ${slug}`,exact:true}).waitFor();
      assert.equal(await multi.locator(`.multi-channel-card[data-channel="${slug}"] .channel-actions`).isVisible(),true,'switching channels keeps the drawer open');
      assert.equal(await multi.locator('#kr-channel-library').count(),1,'returning to a cached channel restores its profile tabs');
    }
    await detailsButton.click();assert.equal(await multi.locator('.multi-expanded-profile').count(),0);
    await tileProfile.click();
    const inlineProfile=multi.locator('#kr-channel-library');
    await inlineProfile.getByRole('link',{name:'Clips',exact:true}).click();
    await inlineProfile.getByRole('link',{name:'Aurora profile clip',exact:true}).waitFor();
    assert.equal(new URL(page.url()).pathname,'/nightshift');
    assert.equal(await page.evaluate(()=>document.getElementById('video-player')===window.originalVideo),true);
    await detailsButton.click();
    assert.equal(await inlineProfile.count(),0);
    assert.equal(await multi.locator('#multi-audio-source').count(),0);
    for(const slug of ['aurora','nightshift'])for(const action of ['Remove','Fullscreen'])assert.equal(await multi.getByRole('button',{name:`${action} ${slug}`,exact:true}).isVisible(),true);
    assert.doesNotMatch(await multi.textContent(),/Watching together|Drag channels here to add streams/);
    await page.waitForFunction(()=>{
      const native=window.originalPlayer.getBoundingClientRect(),target=document.getElementById('kr-multi-root').shadowRoot.querySelector('[data-channel="nightshift"] .multi-player').getBoundingClientRect();
      return Math.abs(native.left-target.left)<2&&Math.abs(native.top-target.top)<2&&Math.abs(native.width-target.width)<2&&Math.abs(native.height-target.height)<2;
    });
    await profile.click(); await page.getByRole('menuitem',{name:'Profile settings'}).waitFor({state:'visible'}); await profile.click();
    await source.dragTo(page.locator('main'), { targetPosition: { x:180,y:120 } });
    assert.equal(await multi.locator('.multi-tile').count(),2,'duplicate drops do not add players');
    const transfer=await page.evaluateHandle(()=>new DataTransfer());
    await source.dispatchEvent('dragstart',{dataTransfer:transfer});
    await page.locator('#kr-multi-drop').waitFor();
    assert.equal(await page.locator('#kr-multi-drop .stream-drop-zone').getAttribute('data-allowed'),'false','duplicate streams are rejected before dropping');
    assert.match(await page.locator('#kr-multi-drop .stream-drop-zone').getAttribute('aria-label'),/Already in this workspace/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#kr-multi-drop').count(),0,'canceling a drag removes its drop target');
    assert.equal(await page.locator('#kr-drag-chip').count(),0,'canceling also removes the custom drag card');
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.krDragging),undefined);
    await multi.getByRole('button',{name:'Manage',exact:true}).click();
    const multiInput=multi.getByRole('combobox',{name:'Add channel to multiview'});
    await multiInput.fill(''); await page.evaluate(()=>{window.nativeHotkeys=[];}); await multiInput.pressSequentially('tm');
    assert.equal(await multiInput.inputValue(),'tm');assert.deepEqual(await page.evaluate(()=>window.nativeHotkeys),[]);
    await multiInput.fill('');
    await multi.getByRole('combobox',{name:'Player mode',exact:true}).selectOption('embed');
    const addStream = async slug => { await multi.getByRole('combobox', { name: 'Add channel to multiview' }).fill(slug); await multi.getByRole('button', { name: 'Add stream', exact: true }).click(); };
    assert.equal(await multi.locator('.multi-player iframe').count(), 1,'the current stream reuses its native player');
    await page.waitForFunction(() => [...document.querySelector('#kr-multi-root').shadowRoot.querySelectorAll('.multi-player iframe')].every(f => !!f.contentWindow));
    await multi.locator('.multi-player iframe').contentFrame().locator('video').waitFor({state:'attached'});
    for (const frame of page.frames().filter(f => f.url().startsWith('https://player.kick.com/'))) {
      await frame.waitForSelector('video', { state: 'attached' });
      if (engine === 'firefox') for(const file of ['player-dom.js','player-controls.js','player-frame.js']) await frame.addScriptTag({ path: path.join(root, 'extension',file) });
    }
    const auroraPlayer = page.frames().find(f => f.url().startsWith('https://player.kick.com/aurora'));
    await page.evaluate(()=>{const bar=document.createElement('div');bar.className='z-controls bottom-0';bar.style.cssText='position:absolute;bottom:0;left:0;width:100%;height:40px';bar.innerHTML='<button aria-label="Quality" aria-haspopup="menu" aria-controls="test-native-quality">Quality</button>';bar.querySelector('button').onclick=()=>{const menu=document.createElement('div');menu.setAttribute('data-radix-popper-content-wrapper','');menu.style.cssText='position:fixed;right:30px;top:100px;z-index:2147483647;background:#24242c;padding:12px';menu.innerHTML='<div role="menu" id="test-native-quality"><button>1080p</button></div>';menu.querySelector('button').onclick=()=>{window.nativeQualitySelected=true;menu.remove();};document.body.append(menu);};document.querySelector('.stage').append(bar);});
    await multi.locator('.multi-tile[data-channel=nightshift][data-native-chrome=true]').waitFor();assert.equal(await page.locator('.stage .z-controls button').first().evaluate(node=>getComputedStyle(node).borderRadius),'7px','native controls share workspace styling');
    assert.equal(await liveAvatar.evaluate(node=>getComputedStyle(node.closest('a'),'::before').content),'none','installing player chrome adds no sidebar dots');
    assert.notEqual(await page.locator('.stage [data-kr-unified-row] [data-kr-live]').evaluate(node=>getComputedStyle(node,'::before').content),'none','the player retains its own live dot');

    await page.locator('.stage .z-controls').getByRole('button',{name:'Quality',exact:true}).click();
    await page.locator('#test-native-quality').getByRole('button',{name:'1080p',exact:true}).click();
    await page.evaluate(()=>{const input=document.createElement('input');input.type='range';input.setAttribute('aria-label','Native volume');input.value='100';input.oninput=()=>{const video=document.getElementById('video-player');video.volume=Number(input.value)/100;video.muted=false;};document.querySelector('.stage .z-controls').append(input);});
    await page.locator('.stage [data-kr-unified-row]').getByRole('slider',{name:'Volume',exact:true}).dispatchEvent('pointerdown');await page.locator('.stage [data-kr-unified-row]').getByRole('slider',{name:'Volume',exact:true}).fill('51');
    await page.waitForFunction(()=>document.getElementById('kr-multi-root').shadowRoot.querySelector('input[aria-label="Volume for nightshift"]').value==='51');
    const nativeBarPosition=await page.locator('.stage .z-controls').evaluate(node=>({parent:node.parentElement===window.originalPlayer,position:getComputedStyle(node).position,offset:node.getBoundingClientRect().bottom-node.parentElement.getBoundingClientRect().bottom}));
    assert.equal(nativeBarPosition.parent,true,'native controls stay inside the original player');assert.equal(nativeBarPosition.position,'absolute','controls do not use a detached fixed overlay');assert.ok(Math.abs(nativeBarPosition.offset)<2,'native bar stays at the player bottom');
    const mainOrder=await page.locator('.stage [data-kr-unified-row]').evaluate(row=>[...row.querySelectorAll('button')].map(button=>button.dataset.krAction));
    assert.equal(await page.evaluate(()=>window.nativeQualitySelected),true,'native settings retain their handler');assert.equal(await page.locator('.stage [data-kr-workspace-focus]').count(),1,'workspace focus action shares the native player strip');await page.evaluate(()=>{document.querySelector('.stage .z-controls').remove();delete document.getElementById('kr-multi-root').shadowRoot.querySelector('.multi-tile[data-channel=nightshift]').dataset.nativeChrome;});

    assert.equal(page.frames().some(f=>f.url().startsWith('https://player.kick.com/nightshift')),false);
    await auroraPlayer.evaluate(() => { window.playerSentinel = 71; });
    await auroraPlayer.evaluate(()=>{const bar=document.createElement('div');bar.className='z-controls bottom-0';bar.innerHTML='<button aria-label="Quality" aria-haspopup="menu" aria-controls="test-frame-quality">Quality</button>';bar.querySelector('button').onclick=()=>{const menu=document.createElement('div');menu.setAttribute('data-radix-popper-content-wrapper','');menu.style.cssText='position:fixed;right:30px;top:100px;z-index:2147483647;background:#24242c;padding:12px';menu.innerHTML='<div role="menu" id="test-frame-quality"><button>720p</button></div>';menu.querySelector('button').onclick=()=>{window.frameQualitySelected=true;menu.remove();};document.body.append(menu);};document.body.append(bar);});
    await auroraPlayer.locator('[data-kr-unified-row]').getByRole('button',{name:'Quality',exact:true}).click();
    await auroraPlayer.locator('#test-frame-quality').getByRole('button',{name:'720p',exact:true}).click();
    assert.equal(await auroraPlayer.evaluate(()=>window.frameQualitySelected),true,'embedded player settings stay native too');
    const frameOrder=await auroraPlayer.locator('[data-kr-unified-row]').evaluate(row=>[...row.querySelectorAll('button')].map(button=>button.dataset.krAction));
    assert.deepEqual(frameOrder,mainOrder,'main and secondary streams use exactly the same control order');
    assert.equal(await auroraPlayer.locator('[data-kr-unified-row] button').first().evaluate(node=>getComputedStyle(node).borderRadius),'7px');await auroraPlayer.locator('[data-kr-workspace-focus]').waitFor();await auroraPlayer.evaluate(()=>document.querySelector('.z-controls').remove());await page.evaluate(()=>delete document.getElementById('kr-multi-root').shadowRoot.querySelector('.multi-tile[data-channel=aurora]').dataset.nativeChrome);

    await multi.locator('.multi-tile[data-channel=aurora]').hover();
    await multi.getByRole('button', { name: 'Audio for aurora', exact: true }).click();
    await auroraPlayer.waitForFunction(() => document.querySelector('video').muted === false);
    await multi.getByRole('button', { name: 'Audio for nightshift', exact: true }).click();
    await auroraPlayer.waitForFunction(() => document.querySelector('video').muted === true);
    await page.waitForFunction(() => document.getElementById('video-player').muted === false);
    await multi.getByRole('slider',{name:'Volume for aurora',exact:true}).fill('37');
    await auroraPlayer.waitForFunction(()=>Math.abs(document.querySelector('video').volume-.37)<.01);
    const auroraAudio=multi.getByRole('button',{name:'Audio for aurora',exact:true});
    assert.equal(await auroraAudio.getAttribute('data-audio-state'),'on','speaker icon represents enabled audio');
    assert.equal(await auroraAudio.getAttribute('title'),'Mute aurora','hover describes the action separately');
    await multi.getByRole('slider',{name:'Volume for aurora',exact:true}).fill('0');
    await auroraPlayer.waitForFunction(()=>document.querySelector('video').muted&&document.querySelector('video').volume===0);
    assert.equal(await auroraAudio.getAttribute('data-audio-state'),'off');
    await auroraAudio.click();await auroraPlayer.waitForFunction(()=>!document.querySelector('video').muted&&Math.abs(document.querySelector('video').volume-.37)<.01);
    await multi.getByRole('button',{name:'Pause aurora',exact:true}).click();
    await auroraPlayer.waitForFunction(()=>document.querySelector('video').paused);
    await multi.getByRole('button',{name:'Play aurora',exact:true}).click();
    await auroraPlayer.waitForFunction(()=>!document.querySelector('video').paused);
    assert.equal(await multi.locator('.multi-player iframe').count(),1,'pause/play retains the same player');
    // Delayed SDK media events must not take ownership or generate reply storms.
    await multi.getByRole('button',{name:'Audio for nightshift',exact:true}).click();
    await page.waitForFunction(()=>document.getElementById('video-player').muted===false);
    await auroraPlayer.evaluate(()=>{for(let i=0;i<150;i++)document.querySelector('video').dispatchEvent(new Event('volumechange'));});
    await page.waitForTimeout(180);
    assert.equal(await multi.getByRole('button',{name:'Audio for nightshift',exact:true}).getAttribute('aria-pressed'),'true');
    const quietCount=await auroraPlayer.evaluate(()=>window.controlMessages);
    await page.waitForTimeout(180);
    assert.equal(await auroraPlayer.evaluate(()=>window.controlMessages),quietCount,'passive reports do not cause commands');
    for(let i=0;i<12;i++)await multi.getByRole('button',{name:`Audio for ${i%2?'nightshift':'aurora'}`,exact:true}).click();
    await page.waitForTimeout(180);
    assert.equal(await multi.getByRole('button',{name:'Audio for nightshift',exact:true}).getAttribute('aria-pressed'),'true');
    assert.ok(await auroraPlayer.evaluate(()=>window.controlMessages)<70,'audio switching stays bounded');
    const streamAction=async(slug,action)=>{await multi.getByRole('button',{name:`${action} ${slug}`,exact:true}).click();};
    const focusByTitle=slug=>multi.locator(`.multi-tile[data-channel="${slug}"] .multi-tile-header`).dblclick({position:{x:12,y:12}});
    await multi.getByRole('button',{name:'Mix audio',exact:true}).click();
    await multi.getByRole('button',{name:'Audio for aurora',exact:true}).click();
    await auroraPlayer.waitForFunction(()=>!document.querySelector('video').muted);
    assert.equal(await page.evaluate(()=>document.getElementById('video-player').muted),false,'mixing keeps native audio enabled');
    await auroraAudio.click();await auroraPlayer.waitForFunction(()=>document.querySelector('video').muted);
    await focusByTitle('aurora');
    assert.equal(await page.evaluate(()=>document.getElementById('video-player').muted),false,'focusing preserves other audio when mixing');
    await auroraPlayer.waitForFunction(()=>!document.querySelector('video').muted);
    await focusByTitle('aurora');
    assert.equal(await multi.locator('.multi-tile[data-channel="aurora"] .multi-audible').count(),0,'obsolete speaker indicator is not created');
    await multi.getByRole('button',{name:'Mute all',exact:true}).click();
    await auroraPlayer.waitForFunction(()=>document.querySelector('video').muted);
    await multi.getByRole('button',{name:'Mix audio',exact:true}).click();
    await streamAction('aurora','Focus');
    await auroraPlayer.waitForFunction(()=>!document.querySelector('video').muted);
    assert.equal(await page.evaluate(()=>document.getElementById('video-player').muted),true,'focusing selects only that stream audio when mixing is off');
    assert.equal(await multi.locator('#multi-chat-channel').inputValue(),'aurora','focusing a stream follows its chat');
    assert.equal(await multi.locator('.multi-channel-card').count(),1,'only the focused channel appears beneath the players');
    assert.equal(await multi.locator('.multi-channel-card').getAttribute('data-channel'),'aurora');
    assert.equal(await multi.locator('[data-channel-pool]').count(),0,'Focus keeps its existing channel card');
    assert.equal(await channelPicker.count(),0,'Focus shows the featured channel without a switcher');
    assert.equal(await multi.getByRole('button',{name:/Move (left|right)/}).count(),0,'pane reorder arrows are removed');
    assert.equal(await auroraPlayer.evaluate(() => window.playerSentinel), 71, 'layout and reordering do not reload players');
    const featured=multi.locator('.multi-tile[data-channel="aurora"]');
    const featuredBefore=await featured.evaluate(el=>el.getBoundingClientRect().width);
    const divider=multi.getByRole('separator',{name:'Resize featured stream'});
    const split=await divider.boundingBox();await page.mouse.move(split.x+split.width/2,split.y+40);await page.mouse.down();await page.mouse.move(split.x-95,split.y+40,{steps:8});await page.mouse.up();
    assert.ok(await featured.evaluate(el=>el.getBoundingClientRect().width)<featuredBefore-40,'dragging divider resizes the featured stream');
    await divider.focus();await page.keyboard.press('End');
    assert.equal(await divider.getAttribute('aria-valuenow'),'80','keyboard resize works through the shortcut isolation layer');
    await multi.getByRole('slider',{name:'Featured stream size'}).fill('72');await multi.getByRole('slider',{name:'Featured stream size'}).dispatchEvent('change');
    assert.equal(await divider.getAttribute('aria-valuenow'),'72');
    await focusByTitle('aurora');
    assert.equal(await multi.locator('#multi-grid').getAttribute('data-layout'),'grid');
    await focusByTitle('aurora');
    assert.equal(await multi.locator('#multi-grid').getAttribute('data-layout'),'focus');
    assert.equal(await auroraPlayer.evaluate(()=>document.querySelector('video').muted),false,'returning to grid and refocusing does not toggle audio off');
    await focusByTitle('nightshift');
    await page.waitForFunction(()=>document.getElementById('video-player').muted===false);
    await auroraPlayer.waitForFunction(()=>document.querySelector('video').muted);
    await focusByTitle('aurora');
    await auroraPlayer.waitForFunction(()=>!document.querySelector('video').muted);
    await multi.getByRole('slider',{name:'Volume for aurora',exact:true}).fill('53');
    await focusByTitle('nightshift');
    await page.waitForFunction(()=>!document.getElementById('video-player').muted&&Math.abs(document.getElementById('video-player').volume-.53)<.001);
    await focusByTitle('aurora');
    await auroraPlayer.waitForFunction(()=>!document.querySelector('video').muted&&Math.abs(document.querySelector('video').volume-.53)<.001);
    await page.evaluate(()=>{const video=document.getElementById('video-player');video.muted=false;video.volume=0;});
    await page.waitForFunction(()=>document.getElementById('video-player').muted===true);
    await auroraPlayer.evaluate(()=>{const video=document.querySelector('video');video.muted=true;video.volume=0;});
    await auroraPlayer.waitForFunction(()=>!document.querySelector('video').muted&&Math.abs(document.querySelector('video').volume-.53)<.001);
    assert.equal(await multi.getByRole('slider',{name:'Volume for aurora',exact:true}).inputValue(),'53','SDK mute/volume changes do not overwrite the selected level');
    await multi.getByRole('button',{name:'Mute all',exact:true}).click();
    await auroraPlayer.evaluate(()=>document.querySelector('video').muted=false);
    await auroraPlayer.waitForFunction(()=>document.querySelector('video').muted===true);
    await multi.locator('#multi-layout').selectOption('grid');
    await multi.locator('#multi-layout').selectOption('focus');
    await auroraPlayer.waitForFunction(()=>!document.querySelector('video').muted&&Math.abs(document.querySelector('video').volume-.53)<.001);
    assert.equal(await page.evaluate(()=>document.getElementById('video-player').muted),true,'entering focus through the layout selector enables only the focused stream');
    await multi.getByRole('button',{name:'Audio for nightshift',exact:true}).click();
    await page.waitForFunction(()=>document.getElementById('video-player').muted===false);
    await auroraPlayer.locator('html').dblclick();
    await auroraPlayer.waitForFunction(()=>!document.querySelector('video').muted);
    await page.waitForFunction(()=>document.getElementById('video-player').muted===true);
    await focusByTitle('nightshift');
    await page.waitForFunction(()=>document.getElementById('video-player').muted===false);
    await auroraPlayer.waitForFunction(()=>document.querySelector('video').muted);
    await page.locator('.stage').dblclick({position:{x:20,y:25}});
    assert.equal(await multi.locator('#multi-chat-channel').inputValue(),'nightshift');
    await focusByTitle('aurora');
    await auroraPlayer.waitForFunction(()=>!document.querySelector('video').muted);
    await page.waitForFunction(()=>document.getElementById('video-player').muted===true);
    assert.equal(await multi.locator('#multi-chat-channel').inputValue(),'aurora');
    assert.equal(await multi.locator('.multi-channel-card').count(),1);
    assert.equal(await multi.getByRole('button',{name:'Quiet view',exact:true}).count(),0);
    assert.equal(await multi.getByRole('button',{name:'Manage',exact:true}).locator('.multi-action-label').isVisible(),true,'desktop toolbar labels the management control');
    assert.equal(await multi.getByRole('button',{name:'Mute all',exact:true}).getAttribute('title'),'Mute all');
    const expandedHeaderHeight=await multi.evaluate(el=>el.getBoundingClientRect().height);
    await multi.getByRole('button',{name:'Hide settings bar',exact:true}).click();
    assert.equal(await multi.locator('.multi-header').isVisible(),false);
    assert.equal(await multi.locator('.multi-options').isVisible(),false);
    assert.ok(await multi.evaluate(el=>el.getBoundingClientRect().height)<expandedHeaderHeight-40,'hiding settings saves vertical space');
    assert.equal(await multi.getByRole('button',{name:'Audio for aurora',exact:true}).isVisible(),true);
    await multi.getByRole('button',{name:'Show settings bar',exact:true}).click();
    assert.equal(await multi.locator('.multi-header').isVisible(),true);
    assert.equal(await multi.locator('.multi-options').isVisible(),true,'expanded management controls are restored');
    assert.equal(await multi.locator('.multi-tile-identity span').first().isVisible(),false,'compact player labels show only name and photo');
    assert.equal(await auroraPlayer.evaluate(()=>window.playerSentinel),71,'hiding and showing settings retains the player');
    await page.locator('#kr-multi-chat-picker').getByRole('button',{name:'Chat channel',exact:true}).click();await page.locator('#kr-multi-chat-picker').locator('[role=option][data-channel=aurora]').click();
    assert.match(await page.locator('#kr-multi-chat iframe').getAttribute('src'), /\/popout\/aurora\/chat$/);
    const switchedChat=page.frameLocator('#kr-multi-chat iframe');
    if(engine==='firefox'){
      const frame=page.frames().find(frame=>frame.url().startsWith('https://kick.com/popout/aurora/chat'));
      for(const file of ['theme.css','polish.css'])await frame.addStyleTag({path:path.join(root,'extension',file)});
      for (const file of kickIdleScripts(JSON.parse(await readFile(path.join(root,'dist/firefox/manifest.json'),'utf8')),'chat-frame.js'))await frame.addScriptTag({path:path.join(root,'extension',file)});
    }
    assert.equal(await page.locator('#channel-chatroom > header > button[aria-label="Show active chatters"]').isVisible(),false,'main-stream controls are hidden behind secondary chat');
    await switchedChat.getByRole('button',{name:'Show active chatters',exact:true}).click();await switchedChat.locator('#active-chatters').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>window.mainChatterOpens||0),0,'secondary controls do not open main chat state');await page.locator('#kr-multi-chat-picker').waitFor({state:'hidden'});assert.equal(await switchedChat.getByText('(123)',{exact:true}).isVisible(),true,'the parent picker cannot cover the secondary active-chatter count');await switchedChat.getByRole('button',{name:'Close chatters',exact:true}).click();await switchedChat.locator('#active-chatters').waitFor({state:'hidden'});await page.locator('#kr-multi-chat-picker').waitFor({state:'visible'});
    await switchedChat.getByRole('button',{name:'fixture-user',exact:true}).click();
    await switchedChat.locator('#user-identity').waitFor({state:'visible'});
    for(const width of [400,340,280]){
      await page.locator('#kr-multi-chat iframe').evaluate((el,width)=>el.style.width=`${width}px`,width);
      const cardBounds=await switchedChat.locator('#user-identity').evaluate(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:innerWidth};});
      assert.ok(cardBounds.left>=0&&cardBounds.right<=cardBounds.width,`native profile fits inside ${width}px embedded chat`);
    }
    await page.locator('#kr-multi-chat iframe').evaluate(el=>el.style.width='100%');
    await switchedChat.locator('#user-identity').screenshot({path:path.join(root,'artifacts',`${engine}-embedded-user-profile.png`)});
    await switchedChat.getByRole('button',{name:'Reply',exact:true}).click();
    assert.equal(await switchedChat.locator('body').evaluate(()=>window.frameReplies),1,'username cards remain interactive in switched chat');
    await switchedChat.getByRole('button',{name:'Close user card',exact:true}).click();
    await page.locator('#kr-multi-chat-picker').getByRole('button',{name:'Chat channel',exact:true}).click();await page.locator('#kr-multi-chat-picker').locator('[role=option][data-channel=nightshift]').click();
    assert.equal(await page.locator('#kr-multi-chat iframe').count(),0);
    await page.locator('#channel-chatroom > header > button[aria-label="Show active chatters"]').click();assert.equal(await page.evaluate(()=>window.mainChatterOpens),1,'main controls are restored after switching back');
    assert.equal(await page.evaluate(()=>document.getElementById('channel-chatroom')===window.originalChat),true,'switching back preserves the native chat connection');
    await multi.getByRole('combobox',{name:'Multiview layout'}).selectOption('grid');
    const edge=multi.getByRole('separator',{name:'Resize aurora',exact:true}),edgeRect=await edge.boundingBox();
    await page.mouse.move(edgeRect.x+6,edgeRect.y+6);await page.mouse.down();await page.mouse.move(edgeRect.x+150,edgeRect.y+6,{steps:8});await page.mouse.up();
    assert.ok(Number(await featured.getAttribute('data-span'))>3,'dragging a tile edge changes its snapped grid width');
    assert.equal(await auroraPlayer.evaluate(()=>window.playerSentinel),71,'resizing keeps the same player');
    await multi.getByRole('combobox',{name:'Multiview layout'}).selectOption('focus');
    await multi.getByRole('textbox', { name: 'Layout name', exact: true }).fill('Evening duo');
    await multi.getByRole('button', { name: 'Save', exact: true }).click();
    await multi.locator('#multi-notice').filter({hasText:'Saved “Evening duo”'}).waitFor();
    await addStream('pixelgarden');
    await page.waitForFunction(()=>document.title.includes('pixelgarden'));
    const geometry=await featured.evaluate(card=>{
      const header=card.querySelector('.multi-tile-header').getBoundingClientRect(),player=card.querySelector('.multi-player').getBoundingClientRect(),controls=card.querySelector('.multi-tile-controls').getBoundingClientRect();
      return {excess:card.getBoundingClientRect().height-header.height-player.height-controls.height,ratio:player.width/player.height};
    });
    assert.ok(geometry.excess<5,'a featured tile never stretches to the combined height of its neighbours');
    assert.ok(Math.abs(geometry.ratio-16/9)<.03,'video keeps its natural aspect ratio');
    // A short viewport exercises real wheel routing over both cross-origin and native players.
    await page.setViewportSize({width:1600,height:700});
    await page.locator('main').evaluate(el=>el.scrollTop=0);await page.waitForTimeout(220);
    const chatScroll=await page.locator('#chatroom-messages').evaluate(el=>el.scrollTop);
    const playerArea=await featured.locator('.multi-player').boundingBox();
    await page.mouse.move(playerArea.x+playerArea.width/2,Math.min(650,playerArea.y+50));
    await page.mouse.wheel(0,180);
    await page.waitForFunction(()=>document.querySelector('main').scrollTop>40);
    assert.equal(await multi.locator('#multi-grid').evaluate(el=>el.scrollTop),0,'grid does not trap vertical scrolling');
    assert.equal(await page.locator('#chatroom-messages').evaluate(el=>el.scrollTop),chatScroll,'workspace wheel does not move chat');
    const mainScroll=await page.locator('main').evaluate(el=>el.scrollTop);
    const nativeArea=await page.locator('.stage').boundingBox();
    await page.mouse.move(nativeArea.x+nativeArea.width/2,Math.max(80,Math.min(650,nativeArea.y+30)));
    await page.mouse.wheel(0,-100);
    await page.waitForFunction(before=>document.querySelector('main').scrollTop<before-30,mainScroll);
    await page.waitForFunction(()=>{
      const root=document.getElementById('kr-multi-root'),slot=root.shadowRoot.querySelector('[data-native="true"]').getBoundingClientRect(),player=window.originalPlayer.getBoundingClientRect();
      return Math.abs(slot.top-player.top)<2&&Math.abs(slot.left-player.left)<2;
    });
    const tileReads=await page.evaluate(async()=>{
      const original=Element.prototype.getBoundingClientRect;let reads=0;
      Element.prototype.getBoundingClientRect=function(...args){if(this.classList.contains('multi-tile'))reads++;return Reflect.apply(original,this,args);};
      const probe=document.createElement('span');probe.style.cssText='position:absolute;width:0;height:0;overflow:hidden';window.originalPlayer.append(probe);
      try{for(let i=0;i<10;i++){probe.textContent=String(i);await new Promise(resolve=>setTimeout(resolve,35));}await new Promise(resolve=>setTimeout(resolve,260));return reads;}
      finally{probe.remove();Element.prototype.getBoundingClientRect=original;}
    });
    assert.ok(tileReads<3,`unrelated player updates should not remeasure all tiles (${tileReads} reads)`);
    await page.setViewportSize({width:1600,height:1000});await page.locator('main').evaluate(el=>el.scrollTop=0);
    await page.screenshot({path:path.join(root,`artifacts/${engine}-focus-three-v10.png`)});
    await streamAction('nightshift','Focus');
    assert.equal(await multi.locator('.multi-tile[data-channel="nightshift"]').getAttribute('data-featured'),'true','native-player options can actually receive clicks');
    await streamAction('aurora','Focus');
    for(const width of [1280,1024,820]){
      await page.setViewportSize({width,height:900});
      const overflow=await multi.locator('.multi-tile-controls').evaluateAll(bars=>bars.some(bar=>[...bar.children].some(child=>child.getBoundingClientRect().right>bar.getBoundingClientRect().right+1)));
      assert.equal(overflow,false,`three-stream player controls fit at ${width}px`);
    }
    await page.setViewportSize({width:1600,height:1000});
    for (const slug of ['third','fourth','fifth']) await addStream(slug);
    await addStream('seventh');
    assert.equal(await multi.locator('.multi-tile').count(), 6);
    assert.equal(await multi.locator('.multi-channel-card').count(),1,'six streams still share one details bar');
    assert.equal(await multi.locator('.multi-player iframe').count(), 5);
    assert.match(await multi.locator('#multi-notice').textContent(), /Six tiles/);
    await multi.getByRole('combobox',{name:'Multiview layout'}).selectOption('columns');
    assert.equal(await channelPicker.getByRole('button').count(),6);
    await multi.locator('#multi-grid').evaluate(grid=>{
      const slot=grid.querySelector('[data-native="true"]').getBoundingClientRect(),bounds=grid.getBoundingClientRect();grid.scrollLeft+=slot.left-bounds.left+80;
    });
    await page.waitForFunction(()=>{
      const grid=document.getElementById('kr-multi-root').shadowRoot.querySelector('#multi-grid'),slot=grid.querySelector('[data-native="true"]').getBoundingClientRect(),player=window.originalPlayer.getBoundingClientRect();
      return grid.scrollLeft>50&&Math.abs(slot.left-player.left)<2&&getComputedStyle(window.originalPlayer).clipPath!=='none';
    });
    assert.equal(await auroraPlayer.evaluate(()=>window.playerSentinel),71,'horizontal scroll keeps the same players');
    await multi.getByRole('combobox', { name: 'Saved multiview sessions' }).selectOption({label:'Evening duo'});
    await page.waitForFunction(()=>document.title.startsWith('Multistream:')&&!document.title.includes('pixelgarden'));
    assert.equal(await multi.locator('.multi-player iframe').count(), 1);
    assert.equal(await divider.getAttribute('aria-valuenow'),'72','session retains the custom split');
    for(const width of [1280,1024,820,390]) {
      await page.setViewportSize({width,height:900});
      await page.waitForFunction(()=>{
        const root=document.getElementById('kr-multi-root'),target=root.shadowRoot.querySelector('[data-native="true"]').getBoundingClientRect(),actual=window.originalPlayer.getBoundingClientRect();
        return Math.abs(target.width-actual.width)<2&&Math.abs(target.left-actual.left)<2&&Math.abs(target.top-actual.top)<2;
      });
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`inline overflow at ${width}`);
    }
    await page.setViewportSize({width:1600,height:1000});
    await multi.getByRole('button',{name:'Manage',exact:true}).click();
    await page.screenshot({ path: path.join(root, `artifacts/${engine}-immersion-multiview-v10.png`) });
    await multi.getByRole('button', { name: 'Close multiview', exact: true }).click();
    await page.waitForFunction(() => !document.getElementById('kr-multi-root'));
    assert.equal(await page.title(),originalTabTitle,'the original tab title returns after closing multistream');
    assert.equal(await page.evaluate(()=>document.getElementById('video-player')===window.originalVideo && getComputedStyle(window.originalPlayer).position==='relative'),true);
    assert.equal(await page.locator('#kr-channel-root').isVisible(),true,'the matching single-channel panel returns on exit');
    assert.equal(await page.locator('main .below').isVisible(),true);
    // Recommendations use the same drag behavior, and removing the last added
    // stream returns directly to the original single-stream page.
    await button.click(); await settings.locator('#hideRecommended').uncheck();
    await settings.getByRole('button',{name:'Close settings'}).click();
    await page.locator('[data-testid="sidebar-recommended-channel-1"]').dragTo(page.locator('main'),{targetPosition:{x:160,y:100}});
    await multi.waitFor({state:'visible'});
    assert.equal(await multi.locator('.multi-tile').count(),2);
    await streamAction('pixelgarden','Remove');
    await page.waitForFunction(()=>!document.getElementById('kr-multi-root'));

    const chat = page.locator('[data-testid="chat-input"]');
    await chat.click();
    await page.keyboard.press('Control+k');
    assert.equal(await palette.isVisible(), false, 'does not hijack Ctrl+K while composing chat');
    await page.keyboard.press('Alt+k');
    await palette.waitFor({ state: 'visible' });
    await palette.getByRole('combobox',{name:'Search Kick',exact:true}).press('Escape');
    // Burst of messages must not create an extension-owned duplicate message list.
    await page.evaluate(() => {
      const list = document.getElementById('chatroom-messages');
      for (let i = 80; i < 500; i++) { const row = document.createElement('div'); row.dataset.index = i; row.textContent = 'fixture burst message'; list.append(row); }
    });
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#chatroom-messages [data-index]').count(), 500);
    assert.equal(await page.locator('#kr-root').count(), 1);
    // Recover when a late document hydration removes an extension attribute/control.
    await page.evaluate(() => {
      document.documentElement.removeAttribute('data-kr-enabled');
      document.getElementById('kr-root').remove();
    });
    await page.waitForFunction(() => document.documentElement.dataset.krEnabled === 'true' && document.getElementById('kr-root'));
    await button.click();
    await settings.locator('#enabled').uncheck();
    await page.waitForFunction(() => document.documentElement.dataset.krEnabled === 'false');
    assert.equal(await liveNotice.locator(':scope > div > a > span').textContent(),'Watch now','disabling restores the native notification label');
    assert.equal(await page.locator('#kr-sidebar-filter').count(),0);
    // Disable is reversible with no reload and does not remove native nodes.
    assert.equal(await page.locator('#chatroom-messages [data-index]').count(), 500);
    await settings.getByRole('button', { name: 'Reset', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.dataset.krEnabled === 'true' && document.documentElement.dataset.krAccent === 'mint');
    assert.equal(await settings.locator('#performance').isChecked(), false);
    await settings.getByRole('button', { name: 'Close settings' }).click();

    if (engine === 'chromium') {
      // A real extension storage round trip across page reload, then popup -> tab propagation.
      await button.click(); await settings.locator('#compact').check();
      await page.waitForTimeout(250); await page.reload(); await page.locator('#kr-root').waitFor();
      await page.waitForFunction(() => document.documentElement.dataset.krCompact === 'true');
      const extensionURL = await page.locator('#kr-root').evaluate(el => el.shadowRoot.querySelector('link').href.replace('ui.css', 'popup.html'));
      const popup = await context.newPage(); await popup.goto(extensionURL);
      await popup.getByRole('radio',{name:'Ice blue'}).check();
      await page.waitForFunction(() => document.documentElement.dataset.krAccent === 'blue');
      await popup.screenshot({ path: path.join(root, 'artifacts/popup.png') });
      await popup.getByRole('button', { name: 'Reset', exact: true }).click();
      await page.waitForFunction(() => document.documentElement.dataset.krAccent === 'mint');
      await popup.close();
    }
    // Restore a short transcript for screenshots.
    await page.evaluate(() => { const list = document.getElementById('chatroom-messages'); [...list.children].slice(80).forEach(n => n.remove()); list.scrollTop = list.scrollHeight; });
    await page.screenshot({ path: path.join(root, `artifacts/${engine}-workspace.png`) });
    for (const width of [1280, 1024, 820, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(220);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, `${engine} horizontal overflow at ${width}`);
      await profile.click();
      await page.getByRole('menuitem', { name: 'Profile settings' }).waitFor({ state: 'visible' });
      await profile.click();
      await page.keyboard.press('Alt+k');
      await palette.waitFor({ state: 'visible' });
      assert.equal(await palette.evaluate(el => el.getBoundingClientRect().right <= innerWidth), true);
      if (width === 390) await page.screenshot({ path: path.join(root, `artifacts/${engine}-mobile.png`) });
      await palette.getByRole('combobox',{name:'Search Kick',exact:true}).press('Escape');
    }
    assert.deepEqual(errors, []);
    report.push({ engine, passed: true, version, mode: engine === 'chromium' ? 'installed unpacked extension' : 'Firefox engine with extension API shim', checks:['sidebar drag/drop','minimal drop cue without media loads','custom drag chip and cancellation cleanup','native player/chat preservation','responsive layout','reply contrast and keyboard isolation','audio feedback regressions','playback and volume controls','pointer and keyboard resizing','double-click focus','collapsible settings bar','native chat header dropdown','saved custom split','natural video height with three streams','direct close/fullscreen actions','multiple audio sources','click-expanded formatted profiles and safe image panels','focus follows chat','focused-only channel summary','tile edge resizing','tab title restoration','no redundant multistream banner'] });
    console.log(`PASS ${engine}: settings, switcher photos/status, focus geometry, sidebar, native actions, multiview audio/layout/session/limit/cleanup, responsive`);
  } catch(error){for(const page of context.pages())if(page.url().startsWith('https://kick.com/'))await page.screenshot({path:path.join(root,`artifacts/${engine}-workspace-failure.png`)}).catch(()=>{});throw error;} finally { await context.close(); if (browser) await browser.close(); }
}
await writeFile(path.join(root, `artifacts/${process.env.KR_ENGINE}-results.json`), `${JSON.stringify(report, null, 2)}\n`);
