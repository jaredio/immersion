/* Current public Kick banner/category markup, local routes, no account or network. */
import playwright from 'playwright';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';

const engine=process.env.KR_ENGINE||'chromium',browser=await playwright[engine].launch({headless:true,executablePath:engine==='chromium'?process.env.KR_CHROMIUM:undefined});
const category=await readFile('tests/offline-category.html','utf8');
const [themeStart,theme,polish]=await Promise.all(['theme-start.js','theme.css','polish.css'].map(file=>readFile(`extension/${file}`,'utf8')));
const categories=Array.from({length:6},(_,i)=>category.replaceAll('/category/irl',`/category/category${i}`).replaceAll('>IRL<',`>Category ${i+1}<`)).join('');
const channelArt='https://files.kick.com/images/channel/42/banner_image/conversion/channel-fullsize.jpg';
const offlineArt='https://files.kick.com/images/channel/42/offline_banner/conversion/offline-fullsize.jpg';
const bannerImage='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 260"><rect width="1280" height="260" fill="#416e63"/><path d="M430 300 780 0H980L630 300ZM790 300 1140 0H1340L990 300Z" fill="#96c78a"/><path d="M720 260 990 0H1025L755 260ZM1000 260 1270 0H1280V24L1035 260Z" fill="#b0ff8c"/></svg>';
const video=`<article data-testid="vods-card"><a data-testid="media-card-thumbnail" href="/dormant/videos/00000000-0000-0000-0000-000000000001"><img data-thumbnail src="https://files.kick.com/recording.svg" alt=""><span title="367">367</span><span>01:32</span></a><h3>Late nights and good company</h3><p>2 hours ago</p></article>`;
const clips=['The late set','After hours','One more song'].map((title,i)=>`<article data-testid="clips-card"><a data-testid="media-card-thumbnail" href="/dormant/clips/clip_0000000000000000000000000${i}"><img data-thumbnail src="https://files.kick.com/clip${i}.svg" alt=""><span>00:30</span></a><h3>${title}</h3></article>`).join('');
const fixture=`<!doctype html><html data-kr-enabled="true"><head><meta charset="utf-8"><style>
*{box-sizing:border-box}body{margin:0;background:#09090b;color:#eee;font:14px system-ui}main{max-width:1260px;margin:0 auto}a{color:inherit;text-decoration:none}button{font:inherit;color:inherit;background:#202027;border:0;padding:10px;border-radius:6px;cursor:pointer}#channel-content{padding:24px 28px}.native-header{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:20px;background:#18181e}.native-identity{display:flex;align-items:center;gap:16px}.native-avatar img{width:80px;height:80px}.native-header h1,.native-header h2{margin:4px 0}.native-actions{display:flex;gap:8px}#native-banner{position:relative;height:134px;background:#53fc18;overflow:hidden}#native-art{position:absolute;inset:0}#native-art img{width:100%;height:100%;object-fit:cover}#native-copy{position:absolute;top:28px;left:28px;display:flex;align-items:center;gap:16px;background:#111;padding:20px}#native-copy p{margin:0;font-size:24px;font-weight:700}.native-status{background:white;color:black;padding:4px;text-transform:uppercase}.native-tabs{display:flex;gap:20px;margin-top:20px}#native-categories{margin:32px 28px}.native-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}[data-testid="category-card-root"]{display:flex;flex-direction:column;position:relative;min-width:0;padding-top:12px}[data-testid="category-card-root"]>a{position:relative;width:100%;aspect-ratio:3/4}[data-testid="category-card-root"]>a>div{height:100%;position:relative}[data-testid="category-card-root"]>a>[aria-hidden]{position:absolute;inset:0}[data-testid="category-card-root"]>a>[aria-hidden]>span{position:absolute;inset:0;border-radius:8px;background:#555;transform:translateY(-5px)}[data-testid="category-card-root"] img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}[data-testid="category-card-root"] h3{font-size:17px}[data-nosnippet]{position:absolute;top:6px;left:6px;display:flex;align-items:center;gap:4px;background:#070707;padding:3px 6px}[data-testid="live-status-dot"]{width:8px;height:8px;border-radius:50%;background:#53fc18}[class*="group/tag"]{display:inline-flex;border-radius:99px;padding:2px 8px;background:#222}#native-categories h2{font-size:28px}[hidden]{display:none!important}
.invisible{visibility:hidden}
</style></head><body><main>
<div id="native-banner" class="group/frame relative" style="height:134px"><div id="native-art"><img src="${channelArt}" alt="dormant"><div hidden><img src="${offlineArt}" alt="dormant"></div></div><div id="native-copy"><div class="native-status">Offline</div><p>dormant is offline</p></div><div hidden id="native-ad"><video></video></div></div>
<div id="channel-content"><header class="native-header"><div class="native-identity"><button class="native-avatar"><img data-testid="channel-avatar" src="https://files.kick.com/avatar.svg" alt="dormant"></button><div><button><h1 data-testid="channel-username">dormant</h1></button><h2 data-testid="livestream-title">Offline</h2><a href="/category/just-chatting">Just Chatting</a></div></div><div class="native-actions"><button data-testid="follow-button" aria-label="Follow">Follow</button><button aria-label="Gift Subs">Gift Subs</button><button data-testid="sub-button" aria-label="Subscribe">Subscribe</button><button aria-label="Notifications">Notifications</button></div></header>
<nav class="native-tabs"><a href="/dormant" aria-current="page">Home</a><a href="/dormant/about" data-testid="channel-about-tab">About</a><a href="/dormant/videos" data-testid="channel-videos-tab">Videos</a><a href="/dormant/clips">Clips</a><a href="/dormant/schedule">Schedule</a></nav><section id="native-about"><h2>About dormant</h2><p>20.5K Followers</p><p>Native channel bio.</p></section><section><h2>Stream Videos</h2><div>${video}</div></section><section><h2>Popular Clips</h2><div>${clips}</div></section></div>
<section id="native-categories"><div><h2>Recently Streamed Categories</h2></div><div class="native-grid">${categories}</div></section>
<aside id="channel-chatroom"><p>Chat message</p></aside></main></body></html>`;
try{
  const page=await browser.newPage({viewport:{width:1360,height:1100}}),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript({content:`window.chrome={runtime:{getURL:file=>'https://kick.com/'+file},storage:{local:{get:async()=>({})}}};\n${themeStart}`});
  let releaseStyles;const stylesReady=new Promise(resolve=>releaseStyles=resolve);
  await page.route('https://kick.com/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/ui.css'){await stylesReady;return route.fulfill({path:'extension/ui.css'});}
    if(path.startsWith('/img/default-channel-banners/'))return route.fulfill({contentType:'image/svg+xml',body:bannerImage});
    return route.fulfill({contentType:'text/html',body:fixture.replace('</head>',`<style>${theme}\n${polish}</style></head>`)});
  });
  await page.route('https://files.kick.com/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="240" height="320"><defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="#596851"/><stop offset="1" stop-color="#202432"/></linearGradient></defs><rect width="240" height="320" fill="url(#a)"/><circle cx="180" cy="70" r="70" fill="#829469" opacity=".3"/><path d="M0 320 240 150v170" fill="#252535"/><text x="22" y="274" fill="#eee" font-family="sans-serif" font-size="28">IRL</text></svg>'}));
  await page.route('https://files.kick.com/**/banner_image/**',route=>route.fulfill({contentType:'image/svg+xml',body:bannerImage}));
  await page.goto('https://kick.com/dormant');
  const paint=()=>page.locator('main').evaluate(node=>getComputedStyle(node).opacity);
  assert.equal(await paint(),'0','the native channel is masked before enhancement scripts run');
  await page.addStyleTag({path:'extension/discovery.css'});
  for(const file of ['shared.js','dom.js','page-ready.js','profile.js','channel-library.js','channel-page.js','channel-offline.js','channel-panel.js'])await page.addScriptTag({path:`extension/${file}`});
  await page.evaluate(()=>{
    window.__next_f=[];for(const node of document.querySelectorAll('body *:not(.native-tabs)'))node.__reactFiber$fixture={};
    const username=document.querySelector('[data-testid="channel-username"]');
    username.textContent='DormantAfterHours';
    username.insertAdjacentHTML('afterend','<svg data-ds-icon="VerifiedBadge" viewBox="0 0 20 20"><path d="M2 11l5 5L18 5" fill="none" stroke="currentColor" stroke-width="3"/></svg>');
    document.querySelector('#native-about h2').textContent=`About ${username.textContent}`;
    document.querySelector('[data-testid="follow-button"]').setAttribute('aria-pressed','true');
    window.calls=[];window.links=[];window.metadataReady=false;window.resolveMetadata=null;
    document.querySelector('.native-tabs [aria-current]').removeAttribute('aria-current');
    document.querySelector('.native-tabs a[href$="/videos"]').setAttribute('aria-current','page');
    window.nativeCategory=document.querySelector('[data-testid="category-card-root"]');window.nativeVideo=document.querySelector('#native-ad video');
    window.nativeCount=nativeCategory.querySelector('span[title]').getAttribute('title');
    for(const button of document.querySelectorAll('.native-header button'))button.addEventListener('click',()=>calls.push(button.getAttribute('aria-label')));
    for(const link of document.querySelectorAll('[data-testid="category-card-root"] a'))link.addEventListener('click',event=>{event.preventDefault();links.push(link.getAttribute('href'));});
    const metadata=window.channelMetadata={title:'dormant',live:'offline',followers:'20.5K',bio:'Independent creator.\n\nMusic, late nights, and good company.',socials:[{label:'Instagram',href:'https://www.instagram.com/example'}]};
    const pending=new Promise(resolve=>resolveMetadata=()=>{metadataReady=true;resolve(metadata);});
    const support={channel:()=>pending,panels:async()=>[{title:'About the channel',description:'New sessions every week. Make yourself at home.'}],makeButton:()=>Object.assign(document.createElement('button'),{className:'kr-support-button',textContent:'Donate'})};
    let scheduled=false;const schedule=()=>{if(!scheduled){scheduled=true;queueMicrotask(()=>{scheduled=false;refreshPage();});}};
    window.channelPage=KickRefinedChannelPage.create({onChange:schedule,getProfileMount:tab=>panel.getProfileMount(tab)});
    window.panel=KickRefinedChannelPanel.create({support,integratedProfile:true,onChange:schedule});
    window.refreshPage=()=>{panel.refresh();channelPage.refresh();};refreshPage();
  });
  const header=page.locator('#kr-channel-root'),toggle=()=>header.getByRole('button',{name:'Channel details for dormant',exact:true});
  assert.equal(await paint(),'0','the channel stays masked while the Immersion stylesheet loads');
  releaseStyles();await page.locator('#kr-channel-root[data-styles-ready]').waitFor({state:'attached'});
  assert.equal(await paint(),'0','the native tabs remain masked until hydration');
  await page.evaluate(()=>{document.querySelector('.native-tabs').__reactFiber$fixture={};refreshPage();});
  await header.locator('.channel-profile-region').waitFor();
  assert.equal(await paint(),'1','the styled profile and tabs are the first rendered channel layout');
  await page.evaluate(()=>{delete document.documentElement.dataset.krChannelPending;delete window.__next_f;});
  assert.equal(await toggle().getAttribute('aria-expanded'),'true','the native offline banner opens About before metadata arrives');
  assert.equal(await page.locator('#native-banner[data-kr-offline-banner]').count(),1);
  assert.equal(await page.locator('#native-banner').isVisible(),false);
  assert.equal(await page.locator('#channel-chatroom').isVisible(),true);
  assert.equal(await header.locator('.channel-offline-state').textContent(),'Offline');
  assert.equal(await header.locator('.channel-profile-followers').textContent(),'20.5K followers');
  const cover=header.locator('.channel-cover img');
  await page.waitForFunction(()=>document.getElementById('kr-channel-root').shadowRoot.querySelector('.channel-cover img')?.naturalWidth>0);
  assert.equal(await cover.getAttribute('src'),channelArt,'the visible channel banner is used behind the header instead of the offline player art');
  const coverBounds=await cover.boundingBox();
  const identityBounds=await header.locator('.channel-identity').boundingBox();
  const actionsBounds=await header.locator('.channel-actions').boundingBox();
  for(const bounds of [identityBounds,actionsBounds]){
    assert.ok(bounds.y>=coverBounds.y&&bounds.y+bounds.height<=coverBounds.y+coverBounds.height,'identity and controls sit inside the banner');
  }
  assert.equal(await header.locator('.channel-title').isVisible(),false,'the Offline title is omitted');
  assert.equal(await header.locator('#kr-channel-library a[data-tab="about"]').getAttribute('aria-current'),'page','the initial offline profile selects About');
  await toggle().click();assert.equal(await toggle().getAttribute('aria-expanded'),'false');
  await page.evaluate(()=>{resolveMetadata();for(let i=0;i<10;i++)refreshPage();});
  await page.waitForTimeout(60);assert.equal(await toggle().getAttribute('aria-expanded'),'false','metadata and repeated refreshes preserve a manual collapse');
  await toggle().click();await header.getByText('Independent creator.',{exact:false}).waitFor();
  await page.evaluate(()=>{history.pushState({},'','/dormant/videos');refreshPage();});
  assert.equal(await header.locator('#kr-channel-library a[data-tab="videos"]').getAttribute('aria-current'),'page','explicit Videos links still open Videos');
  await page.evaluate(()=>{history.pushState({},'','/dormant');refreshPage();});
  assert.equal(await header.locator('#kr-channel-library a[data-tab="about"]').getAttribute('aria-current'),'page','the channel route defaults to About even with a stale native tab');
  await header.getByRole('link',{name:'Overview',exact:true}).click();
  await page.evaluate(()=>refreshPage());
  assert.equal(await header.locator('#kr-channel-library a[data-tab="home"]').getAttribute('aria-current'),'page','an explicit tab selection persists through refresh');
  await header.getByRole('heading',{name:'Stream recording'}).waitFor();
  assert.equal(await header.locator('.rail .card').count(),3);
  await header.getByRole('link',{name:'About',exact:true}).click();
  assert.equal(await header.locator('.profile-panel h4').textContent(),'About the channel');
  await header.getByRole('button',{name:'Follow',exact:true}).click();assert.ok((await page.evaluate(()=>calls)).includes('Follow'),'Follow still invokes Kick');
  assert.equal(await page.evaluate(()=>nativeCategory===document.querySelector('[data-testid="category-card-root"]')&&nativeVideo===document.querySelector('#native-ad video')),true,'native category cards and player nodes are retained');
  assert.equal(await page.locator('[data-kr-offline-viewers]').count(),6);assert.equal(await page.locator('[data-kr-offline-viewers] span[title]').first().getAttribute('title'),await page.evaluate(()=>nativeCount));
  await page.locator('[data-kr-discovery-category] h3').first().click();assert.deepEqual(await page.evaluate(()=>links),['/category/category0']);
  await header.getByRole('link',{name:'Overview',exact:true}).click();
  await page.evaluate(()=>{for(const card of [...document.querySelectorAll('[data-testid="category-card-root"]')].slice(2))card.remove();refreshPage();});
  for(const width of [1360,760,390,320]){
    await page.setViewportSize({width,height:1100});await page.evaluate(()=>refreshPage());
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`no page overflow at ${width}px`);
    assert.equal(await header.locator('.channel-panel').evaluate(node=>node.scrollWidth<=node.clientWidth+1),true,'the profile fits the available width');
    const title=await header.locator('.channel-profile-name').evaluate(node=>{
      const name=node.querySelector('.channel-name'),badge=node.querySelector('svg');
      const text=name.getBoundingClientRect(),icon=badge.getBoundingClientRect();
      return {size:parseFloat(getComputedStyle(name).fontSize),badgeSize:icon.height,centerDifference:Math.abs((text.top+text.bottom-icon.top-icon.bottom)/2),fits:name.scrollWidth<=name.clientWidth};
    });
    assert.ok(title.size>=20&&title.size<=30&&Math.abs(title.badgeSize/title.size-.85)<.01&&title.centerDifference<1,'the name and verification badge keep their proportions and alignment');
    if(width>=390)assert.ok(title.fits,`the complete username fits at ${width}px`);
    assert.equal(await header.locator('.channel-action,.kr-support-button,.channel-expand').evaluateAll(buttons=>{
      const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
      const context=canvas.getContext('2d');
      return buttons.every(button=>{
        context.clearRect(0,0,1,1);
        const style=getComputedStyle(button);
        context.fillStyle=style.backgroundColor;
        context.fillRect(0,0,1,1);
        const alpha=context.getImageData(0,0,1,1).data[3];
        return button.dataset.kind==='subscribe'?alpha===255:alpha>=175&&alpha<=225&&style.backdropFilter.includes('blur');
      });
    }),true,'secondary banner buttons use tinted glass and Subscribe remains solid');
    assert.equal(await header.locator('.nav a[aria-current=page]').evaluate(node=>getComputedStyle(node).borderBottomWidth),'2px','the active profile tab uses an underline');
    const card=page.locator('[data-kr-discovery-category]').first();
    assert.equal(await card.locator(':scope>a>[aria-hidden="true"]').isVisible(),false,'stacked cover layers are hidden');
    const coverSize=await card.locator(':scope>a').boundingBox();
    assert.ok(coverSize.width<=112&&coverSize.height<=112,`two category covers stay compact at ${width}px`);
    const layout=header.locator('.overview');
    assert.equal(await layout.evaluate(node=>getComputedStyle(node).gridTemplateColumns.split(' ').length),(await layout.boundingBox()).width>620?2:1,'overview columns adapt to the profile width');
    assert.ok(await page.locator('[data-kr-offline-section-title]').evaluate(node=>parseFloat(getComputedStyle(node).fontSize))<=18);
    await mkdir('artifacts',{recursive:true});await page.screenshot({path:`artifacts/${engine}-offline-${width}.png`,fullPage:true});
  }
  await page.evaluate(()=>{document.querySelector('[data-testid="category-card-root"]:nth-child(2)').remove();refreshPage();});
  assert.ok((await page.locator('[data-kr-offline-grid] [data-testid="category-card-root"] > a').boundingBox()).width<=112,'one category cover stays compact');
  await page.evaluate(({channelArt,offlineArt})=>{
    window.retiredBanner=document.getElementById('native-banner');
    const mobile=document.createElement('div');mobile.id='native-banner';mobile.className='relative';mobile.style.height='44px';
    mobile.innerHTML=`<div id="native-art"><img src="${channelArt}" alt="dormant"><div hidden><img src="${offlineArt}" alt="dormant"></div></div><div hidden><video></video></div>`;
    retiredBanner.after(mobile);mobile.id='mobile-banner';refreshPage();
  },{channelArt,offlineArt});
  assert.equal(await page.locator('#mobile-banner[data-kr-offline-banner]').count(),1,'both responsive banners are handled when they coexist');
  assert.equal(await page.locator('#mobile-banner').isVisible(),false);
  await page.evaluate(()=>{retiredBanner.remove();document.getElementById('mobile-banner').id='native-banner';refreshPage();});
  assert.equal(await page.locator('#native-banner[data-kr-offline-banner]').count(),1);
  assert.equal(await page.locator('#native-banner').isVisible(),false,'the text-free mobile banner is hidden too');
  assert.equal(await cover.getAttribute('src'),channelArt,'the mobile banner keeps the custom artwork');
  await page.evaluate(()=>{
    const image=document.querySelector('#native-banner #native-art img');
    image.src='/img/default-channel-banners/new-default-banner-3.webp';
    refreshPage();
  });
  await cover.and(page.locator('img[src*="/default-channel-banners/"]')).waitFor();
  assert.equal(await page.evaluate(()=>retiredBanner.hasAttribute('data-kr-offline-banner')),false,'React banner replacements release old markers');
  await page.evaluate(()=>{document.querySelector('.native-tabs').remove();panel.setEnabled(false);panel.setEnabled(true);refreshPage();});
  await header.locator('.channel-profile-region .profile-bio').waitFor();
  assert.equal(await toggle().getAttribute('aria-expanded'),'true','About still opens on native offline pages without tab navigation');
  await page.evaluate(()=>{
    document.getElementById('native-banner').remove();
    Object.assign(channelMetadata,{live:'live',viewers:'519'});
    const live=document.createElement('span');live.textContent='LIVE';document.querySelector('.native-avatar').append(live);
    panel.setEnabled(false);panel.setEnabled(true);refreshPage();
  });
  assert.equal(await header.locator('.channel-profile-region').count(),0,'live channels retain their collapsed default');
  assert.equal(await page.locator('[data-kr-channel-offline],[data-kr-offline-categories],[data-kr-discovery-category]').count(),0,'live transitions restore all native category attributes');
  const viewers=header.locator('.channel-viewers');
  assert.equal(await viewers.textContent(),'519 watching','the live header can use the API viewer count');
  await page.evaluate(()=>{
    const count=document.createElement('div');count.dataset.testid='viewer-count';count.textContent='520 watching';
    document.querySelector('.native-actions').append(count);refreshPage();
  });
  assert.equal(await viewers.textContent(),'520 watching','the current native count takes precedence while live');
  await page.evaluate(()=>{document.querySelector('.native-avatar span').remove();document.querySelector('main').prepend(retiredBanner);refreshPage();});
  await header.locator('.channel-profile-region').waitFor();assert.equal(await toggle().getAttribute('aria-expanded'),'true');
  assert.equal(await viewers.count(),0,'the offline profile clears a lingering live count without reloading');
  await page.evaluate(()=>{document.querySelector('[data-testid="viewer-count"]').remove();refreshPage();});
  assert.equal(await viewers.count(),0,'cached live metadata cannot restore the count while offline');
  await page.evaluate(()=>{panel.setEnabled(false);channelPage.refresh(false);});
  assert.equal(await page.locator('[data-kr-offline-banner],[data-kr-channel-offline],[data-kr-discovery-category],[data-kr-offline-viewers]').count(),0,'disabling restores every offline marker');
  assert.equal(await page.locator('#native-art').isVisible(),true);assert.equal(await page.locator('#native-about').isVisible(),true);
  await page.evaluate(()=>{panel.destroy();channelPage.destroy();});assert.deepEqual(errors,[]);
  console.log(`${engine}: integrated offline banner, About default, explicit tabs, native controls, compact categories, responsive layout, live transitions and restoration passed`);
}finally{await browser.close();}
