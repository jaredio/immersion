/* A channel browser with one owned layout. Native media nodes remain action sources. */
(() => {
  const clean=value=>(value||'').replace(/\s+/g,' ').trim().slice(0,600);
  const relativeDates=new WeakMap();
  const titleOrder=new Intl.Collator('en-US',{sensitivity:'base',numeric:true});
  function mediaLink(link,slug){
    if(link.origin!==location.origin)return false;
    const prefix=`/${slug}`,path=link.pathname.replace(/\/$/,'');
    return path.startsWith(prefix+'/')&&/^\/(?:videos|clips)\/[a-z0-9_-]+$/i.test(path.slice(prefix.length))
      ||path===prefix&&/^clip_[a-z0-9]{26}$/i.test(new URLSearchParams(link.search).get('clip')||'');
  }
  function read(card,slug,order=0){
    if(!/^[a-z0-9_]{1,40}$/i.test(slug))return null;
    const links=[...card.querySelectorAll('a[href]')];
    const link=links.find(node=>mediaLink(node,slug));
    if(!link)return null;const url=new URL(link.href),type=url.pathname.includes('/clips/')||url.searchParams.has('clip')?'clip':'vod';
    const mediaAnchor=links.find(node=>node.href===link.href&&node.dataset.testid==='media-card-thumbnail')||links.find(node=>node.href===link.href&&node.querySelector('img'));
    const previewImage=mediaAnchor?.querySelector('img[data-thumbnail]')||mediaAnchor?.querySelector('img')||(type==='clip'?card.querySelector('img[data-thumbnail]'):null);
    const thumbnail=mediaAnchor||previewImage?.closest('a,button')||previewImage?.parentElement;
    const heading=card.querySelector('h3,h4,[data-testid="media-card-title"]');
    const titled=links.find(node=>node.href===link.href&&node.getAttribute('title'));
    const title=clean(titled?.getAttribute('title')||heading?.textContent||links.find(node=>node.href===link.href&&!node.querySelector('img'))?.textContent)||'Untitled video';
    let src='';
    if(type==='vod'){
      const id=url.pathname.split('/').filter(Boolean).at(-1);
      src=KickRefined.vodThumbnail(previewImage?.currentSrc,id)||KickRefined.vodThumbnail(previewImage?.src,id);
    }else try{const url=new URL(previewImage?.currentSrc||previewImage?.src);if(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&(url.hostname==='kick.com'||url.hostname.endsWith('.kick.com')))src=url.href;}catch{}
    const clock=[...(thumbnail||card).querySelectorAll('span,div')].filter(node=>!node.children.length).map(node=>clean(node.textContent)).find(text=>/^(?:\d{1,3}:)?\d{1,2}:\d{2}$/.test(text))||'';
    const duration=clock?clock.split(':').reduce((total,value)=>total*60+Number(value),0):null;
    const viewPattern=/^(\d[\d,.]*)\s*([kmb])?(?:\s+views?)?$/i;
    const preview=thumbnail||card;
    const viewNodes=[preview,...preview.querySelectorAll('[title],[aria-label*="view" i],span')];
    const counts=viewNodes.flatMap(node=>[node.getAttribute('title'),node.getAttribute('aria-label'),node.children.length?null:node.textContent]);
    const match=counts.map(clean).filter(text=>/views?$/i.test(text)||/^\d[\d,.]*\s*[kmb]$/i.test(text)).map(text=>viewPattern.exec(text)).find(Boolean);
    const exact=viewNodes.map(node=>clean(node.getAttribute('title'))).find(text=>/^\d[\d,]*$/.test(text));
    const count=exact?Number(exact.replaceAll(',','')):match?Math.round(Number(match[1].replaceAll(',',''))*({k:1e3,m:1e6,b:1e9}[match[2]?.toLowerCase()]||1)):null;
    const views=Number.isSafeInteger(count)&&count>=0?count:null;
    const time=card.querySelector('time[datetime]');
    const dateHint=[...card.querySelectorAll('[title]')].find(node=>/\bago\b|yesterday|today/i.test(node.textContent))?.title;
    let created=Date.parse(time?.dateTime||dateHint)||0;
    const date=clean(time?.textContent||[...card.querySelectorAll('p,span')].filter(node=>!node.children.length).map(node=>clean(node.textContent)).find(text=>/\bago\b|yesterday|today/i.test(text))).split('·').filter(part=>/ago|yesterday|today/i.test(part)).map(part=>part.trim()).join(' · ');
    if(!created&&date){let cached=relativeDates.get(card);if(cached?.text!==date){const match=/(\d+|an?)\s+(second|minute|hour|day|week|month|year)s?\s+ago/i.exec(date),unit=match?{second:1000,minute:60000,hour:3600000,day:86400000,week:604800000,month:2592000000,year:31536000000}[match[2].toLowerCase()]:86400000;const age=match?(Number(match[1])||1)*unit:/yesterday/i.test(date)?86400000:/today/i.test(date)?0:null;cached={text:date,created:age===null?0:Math.floor(Date.now()/unit)*unit-age};relativeDates.set(card,cached);}created=cached.created;}
    const category=clean(card.querySelector('a[href*="/category/"]')?.textContent);
    const pinned=type==='vod'&&!!thumbnail?.querySelector('[aria-label="Pinned" i]');
    return {key:link.href,href:link.href,type,title,image:src,clock,duration,views,created,date,category,order,pinned,source:link};
  }
  const css=`
    .library-popout{position:absolute;top:8px;right:8px;z-index:1;display:grid;place-items:center;width:30px;height:30px;padding:6px;border:1px solid #ffffff30;border-radius:7px;background:#101015e8;color:#d5d5e2;cursor:pointer}.library-popout:hover{background:#23232c;color:var(--accent)}.library-popout svg{width:16px;height:16px}.card[data-draggable=true]{cursor:grab;user-select:none}.card[data-draggable=true]:active{cursor:grabbing}
    :host([data-profile-library]) .browser{margin:0}
    .status.catalog-status{margin:0 0 12px}.schedule{margin-top:16px}.schedule iframe{display:block;width:100%;height:clamp(340px,65vh,680px);border:1px solid #ffffff10;border-radius:10px;background:#101014}
    .schedule>a{display:inline-block;margin-top:10px;color:var(--accent);font-size:12px}
    :host{display:block;min-width:0;color:#eeeef5;font:13px/1.5 Inter,ui-sans-serif,system-ui,sans-serif;--accent:var(--kr-accent,#b0ff8c);color-scheme:dark}*{box-sizing:border-box}button,input,select{font:inherit}a{color:inherit;text-decoration:none}button,a,input,select{outline-offset:3px}button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--accent)}button{cursor:pointer}button:disabled{opacity:.45;cursor:default}[hidden]{display:none!important}
    .browser{margin:18px 0 30px}.nav{display:flex;align-items:center;gap:5px;border-bottom:1px solid var(--kr-border,#ffffff0d);padding:0 0 12px;overflow-x:auto}.nav a{flex:none;padding:8px 13px;border-radius:8px;color:#9393a6;font-weight:600;font-size:12px}.nav a:hover{background:#ffffff04;color:#eee}.nav a[aria-current=page]{color:var(--accent);background:color-mix(in srgb,var(--accent) 4.5%,var(--kr-panel,#0e0e11));outline:1px solid color-mix(in srgb,var(--accent) 18%,transparent);outline-offset:-1px}.nav a[aria-current=page]:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}.nav .secondary{margin-left:auto}
    .watch-heading{font-size:23px;letter-spacing:-.04em;line-height:1.2;margin:24px 0 16px;font-weight:650}.nav+.watch-heading[hidden]+.tools{margin-top:16px}.tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 20px}.find{display:flex;align-items:center;gap:9px;flex:1;min-width:160px;padding:0 12px;border:1px solid #ffffff12;border-radius:9px;background:#121217}.find svg{width:16px;color:#858598}.find input{width:100%;min-width:0;padding:10px 0;background:none;border:0;color:#ececf5;font-size:12px;outline:none}.find:focus-within{border-color:#b0ff8c55}.clip-batch{display:flex;align-items:center;gap:6px;color:#aaaabb;font-size:11px}.clip-batch select{flex:none}.tools select{border:1px solid #ffffff12;background:#121217;color:#b6b6c6;border-radius:8px;padding:8px;font-size:11px;max-width:150px}.views{display:flex;padding:3px;gap:3px;background:#121217;border:1px solid #ffffff12;border-radius:8px}.views button{border:0;background:transparent;color:#828296;padding:5px 8px;border-radius:5px;font-size:11px}.views button[aria-pressed=true]{background:#ffffff0c;color:#e7e7f1}
    .overview{margin-top:16px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:28px}.feature{min-width:0}.eyebrow{color:#818195;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.1em;margin:0 0 10px}.feature .card{display:grid;grid-template-columns:minmax(150px,.85fr) minmax(0,1fr);gap:15px;align-items:start}.feature .thumb{aspect-ratio:16/9}.feature .card-body{padding:0}.feature-card-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.feature-card-actions :is(.watch,.library-popout){position:static;width:30px;height:30px}.feature-card-actions .watch{border-color:#ffffff30}.feature .title{font-size:16px;font-weight:600;margin:0 0 5px;line-height:1.4}.feature .meta{font-size:12px}.feature-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:15px}.primary{display:inline-flex;align-items:center;gap:7px;background:var(--accent);color:#13200e;border:0;border-radius:8px;padding:8px 13px;font-weight:650;font-size:12px}.secondary-button{display:inline-flex;align-items:center;gap:7px;color:#d0d0df;background:#ffffff05;border:1px solid #ffffff12;border-radius:8px;padding:8px 12px;font-size:12px}.rail{min-width:0;padding-left:26px;border-left:1px solid #ffffff0a}.rail-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 10px}.rail-head h3{font-size:14px;margin:0;font-weight:600}.rail-head a{font-size:11px;color:#9292a7}.rail-head a:hover{color:var(--accent)}.rail-list{display:flex;flex-direction:column;gap:14px}.rail .card{display:grid;grid-template-columns:120px minmax(0,1fr);gap:11px;align-items:start}.rail .card .title{font-size:12px;margin:1px 0 5px}.rail .watch{display:none}.overview .empty{padding:30px 16px}
    .items{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(235px,100%),1fr));gap:24px 20px}.card{min-width:0;position:relative;content-visibility:auto;contain-intrinsic-size:auto 230px}.thumb{position:relative;display:block;aspect-ratio:16/9;overflow:hidden;border:1px solid #ffffff09;border-radius:10px;background:linear-gradient(135deg,#23232d,#14141c)}.thumb img{display:block;width:100%;height:100%;object-fit:cover}.thumb:after{content:'▶';position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:grid;place-items:center;width:38px;height:38px;border:1px solid #ffffff25;border-radius:50%;background:#0009;color:white;font-size:13px;opacity:0;transition:opacity .12s}.thumb:hover:after,.thumb:focus-visible:after{opacity:1}.clock{position:absolute;right:7px;bottom:7px;background:#09090cdc;border-radius:4px;padding:2px 5px;font-size:10px;font-variant-numeric:tabular-nums}.card-body{position:relative;padding:10px 29px 0 1px;min-width:0}.title{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:13px;font-weight:600;line-height:1.5;color:#e1e1ee}.title:hover{color:var(--accent)}.meta{color:#858599;font-size:11px;margin-top:5px;line-height:1.6}.watch{position:absolute;right:0;top:10px;display:grid;place-items:center;width:24px;height:24px;padding:4px;border:1px solid transparent;border-radius:6px;background:transparent;color:#85859a}.watch svg{width:15px;height:15px}.watch:hover{color:var(--accent);background:#ffffff06;border-color:#ffffff10}
    .items[data-view=list]{display:flex;flex-direction:column;gap:0;--list-thumbnail:190px;--list-gap:20px}
    .items[data-view=list] .card{display:grid;grid-template-columns:var(--list-thumbnail) minmax(0,1fr);gap:var(--list-gap);padding:16px 0;border-bottom:1px solid #ffffff09;contain-intrinsic-size:auto 140px}
    .items[data-view=list] .card:has(>.library-popout){grid-template-columns:var(--list-thumbnail) minmax(0,1fr) auto}
    .items[data-view=list] .card>.library-popout{position:static;grid-area:1/3;align-self:start}
    .items[data-view=list] .card-body{padding:6px 0 0}
    .items[data-view=list] .card-body:has(>.watch){padding-right:38px}
    .items[data-view=list] .watch{top:0;width:30px;height:30px;border-color:#ffffff30}
    .items[data-view=list] .title{font-size:15px}.items[data-view=list] .meta{margin-top:9px;font-size:12px}
    .pin-badge{display:inline-block;margin-inline-end:6px;padding:0 5px;border:1px solid #ffffff22;border-radius:4px;color:var(--accent);font-size:10px;font-weight:600}
    .thumb-pin{position:absolute;top:7px;left:7px;display:grid;place-items:center;width:24px;height:24px;border:1px solid #ffffff30;border-radius:6px;background:#101015e8;color:var(--accent);pointer-events:none}
    .thumb-pin svg{width:14px;height:14px}
    .empty{grid-column:1/-1;padding:44px 20px;border:1px dashed #ffffff13;border-radius:12px;color:#8d8da2;text-align:center;font-size:12px}.empty a{display:inline-block;margin-top:12px;color:var(--accent)}.more{display:block;margin:25px auto 0;padding:9px 18px;border:1px solid #ffffff16;border-radius:8px;background:#ffffff04;color:#d0d0df}.notice{font-size:12px;color:#b7aa9e;margin-top:12px}.status{font-size:11px;color:#85859a;margin:20px 0 0}
    @media(max-width:720px){.overview{grid-template-columns:1fr;gap:25px}.rail{padding:20px 0 0;border-left:0;border-top:1px solid #ffffff0a}.rail .card{grid-template-columns:130px minmax(0,1fr)}.watch-heading{margin-top:20px}.items{gap:20px 14px;grid-template-columns:repeat(auto-fill,minmax(min(210px,100%),1fr))}.items[data-view=list]{--list-thumbnail:125px;--list-gap:12px}.items[data-view=list] .title{font-size:13px}.nav a{padding:8px 10px}.tools select{flex:1;max-width:none}.find{flex-basis:100%}}@media(prefers-reduced-motion:reduce){*{transition:none!important}}
    :host([data-offline-library]) .browser {container-type:inline-size}
    :host([data-offline-library]) .nav {gap:clamp(3px,2cqi,25px);padding:0;border-color:#ffffff15}
    :host([data-offline-library]) .nav a {padding:13px clamp(7px,1.1cqi,14px) 11px;border-bottom:2px solid transparent;border-radius:0;color:#a8a8b9}
    :host([data-offline-library]) .nav a:hover {color:#f2f2f7;background:transparent}
    :host([data-offline-library]) .nav a[aria-current=page] {border-bottom-color:var(--accent);background:transparent;color:var(--accent);outline:0}
    :host([data-offline-library]) .nav a:focus-visible {outline:2px solid var(--accent);outline-offset:-3px}
    :host([data-offline-library]) .overview {margin-top:26px;grid-template-columns:minmax(0,1.14fr) minmax(0,1fr);gap:clamp(24px,4cqi,52px);align-items:start}
    :host([data-offline-library]) .overview h2 {margin:0;font-size:16px;font-weight:630;letter-spacing:-.02em;color:#ededf5}
    :host([data-offline-library]) .rail-head {margin-bottom:12px}
    :host([data-offline-library]) .feature .card {display:block}
    :host([data-offline-library]) .feature .card-body {margin-top:12px;padding:0}
    :host([data-offline-library]) .feature .title {font-size:17px;overflow-wrap:anywhere}
    :host([data-offline-library]) .feature .thumb {max-height:270px}
    :host([data-offline-library]) .feature :is(.secondary-button,.feature-card-actions button) {border-color:transparent;background:transparent}
    :host([data-offline-library]) .feature :is(.secondary-button,.feature-card-actions button):hover {color:var(--accent);background:#ffffff07}
    :host([data-offline-library]) .rail {padding:0;border:0}
    :host([data-offline-library]) .rail-list {gap:0}
    :host([data-offline-library]) .rail .card {grid-template-columns:clamp(80px,12cqi,124px) minmax(0,1fr) auto;align-items:center;gap:12px;padding:10px 0;border-top:1px solid #ffffff12}
    :host([data-offline-library]) .rail .card-body {padding:0;overflow-wrap:anywhere}
    :host([data-offline-library]) .rail .library-popout {position:static;grid-area:1/3;background:transparent;border-color:transparent}
    :host([data-offline-library]) .rail .library-popout:hover {background:#ffffff07}
    :host([data-offline-library]) .overview .thumb {border-radius:6px}
    :host([data-offline-library]) .empty {padding:18px 0;border:0;border-top:1px solid #ffffff12;border-radius:0;text-align:start}
    @container (max-width:620px) {
      :host([data-offline-library]) .overview {grid-template-columns:minmax(0,1fr)}
    }
    @container (max-width:280px) {
      :host([data-offline-library]) .nav {justify-content:space-between;gap:0}
      :host([data-offline-library]) .nav a {padding-inline:3px;font-size:11px}
    }
  `;
  const svg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></svg>';
  const number=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format;
  function create({onWatch,onPreview,onPopout,onDrag,onNavigate,onKeydown,onSort,onClipBatchSize}={}){
    const host=document.createElement('div');host.id='kr-channel-library';const shadow=host.attachShadow({mode:'open'}),style=document.createElement('style');style.textContent=css;
    const ui=document.createElement('section');ui.className='browser';ui.setAttribute('aria-label','Channel library');let lastDrag=-Infinity;
    ui.innerHTML='<nav class="nav" aria-label="Channel sections"></nav><h2 class="watch-heading" hidden></h2><div class="tools" hidden><label class="find"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></svg><input type="search" aria-label="Find a video" placeholder="Find a recording…"></label><select aria-label="Video length"><option value="all">Any length</option><option value="short">Under 10 minutes</option><option value="medium">10–60 minutes</option><option value="long">Over an hour</option></select><select aria-label="Library sort"><option value="recent">Newest</option><option value="views">Most viewed</option><option value="title">Title A–Z</option></select><label class="clip-batch" hidden>Clips per scroll<select aria-label="Clips per scroll"></select></label><div class="views" role="group" aria-label="Library view"><button data-view="grid" aria-pressed="true">Grid</button><button data-view="list" aria-pressed="false">List</button></div></div><p class="status catalog-status" role="status" hidden></p><div class="content"></div><button class="more" hidden>Load more</button><p class="notice" role="status" hidden></p>';
    shadow.append(style,ui);const $=selector=>ui.querySelector(selector);let rows=new Map(),context=null,signature='',drawKey='',navKey='',query='',length='all',sort='recent',view='grid',destroyed=false,schedule=null,gesture=null,deferredRender=false;
    let mediaList=null,emptyList=null,availableCount=0,visibleCount=0;
    const nodes=new Map(),setText=(node,value)=>{if(node.textContent!==value)node.textContent=value;},setHidden=(node,value)=>{if(node.hidden!==value)node.hidden=value;};
    const moreButton=$('.more'),batchSelect=$('[aria-label="Clips per scroll"]');
    let observingMore=false;
    const moreObserver=new IntersectionObserver(([entry])=>{
      if(destroyed||!entry.isIntersecting||!observingMore||moreButton.disabled)return;
      moreObserver.unobserve(moreButton);
      observingMore=false;
      context.more?.();
    });
    function navigate(tab){onNavigate?.(tab);}
    async function open(row,event){
      if(performance.now()-lastDrag<600){event.preventDefault();return;}
      if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button>0)return;
      if((row.type==='clip'||row.type==='vod')&&onPreview){
        event.preventDefault();
        const opener=event.target.closest('a'),selector=opener?.classList.contains('thumb')?'.thumb':'a.title';
        const restoreFocus=()=>nodes.get(row.key)?.node.querySelector(selector)?.focus({preventScroll:true});
        try{if(await onPreview(row,opener,restoreFocus)===false)throw Error('Preview unavailable');if(!destroyed) $('.notice').hidden=true;}
        catch{if(!destroyed){$('.notice').hidden=false;setText($('.notice'),`Could not open this ${row.type==='vod'?'recording':'clip'}. Try again or open its link in a new tab.`);}}
        return;
      }
      if(context.newTab)return;event.preventDefault();if(row.source?.isConnected)row.source.click();else location.assign(row.href);
    }
    function card(row,featured=false){
      let record=nodes.get(row.key);const key=JSON.stringify([row.href,row.title,row.image,row.clock,row.views,row.date,row.category,row.pinned,context.newTab,featured]);if(record?.key===key)return record.node;
      const node=document.createElement('article');node.className='card';node.dataset.key=row.key;
      const actions=featured?document.createElement('div'):null;
      if(onPopout){const pop=document.createElement('button');pop.type='button';pop.className='library-popout';pop.dataset.action='popout';pop.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M8 3h13v13H8zM3 8v13h13v-5"/></svg>';pop.setAttribute('aria-label',`Open floating player: ${row.title}`);pop.title='Open movable, resizable player';(actions||node).append(pop);}
      const thumb=document.createElement('a');thumb.className='thumb';thumb.href=row.href;thumb.dataset.action='open';thumb.setAttribute('aria-label',`Watch ${row.title}`);if(row.image){const image=document.createElement('img');image.src=row.image;image.alt='';image.loading='lazy';image.decoding='async';thumb.append(image);}if(row.clock){const clock=document.createElement('span');clock.className='clock';clock.textContent=row.clock;thumb.append(clock);}
      if(row.pinned){
        const icon=document.createElement('span');icon.className='thumb-pin';icon.setAttribute('aria-hidden','true');
        icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 3.5 20.5 8.5 17 10l-3 4-.2 3.1-1.8 1.8-6.9-6.9 1.8-1.8L10 10l4-3 1.5-3.5ZM8.5 15.5 3.5 20.5"/></svg>';
        thumb.append(icon);
      }
      const body=document.createElement('div');body.className='card-body';const title=document.createElement('a');title.className='title';title.href=row.href;title.dataset.action='open';title.textContent=row.title;
      const meta=document.createElement('div');meta.className='meta';meta.textContent=[row.category,row.date,row.views!==null?`${number(row.views)} views`:''].filter(Boolean).join(' · ');body.append(title,meta);
      if(row.pinned){const pin=document.createElement('span');pin.className='pin-badge';pin.textContent='Pinned';meta.prepend(pin,' ');}
      if(onWatch){const watch=document.createElement('button');watch.className='watch';watch.dataset.action='watch';watch.innerHTML=svg;watch.setAttribute('aria-label',`Watch together: ${row.title}`);watch.title='Watch together';(actions||body).append(watch);}
      if(actions?.childElementCount){actions.className='feature-card-actions';body.append(actions);}
      if(context.newTab)for(const link of [thumb,title]){link.target='_blank';link.rel='noopener noreferrer';}
      node.append(thumb,body);if(onDrag){node.dataset.draggable='true';node.title='Drag into the workspace';for(const child of node.querySelectorAll('a,img,button'))child.draggable=false;}record={node,key};nodes.set(row.key,record);return node;
    }
    function empty(message,tab){const node=document.createElement('div');node.className='empty';node.append(document.createTextNode(message));if(tab){node.append(document.createElement('br'));const link=document.createElement('a');link.href=`/${context.slug}/${tab}`;link.dataset.tab=tab;link.textContent=tab==='clips'?'Browse clips':'Browse videos';node.append(link);}return node;}
    function overviewMessage(type){
      const clips=type==='clip',name=clips?'clips':'recordings',status=context.previewStatus?.[type];
      return status==='loading'?`Loading ${name}…`:status==='unavailable'?`Could not load ${name}.`:status==='ready'?`No public ${name} found.`:clips?'Explore moments from this channel.':'Find a broadcast to watch.';
    }
    function renderSchedule(){
      const visible=context.tab==='schedule'&&context.inlineSchedule;
      if(!visible&&schedule){schedule.remove();schedule=null;}
      if(visible&&!schedule){
        schedule=document.createElement('div');schedule.className='schedule';
        const frame=document.createElement('iframe');frame.title=`${context.slug} schedule`;frame.hidden=true;
        const link=document.createElement('a');link.href=`/${context.slug}/schedule`;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open schedule on Kick ↗';
        const status=document.createElement('p');status.className='status';status.setAttribute('role','status');status.textContent='Loading schedule…';
        frame.addEventListener('load',()=>{
          if(destroyed||!schedule?.contains(frame)||context.slug!==frame.dataset.channel)return;
          const doc=frame.contentDocument;
          if(!doc?.head||!doc.querySelector('[data-testid="schedule-viewer-page"]')){status.textContent='Could not load the inline schedule.';return;}
          const css=doc.createElement('style');
          css.textContent=`
            html,body{margin:0!important;min-height:100%!important;height:auto!important;overflow:auto!important;background:#101014!important;color-scheme:dark}
            body :has([data-testid="schedule-viewer-page"]){display:contents!important}
            :is(body,body :has([data-testid="schedule-viewer-page"])) > :not([data-testid="schedule-viewer-page"],script,style,[role="dialog"],[data-radix-popper-content-wrapper]):not(:has([data-testid="schedule-viewer-page"],[role="dialog"],[role="menu"])){display:none!important}
            [data-testid="schedule-viewer-page"]{padding:12px!important;box-sizing:border-box}
          `;
          doc.head.append(css);frame.hidden=false;status.hidden=true;
        });
        frame.dataset.channel=context.slug;frame.src=link.href;schedule.append(status,frame,link);$('.content').after(schedule);
      }
      if(schedule)setHidden(schedule,!visible);
    }
    function overview(){
      const all=[...rows.values()],recordings=all.filter(row=>row.type==='vod'),clips=all.filter(row=>row.type==='clip');
      const layout=document.createElement('div');layout.className='overview';const feature=document.createElement('div');feature.className='feature';
      if(context.offline){
        const heading=document.createElement('div');heading.className='rail-head';heading.innerHTML='<h2>Stream recording</h2>';feature.append(heading);
      }
      if(recordings.length){if(!context.offline){const eyebrow=document.createElement('div');eyebrow.className='eyebrow';eyebrow.textContent='Start watching';feature.append(eyebrow);}feature.append(card(recordings[0],true));const actions=document.createElement('div');actions.className='feature-actions';const watch=document.createElement('a');watch.className='primary';watch.href=recordings[0].href;if(context.newTab){watch.target='_blank';watch.rel='noopener noreferrer';}watch.dataset.action='open';watch.dataset.key=recordings[0].key;watch.textContent='Watch recording';actions.append(watch);const browse=document.createElement('a');browse.className='secondary-button';browse.href=`/${context.slug}/videos`;browse.dataset.tab='videos';browse.textContent='Browse videos';actions.append(browse);feature.append(actions);}else feature.append(empty(overviewMessage('vod'),'videos'));
      const rail=document.createElement('div');rail.className='rail';const heading=document.createElement('div');heading.className='rail-head';heading.innerHTML=context.offline?'<h2>Highlights</h2>':'<h3>Highlights</h3>';const more=document.createElement('a');more.href=`/${context.slug}/clips`;more.dataset.tab='clips';more.textContent='Browse clips →';heading.append(more);const list=document.createElement('div');list.className='rail-list';if(clips.length)for(const row of clips.slice(0,3))list.append(card(row));else list.append(empty(overviewMessage('clip'),'clips'));rail.append(heading,list);layout.append(feature,rail);
      return layout;
    }
    function renderMedia(tab,loading){
      const draw=JSON.stringify([context.slug,tab,signature,query,length,sort,context.newTab]);
      if(!mediaList){
        mediaList=document.createElement('div');mediaList.className='items';
        $('.content').replaceChildren(mediaList);
      }
      if(mediaList.dataset.view!==view)mediaList.dataset.view=view;
      if(draw!==drawKey){
        drawKey=draw;
        const all=[...rows.values()].filter(row=>row.type===(tab==='clips'?'clip':'vod'));
        const [short,medium]=tab==='clips'?[30,60]:[600,3600];
        const filtered=all.filter(row=>(!query||`${row.title} ${row.category}`.toLowerCase().includes(query))&&(length==='all'||row.duration!==null&&({short:row.duration<short,medium:row.duration>=short&&row.duration<=medium,long:row.duration>medium}[length])));
        filtered.sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||(sort==='views'?(b.views??-1)-(a.views??-1):sort==='title'?titleOrder.compare(a.title,b.title):b.created-a.created)||a.order-b.order);
        availableCount=all.length;visibleCount=filtered.length;
        // Metadata can replace a focused card just after its preview closes.
        const focused=shadow.activeElement;
        const anchor=focused?.matches('a[data-action="open"]')?focused:null;
        const cards=filtered.map(row=>card(row)),wanted=new Set(cards);
        for(const child of [...mediaList.children])if(!wanted.has(child))child.remove();
        let cursor=mediaList.firstChild;
        for(const node of cards){
          if(node!==cursor)mediaList.insertBefore(node,cursor);
          cursor=node.nextSibling;
        }
        if(anchor&&!shadow.activeElement){
          const selector=anchor.classList.contains('thumb')?'.thumb':'a.title';
          const replacement=cards.find(node=>node.querySelector(selector)?.href===anchor.href);
          replacement?.querySelector(selector)?.focus({preventScroll:true});
        }
      }
      if(!visibleCount){
        emptyList ||= empty('');
        const message=loading?`Loading ${tab}…`:query||length!=='all'?'No videos match these filters.':context.catalogStatus==='unavailable'?`Could not load ${tab}.`:'No videos loaded in this view.';
        setText(emptyList,message);
        if(emptyList.parentNode!==mediaList)mediaList.append(emptyList);
      }
    }
    function render(){
      // Feed and player updates can arrive mid-drag. Reparenting the source card
      // here cancels pointer capture and Chromium's native drag operation.
      if(gesture?.drag){deferredRender=true;return;}
      if(!context||destroyed)return;const tab=context.tab,media=tab==='videos'||tab==='clips';setHidden($('.tools'),!media);setHidden($('.watch-heading'),!context.watchPage);setHidden($('.content'),!media&&tab!=='home');
      renderSchedule();
      setHidden($('.nav'),!!context.watchPage);if(context.watchPage)setText($('.watch-heading'),`More ${tab==='clips'?'clips':'videos'} from ${context.slug}`);
      const loading=context.catalogStatus==='loading';
      if(media)renderMedia(tab,loading);
      else{
        mediaList=null;emptyList=null;
        const draw=JSON.stringify([context.slug,tab,signature,context.newTab,context.offline]);
        if(draw!==drawKey){drawKey=draw;$('.content').replaceChildren(...(tab==='home'?[overview()]:[]));}
        if(tab==='home')for(const [selector,type] of [['.feature > .empty','vod'],['.rail-list > .empty','clip']]){
          const text=$(selector)?.firstChild;
          if(text){const message=overviewMessage(type);if(text.data!==message)text.data=message;}
        }
      }
      const catalogStatus=$('.catalog-status'),partial=media&&context.catalogStatus==='unavailable'&&availableCount>0;
      setHidden(catalogStatus,!partial);
      if(partial)setText(catalogStatus,context.clipArchive?'Could not load more clips. Try again.':'Kick feed unavailable. Showing available results.');
      if(moreButton.disabled!==loading)moreButton.disabled=loading;
      const clipArchive=tab==='clips'&&context.clipArchive;
      setHidden($('.clip-batch'),!clipArchive);
      if(clipArchive){
        if(!batchSelect.options.length)batchSelect.append(...context.clipBatchSizes.map(size=>new Option(size,size)));
        if(batchSelect.value!==String(context.clipBatchSize))batchSelect.value=String(context.clipBatchSize);
      }
      const observeMore=clipArchive&&context.clipAutoMore&&context.catalogStatus==='ready'&&!!context.more&&!query&&length==='all';
      if(observingMore!==observeMore){
        observingMore=observeMore;
        if(observeMore)moreObserver.observe(moreButton);else moreObserver.unobserve(moreButton);
      }
      const options=$('[aria-label="Video length"]').options;
      const labels=tab==='clips'?['Under 30 seconds','30–60 seconds','Over 60 seconds']:['Under 10 minutes','10–60 minutes','Over an hour'];
      labels.forEach((label,index)=>setText(options[index+1],label));
      const placeholder=tab==='clips'?'Find a clip…':'Find a recording…';if($('.find input').placeholder!==placeholder)$('.find input').placeholder=placeholder;setHidden($('.more'),!media||!context.more);setText($('.more'),tab==='clips'?(context.catalogStatus==='unavailable'&&clipArchive?'Retry loading clips':loading?'Loading clips…':'Load more clips'):'Load more videos');
      for(const button of ui.querySelectorAll('button[data-view]')){const value=String(button.dataset.view===view);if(button.getAttribute('aria-pressed')!==value)button.setAttribute('aria-pressed',value);}
    }
    ui.addEventListener('input',event=>{if(event.target.matches('.find input')){query=event.target.value.trim().toLowerCase();render();}});
    ui.addEventListener('change',event=>{if(event.target.matches('[aria-label="Library sort"]')){sort=event.target.value;onSort?.(sort);}if(event.target.matches('[aria-label="Video length"]'))length=event.target.value;if(event.target===batchSelect)onClipBatchSize?.(Number(batchSelect.value));render();});
    ui.addEventListener('click',async event=>{
      const target=event.target.closest('[data-tab],[data-action],[data-view],.more');if(!target)return;
      if(target.dataset.tab){if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();navigate(target.dataset.tab);return;}
      if(target.dataset.view){view=target.dataset.view;render();return;}if(target.matches('.more')){context.more?.();return;}
      const row=rows.get(target.dataset.key||target.closest('[data-key]')?.dataset.key);if(!row)return;
      if(target.dataset.action==='open')await open(row,event);
      if(target.dataset.action==='popout'){event.preventDefault();try{if(onPopout?.(row,target)===false)throw Error();$('.notice').hidden=true;}catch{if(!destroyed){$('.notice').hidden=false;setText($('.notice'),'Could not open this player. Try again.');}}}
      if(target.dataset.action==='watch'){event.preventDefault();target.disabled=true;try{const result=await onWatch?.(row);if(result===false)throw Error();if(!destroyed)$('.notice').hidden=true;}catch{if(!destroyed){$('.notice').hidden=false;setText($('.notice'),'Could not add this video to the workspace.');}}finally{if(!destroyed)target.disabled=false;}}
    });
    ui.addEventListener('dragstart',event=>{const row=rows.get(event.target.closest('[data-key]')?.dataset.key);if(row&&onDrag){lastDrag=performance.now();onDrag(event,row);}});ui.addEventListener('dragend',()=>lastDrag=performance.now());
    function finishDrag(event){if(!gesture)return;const current=gesture;gesture=null;if(current.drag){lastDrag=performance.now();if(event?.type==='pointerup')current.drag.finish(event);else current.drag.cancel();}if(current.node.hasPointerCapture(current.id))current.node.releasePointerCapture(current.id);if(deferredRender){deferredRender=false;render();}}
    ui.addEventListener('pointerdown',event=>{if(event.button!==0||event.pointerType==='touch'||event.target.closest('button,input,select'))return;const node=event.target.closest('.card[data-key]'),row=rows.get(node?.dataset.key);if(!row||!onDrag)return;finishDrag();gesture={node,row,id:event.pointerId,x:event.clientX,y:event.clientY,drag:null};});
    ui.addEventListener('pointermove',event=>{if(!gesture||gesture.id!==event.pointerId)return;if(!gesture.drag&&Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)<6)return;event.preventDefault();if(!gesture.drag){gesture.drag=onDrag(event,gesture.row);if(gesture.drag)gesture.node.setPointerCapture(event.pointerId);}gesture.drag?.move(event);});
    for(const type of ['pointerup','pointercancel','lostpointercapture'])ui.addEventListener(type,finishDrag);
    for(const type of ['keydown','kick-refined-keydown','keyup','keypress'])shadow.addEventListener(type,event=>{if(type==='keydown'||type==='kick-refined-keydown')onKeydown?.(event);event.stopPropagation();});
    return {host,update(next,items){
      if(destroyed)return;if(context?.slug!==next.slug){schedule?.remove();schedule=null;sort='recent';$('[aria-label="Library sort"]').value=sort;nodes.clear();}if(context?.slug!==next.slug||context?.tab!==next.tab){query='';length='all';$('.find input').value='';$('[aria-label="Video length"]').value='all';}context=next;
      rows=new Map(items.map(row=>[row.key,row]));for(const key of nodes.keys())if(!rows.has(key))nodes.delete(key);
      host.toggleAttribute('data-offline-library',!!next.offline);
      signature=JSON.stringify(items.map(({source,...row})=>row));const nav=JSON.stringify([next.slug,next.tab,next.integrated,next.offline]);if(nav!==navKey){navKey=nav;const tabs=next.offline?[['home','Overview'],['about','About'],['videos','Videos'],['clips','Clips'],['schedule','Schedule']]:[['about','About'],['schedule','Schedule'],['home','Overview'],['videos','Videos'],['clips','Clips']];$('.nav').replaceChildren(...tabs.map(([tab,label])=>{const link=document.createElement('a');link.href=`/${next.slug}${tab==='home'?(next.integrated?'?tab=overview':''):'/'+tab}`;link.dataset.tab=tab;link.textContent=label;if(tab==='home'&&!next.offline)link.className='secondary';if(tab===next.tab)link.setAttribute('aria-current','page');return link;}));}
      render();
    },destroy(){destroyed=true;moreObserver.disconnect();finishDrag();host.remove();rows.clear();nodes.clear();context=null;}};
  }
  globalThis.KickRefinedChannelLibrary=Object.freeze({mediaLink,read,create});
})();
