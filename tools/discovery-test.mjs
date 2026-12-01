import playwright from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const engine=process.env.KR_ENGINE||'chromium',browser=await playwright[engine].launch({headless:true});
const avatarImage=index=>`<img src="https://files.kick.com/portrait.svg" alt="Creator ${index}">`;
const stream=(index,linkedAvatar=true)=>{
  const title=`<a title="Exploring the city" href="/creator${index}"><h3>Exploring the city with friends</h3></a>`;
  const category=index===5?'':index===6?'<a href="/category/another-game">Another Game</a>':
    index===3||index===4?'<a href="/category/old-school-runescape">Old School RuneScape</a>':'<a href="/category/irl">IRL</a>';
  return `<article data-testid="livestream-results-card"><div>
    <a data-card-link href="/creator${index}" aria-hidden="true" tabindex="-1"></a>
    <a data-testid="media-card-thumbnail" href="/creator${index}"><img data-thumbnail src="https://files.kick.com/thumbnail.svg"><span class="views" data-nosnippet><i data-testid="live-status-dot"></i>2.1K</span></a>
    <div class="native-info">
      ${linkedAvatar?`<a href="/creator${index}">${avatarImage(index)}</a>`:avatarImage(index)}
      <div>
        ${linkedAvatar?`<a title="Creator ${index}" href="/creator${index}">Creator ${index}</a>`:`<span><span>Creator ${index}</span></span>`}
        ${linkedAvatar?title:`<div>${title}<div></div></div>`}
        <div class="grid native-tags" data-nosnippet><div>${category}<button aria-disabled="true">English</button>${index===0?'<a href="/browse?tag=co-op">Co-op</a><button title="18+" aria-disabled="true">18+</button>':''}</div><span aria-hidden="true"></span></div>
      </div>
      <button aria-label="Card menu">…</button>
    </div>
  </div></article>`;
};
const category=index=>{
  const slug=index===0?'IRL':`game${index}`;
  return `<div data-testid="category-card-root" role="button" tabindex="0"><a href="/category/${slug}"><div aria-hidden="true"><span></span></div><div><img src="https://files.kick.com/category-${index}.svg" alt="Category ${index}"></div></a><div><a href="/category/${slug}"><h3>Category ${index}</h3></a></div></div>`;
};
const fixture=`<!doctype html><html data-kr-enabled="true"><head><style>*{box-sizing:border-box}body{margin:0;background:#09090b;color:#eee;font:14px system-ui}body>nav{display:flex;align-items:center;justify-content:space-between;gap:12px;height:64px;padding:12px}main{padding:0 28px}.m-auto{margin:auto;display:flex;flex-direction:column;gap:24px}a{color:inherit}button{color:inherit;background:#222}.native-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px}article{min-width:0}article img{width:100%}[data-testid=media-card-thumbnail]{position:relative;display:block;aspect-ratio:16/9}article [data-thumbnail]{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.views{position:absolute;top:8px;left:8px}.native-info{position:relative;display:flex;gap:10px;padding:8px}.native-info>a{width:44px;flex:none}.native-info>div{flex:1;min-width:0}.native-info h3{margin:4px 0}.native-info img{width:44px}.native-info>div>a{display:block}[data-testid=category-card-root]{display:flex;flex-direction:column}[data-testid=category-card-root]>a{aspect-ratio:3/4;position:relative}[data-testid=category-card-root] img{width:100%;height:100%;object-fit:cover}[data-testid=category-card-root]>a>div{height:100%}.hero{height:190px;background:#202027;position:relative}.hero #hero-control{position:absolute;right:12px;bottom:12px}.hero video{height:100%;width:100%}@media(min-width:1024px){.lg\\:hidden{display:none}}</style></head><body><nav><div><a href="/">Home</a><a href="/browse">Browse</a></div><div><input aria-label="Search Kick"></div><div id="nav-actions"><button aria-label="Account">Me</button></div></nav><main><div><div class="m-auto"><h1>Kick</h1><div data-testid="carousel" class="hero"><video controls></video><button id="hero-control">Next featured creator</button></div><section class="lg:hidden"><h2>Featured Creators</h2><section class="native-grid grid">${Array.from({length:4},(_,i)=>stream(i,i!==1)).join('')}</section><button id="more">Show more</button></section><section><h2>Streams For You</h2><div class="native-grid grid">${stream(4,false)}${stream(5,false)}${stream(6,false)}</div></section><section><h2>Top Live Categories</h2><div class="native-grid grid">${Array.from({length:4},(_,i)=>category(i)).join('')}</div></section><div class="native-tabs"><a data-testid="tab-livestreams" href="/browse">Livestreams</a><a data-testid="tab-categories" href="/browse/categories">Categories</a><a data-testid="tab-clips" href="/browse/clips">Clips</a></div><button id="filter">Languages</button><div role="menu" id="filter-menu" hidden>English</div></div></div></main></body></html>`;
try{
  const page=await browser.newPage({viewport:{width:1360,height:1000}}),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://kick.com/**',route=>route.fulfill({contentType:'text/html',body:fixture}));
  const artworkRequests=new Map();
  const cover='https://files.kick.com/images/subcategories/111/banner/runescape-small.webp';
  await page.route('https://kick.com/api/v1/subcategories/*',route=>{
    const slug=new URL(route.request().url()).pathname.split('/').at(-1);
    artworkRequests.set(slug,(artworkRequests.get(slug)||0)+1);
    if(slug!=='old-school-runescape')return route.fulfill({status:404,json:{}});
    return route.fulfill({json:{banner:{
      src:'https://files.kick.com/images/subcategories/111/banner/runescape-large.webp',
      srcset:`https://files.kick.com/images/subcategories/111/banner/runescape-medium.webp 441w, ${cover} 258w`
    }}});
  });
  await page.route('https://files.kick.com/**',route=>route.fulfill({contentType:'image/svg+xml',body:route.request().url().includes('portrait')?'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="400"><rect width="20" height="400" fill="#668366"/></svg>':'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270"><rect width="480" height="270" fill="#293b32"/></svg>'}));
  await page.goto('https://kick.com/');for(const file of ['theme.css','polish.css','discovery.css'])await page.addStyleTag({path:`extension/${file}`});await page.addScriptTag({path:'extension/discovery.js'});
  await page.evaluate(()=>{
    window.originalPlayer=document.querySelector('video');window.originalCard=document.querySelector('article');const nativeGrid=originalCard.parentElement;nativeGrid.dataset.showingmore='false';document.querySelector('#more').onclick=()=>nativeGrid.dataset.showingmore=String(nativeGrid.dataset.showingmore!=='true');window.heroClicks=0;window.cardClicks=0;window.accountClicks=0;document.querySelector('[aria-label=Account]').onclick=()=>accountClicks++;
    document.querySelector('#hero-control').onclick=()=>heroClicks++;document.querySelector('[data-testid="media-card-thumbnail"]').onclick=event=>{event.preventDefault();cardClicks++;};
    document.querySelector('#filter').onclick=()=>document.querySelector('#filter-menu').hidden=false;
    for(const link of document.querySelectorAll('nav a,.native-tabs a'))link.addEventListener('click',event=>{event.preventDefault();history.pushState({},'',link.href);for(const section of document.querySelectorAll('section'))section.classList.remove('lg:hidden');discovery.refresh();});
    window.discovery=KickRefinedDiscovery.create();discovery.refresh();
  });
  const header=page.locator('#kr-discovery-nav');await header.getByRole('navigation',{name:'Discover Kick',exact:true}).waitFor();assert.equal(await page.locator('main #kr-discovery-header,main #kr-discovery-nav').count(),0,'discovery does not occupy content space');assert.equal(await header.evaluate(node=>node.parentElement.id),'nav-actions','tabs sit before the account controls');assert.equal(await page.locator('[data-kr-discovery-shelf]').isVisible(),true,'featured creator shelf is available on desktop');
  await page.getByRole('textbox',{name:'Search Kick',exact:true}).fill('native query');await page.getByRole('button',{name:'Account',exact:true}).click();assert.equal(await page.evaluate(()=>accountClicks),1);assert.equal(await page.getByRole('textbox',{name:'Search Kick',exact:true}).inputValue(),'native query');const searchBox=await page.getByRole('textbox',{name:'Search Kick',exact:true}).boundingBox(),navBox=await header.boundingBox();assert.ok(searchBox.x+searchBox.width<=navBox.x,'discovery tabs do not overlap native search');
  const shelf=page.locator('[data-kr-discovery-grid=shelf]');const collapsed=await shelf.boundingBox(),firstPreview=await page.locator('[data-kr-discovery-card]').first().boundingBox();assert.ok(firstPreview.width>400,JSON.stringify({firstPreview,grid:await shelf.evaluate(node=>({width:node.clientWidth,columns:getComputedStyle(node).gridTemplateColumns,container:node.closest('[data-kr-discovery-layout]').clientWidth}))}));await page.locator('#more').click();assert.ok((await shelf.boundingBox()).height>collapsed.height*1.8,'native Show more expands the roomy shelf');await page.locator('#more').click();assert.equal(Math.round((await shelf.boundingBox()).height),Math.round(collapsed.height),'native Show less restores one row');
  await page.locator('#hero-control').click();assert.equal(await page.evaluate(()=>heroClicks),1);await page.locator('[data-testid="media-card-thumbnail"]').first().click();assert.equal(await page.evaluate(()=>cardClicks),1);
  const avatar=page.locator('[data-kr-discovery-avatar-link]').first();await avatar.locator('img').evaluate(image=>image.decode());assert.equal((await avatar.boundingBox()).height,28);assert.deepEqual(await avatar.locator('img').boundingBox(),await avatar.boundingBox(),'portrait source cannot stretch avatar');
  for(const name of ['Creator 1','Creator 4','Creator 5']){
    const image=page.getByRole('img',{name,exact:true});
    await image.evaluate(node=>node.decode());
    const box=await image.boundingBox();
    const title=await image.locator('..').locator('h3').boundingBox();
    assert.equal(box.width,28,`${name}'s unlinked avatar stays within the byline`);
    assert.equal(box.height,28);
    assert.ok(title.y+title.height<=box.y,'stream title appears above the unlinked avatar');
  }
  const categoryLink=page.getByRole('link',{name:'IRL',exact:true}).first();
  assert.equal(await categoryLink.getAttribute('href'),'/category/irl');
  assert.equal(await categoryLink.evaluate(node=>getComputedStyle(node,'::before').content),'none','homepage categories have no hash prefix');
  const categoryIcon=categoryLink.locator('[data-kr-discovery-category-icon]');
  await categoryIcon.evaluate(image=>image.decode());
  assert.equal(await categoryIcon.getAttribute('src'),'https://files.kick.com/category-0.svg','uses the native cover for the matching category');
  assert.equal(await categoryIcon.getAttribute('alt'),'','cover repeats the category label decoratively');
  assert.equal((await categoryIcon.boundingBox()).width,20);
  const fetchedCategory=page.getByRole('link',{name:'Old School RuneScape',exact:true});
  const fetchedIcon=page.locator('a[href="/category/old-school-runescape"] img[data-kr-discovery-category-icon]').first();
  await fetchedIcon.waitFor({state:'attached'});
  assert.equal(await fetchedIcon.getAttribute('src'),cover,'uses the smallest Kick cover even when the shelf has no match');
  assert.equal(await fetchedCategory.last().locator('img').getAttribute('src'),cover,'shared category cards reuse the same cover');
  assert.equal(artworkRequests.get('old-school-runescape'),1,'matching cards share one category metadata lookup');
  assert.equal(artworkRequests.get('irl'),undefined,'native covers need no metadata lookup');
  const fallback=page.getByRole('link',{name:'Another Game',exact:true});
  assert.equal(await fallback.locator('img').count(),0);
  assert.equal(await fallback.evaluate(node=>getComputedStyle(node,'::before').content),'""','missing cover gets a decorative icon');
  const customTag=page.getByRole('link',{name:'Co-op',exact:true});
  assert.equal(await customTag.getAttribute('href'),'/browse?tag=co-op');
  assert.equal(await customTag.evaluate(node=>getComputedStyle(node).borderRadius),'6px','native stream tag gets a chip');
  assert.equal(await page.locator('[data-kr-discovery-tags]').last().getByRole('button',{name:'English'}).isVisible(),true,'language remains visible without a category');
  const titleRow=page.locator('[data-kr-discovery-title-row]').first(),tagRow=page.locator('[data-kr-discovery-tags]').first();assert.ok((await titleRow.boundingBox()).y<(await avatar.boundingBox()).y,'stream title leads the creator byline');assert.ok((await tagRow.boundingBox()).y>(await avatar.boundingBox()).y,'category and language have a separate taxonomy row');assert.equal(await page.locator('[data-kr-discovery-heading]').first().evaluate(node=>getComputedStyle(node,'::before').content),'none','section headings have no accent bar');
  await header.getByRole('link',{name:'Live',exact:true}).click();assert.equal(new URL(page.url()).pathname,'/browse');assert.equal(await page.locator('main').getAttribute('data-kr-discovery'),'live');assert.equal(await header.getByRole('link',{name:'Live',exact:true}).getAttribute('aria-current'),'page');
  assert.equal(await page.locator('[data-kr-discovery-category-icon]').count(),0,'leaving the homepage removes the added covers');
  assert.equal(await page.locator('.native-tabs').isVisible(),false);await page.locator('#filter').click();assert.equal(await page.locator('#filter-menu').isVisible(),true);
  for(const width of [1360,760,390]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'discovery fits the viewport');const box=await page.locator('[data-kr-discovery-card]').first().boundingBox();assert.ok(box.width>=240&&box.width<=1360);}
  await header.getByRole('button',{name:'Discovery navigation',exact:true}).click();await header.getByRole('link',{name:'Categories',exact:true}).click();assert.equal(await page.locator('main').getAttribute('data-kr-discovery'),'categories');assert.equal(await page.locator('[data-kr-discovery-grid="categories"]').count(),1);
  await page.evaluate(()=>{window.writes=0;window.audit=new MutationObserver(records=>writes+=records.length);audit.observe(document.body,{attributes:true,childList:true,subtree:true,characterData:true});for(let i=0;i<30;i++)discovery.refresh();});await page.waitForTimeout(20);assert.equal(await page.evaluate(()=>{audit.disconnect();return writes;}),0,'unchanged refreshes do not write to the DOM');
  assert.equal(await page.evaluate(()=>originalPlayer===document.querySelector('video')&&originalCard===document.querySelector('article')),true,'source player and cards keep their identities');
  await page.evaluate(()=>{const main=document.querySelector('main'),replacement=main.cloneNode(true);replacement.querySelector('#kr-discovery-header')?.remove();for(const node of [replacement,...replacement.querySelectorAll('*')])for(const attribute of [...node.attributes])if(attribute.name.startsWith('data-kr-discovery'))node.removeAttribute(attribute.name);main.replaceWith(replacement);discovery.refresh();});assert.equal(await header.count(),1,'native root replacement creates exactly one header');
  await mkdir('artifacts',{recursive:true});await page.screenshot({path:`artifacts/discovery-fixture-${engine}.png`});
  await page.evaluate(()=>{const nav=document.querySelector('body>nav'),next=nav.cloneNode(true);next.querySelector('#kr-discovery-nav')?.remove();nav.replaceWith(next);discovery.refresh();});assert.equal(await header.count(),1);await header.getByRole('button',{name:'Discovery navigation',exact:true}).click();assert.equal(await header.getByRole('link',{name:'Categories',exact:true}).getAttribute('aria-current'),'page','native navbar replacement restores active selection');await header.getByRole('button',{name:'Discovery navigation',exact:true}).press('Escape');assert.equal(await header.getByRole('button',{name:'Discovery navigation',exact:true}).getAttribute('aria-expanded'),'false');
  await page.evaluate(()=>discovery.refresh(false));assert.equal(await header.count(),0);assert.equal(await page.locator('.native-tabs').isVisible(),true);assert.equal(await page.locator('[data-kr-discovery],[data-kr-discovery-card]').count(),0);
  await page.evaluate(()=>{history.pushState({},'','/nickwhite');discovery.refresh();});assert.equal(await header.count(),0,'stream/profile routes are not taken over');assert.deepEqual(errors,[]);
  console.log(`${engine}: discovery navigation, featured shelf, native controls/player, filters, portrait avatars, responsive grids, zero-write refresh, root replacement and restoration passed`);
}finally{await browser.close();}
