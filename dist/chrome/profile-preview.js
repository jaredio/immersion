/* Profile preview UI, evaluated on the first hover or focus. */
(() => {
  const {url,image,link,socialIcon}=KickRefinedProfile;
  // Verification artwork from the X profile icon sprite.
  const xVerificationBadges={
    individual:`<path fill="#1d9bf0" fill-rule="evenodd" d="M12 1.75c1.4 0 2.62.87 3.34 2.19 1.44-.43 2.92-.17 3.91.81s1.24 2.47.81 3.91c1.32.72 2.2 1.94 2.2 3.34s-.88 2.62-2.2 3.34c.43 1.44.18 2.92-.81 3.9-.99 1-2.47 1.25-3.91.82-.72 1.32-1.94 2.19-3.34 2.19s-2.62-.87-3.34-2.2c-1.44.44-2.92.18-3.9-.8-1-.99-1.24-2.47-.82-3.91-1.32-.72-2.19-1.95-2.19-3.34 0-1.4.87-2.62 2.2-3.34-.43-1.44-.18-2.92.8-3.9.99-1 2.47-1.25 3.91-.82.72-1.32 1.95-2.19 3.34-2.19M10.45 13.3l-2.23-2.25-1.42 1.4 3.7 3.75 6.24-6.77-1.47-1.36z"/>`,
    organization:`<path fill="url(#kr-x-gold-a)" fill-rule="evenodd" d="M14.54 4.2 12 1.75 9.47 4.2l-3.5-.5-.6 3.48-3.12 1.65L3.8 12l-1.55 3.17 3.11 1.65.61 3.48 3.5-.5L12 22.25l2.54-2.45 3.49.5.6-3.48 3.12-1.65L20.2 12l1.55-3.17-3.11-1.65-.61-3.48zM6.8 12.46l3.74 3.74 6.2-6.77-1.47-1.36-4.8 5.23-2.26-2.26z"/>
      <path fill="url(#kr-x-gold-b)" fill-rule="evenodd" d="M14.3 4.95 12 2.73 9.7 4.95 6.56 4.5 6 7.64l-2.82 1.5L4.58 12l-1.4 2.87L6 16.37l.55 3.13 3.16-.44L12 21.27l2.3-2.21 3.15.44.55-3.14 2.82-1.5-1.4-2.86 1.4-2.87L18 7.64l-.55-3.14zm-7.5 7.51 3.74 3.74 6.2-6.77-1.47-1.36-4.8 5.23-2.26-2.26z"/>
      <path fill="#d18800" fill-rule="evenodd" d="m6.8 12.46 3.74 3.74 6.2-6.77v1.53l-6.2 6.77-3.74-3.74z"/>
      <defs><linearGradient id="kr-x-gold-a" x1="4.81" x2="19.73" y1="2.72" y2="23.46" gradientUnits="userSpaceOnUse"><stop stop-color="#f4e72a"/><stop offset=".54" stop-color="#cd8105"/><stop offset=".68" stop-color="#cb7b00"/><stop offset="1" stop-color="#f4e72a"/></linearGradient><linearGradient id="kr-x-gold-b" x1="5.84" x2="17.85" y1="3.7" y2="20.87" gradientUnits="userSpaceOnUse"><stop stop-color="#f9e87f"/><stop offset=".41" stop-color="#e2b719"/><stop offset=".99" stop-color="#e2b719"/></linearGradient></defs>`,
    government:`<path fill="#829aab" fill-rule="evenodd" d="M11.38 2.1a2 2 0 0 1 1.24 0c.46.15.85.54 1.64 1.33l.91.91h1.29c1.12 0 1.68 0 2.1.22q.58.3.88.88c.22.42.22.98.22 2.1v1.29l.9.9c.8.8 1.2 1.2 1.34 1.65a2 2 0 0 1 0 1.24c-.15.45-.54.85-1.33 1.64l-.91.91v1.28c0 1.12 0 1.69-.22 2.11a2 2 0 0 1-.88.88c-.42.21-.98.21-2.1.21h-1.29l-.9.91c-.8.8-1.2 1.2-1.65 1.34a2 2 0 0 1-1.24 0c-.45-.15-.85-.54-1.64-1.34l-.91-.9H7.55c-1.12 0-1.69 0-2.11-.22a2 2 0 0 1-.88-.88c-.22-.42-.22-.99-.22-2.1v-1.29l-.9-.9c-.8-.8-1.2-1.2-1.34-1.65a2 2 0 0 1 0-1.24c.15-.46.54-.85 1.34-1.64l.9-.91V7.54c0-1.12 0-1.68.22-2.1a2 2 0 0 1 .88-.88c.42-.22.99-.22 2.1-.22h1.29l.9-.9c.8-.8 1.2-1.2 1.65-1.34m-.87 11.17-2.2-2.2-1.38 1.38 3.65 3.65 6.04-6.6-1.43-1.33z"/>`,
  };
  let badgeSequence=0;
  function verifiedBadge(type,isX){
    const badge=document.createElement('span');
    badge.className='verified';badge.title='Verified profile';badge.setAttribute('role','img');badge.setAttribute('aria-label',badge.title);
    let artwork=isX?xVerificationBadges[Object.hasOwn(xVerificationBadges,type)?type:'individual']:'<path d="m5 12 4 4L19 6"/>';
    if(isX&&type==='organization')artwork=artwork.replaceAll('kr-x-gold-',`kr-x-gold-${++badgeSequence}-`);
    badge.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${artwork}</svg>`;
    return badge;
  }
  let socialPreview=null,hideTimer=0;
  const previewCache=new Map();
  const compactNumber=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format;
  function hideSocialPreview(){
    clearTimeout(hideTimer);const current=socialPreview;if(!current)return;socialPreview=null;current.abort.abort();current.observer.disconnect();current.anchor.setAttribute('aria-expanded','false');current.host.remove();
    for(const requestId of [current.requestId,current.mediaRequestId])if(requestId)try{
      Promise.resolve(KickRefined.api.runtime.sendMessage({type:'immersion:preview-cancel',requestId})).catch(()=>{});
    }catch{}
  }
  const deferHide=()=>{clearTimeout(hideTimer);hideTimer=setTimeout(hideSocialPreview,160);};
  function showSocialPreview(anchor,identity,point,cancelPending){
    hideSocialPreview();if(!anchor.isConnected)return;
    const isX=identity.label==='X',isInstagram=identity.label==='Instagram',isYouTube=identity.label==='YouTube';
    const compactAccount=isX||isInstagram||isYouTube,initials=identity.handle.slice(0,2).toUpperCase();
    const host=document.createElement('div');host.id='kr-social-preview';host.setAttribute('popover','manual');host.style.cssText='position:fixed;inset:auto;margin:0;padding:0;border:0;background:transparent;overflow:visible;z-index:2147483647';
    const shadow=host.attachShadow({mode:'open'}),style=document.createElement('style');style.textContent=`
:host{color-scheme:dark;font:11px/1.45 Inter,ui-sans-serif,system-ui,sans-serif;color:#e9e9f0}
*{box-sizing:border-box}[hidden]{display:none!important}
.card{width:min(320px,calc(100vw - 24px));max-height:min(480px,calc(100dvh - 24px));overflow:auto;border:1px solid #ffffff1b;border-radius:10px;background:#121218;box-shadow:0 8px 28px #0007;scrollbar-width:thin}
.card[data-provider=x]{--x-blue:#6dc2ff;--x-muted:#95a0ab;--x-rule:#2a2f36;background:#08090b;border-color:var(--x-rule);color:#f3f5f7}
.card[data-provider=instagram]{background:radial-gradient(ellipse at 15% 0%,#301928,#15121a 55%);border-color:#e4408b3b;color:#fff4fa}
.card:is([data-provider=x],[data-provider=instagram]){width:min(304px,calc(100vw - 24px));border-radius:16px;box-shadow:0 12px 34px #000a}
.card[data-provider=tiktok]{background:#111113;border-color:#ffffff24;border-radius:12px;color:#fafafa}
.card[data-provider=youtube]{background:#0f0f0f;border-color:#303030;border-radius:14px;color:#f1f1f1}
.card[data-provider=discord]{background:#15161f;border-color:#8b91ff38}
.cover{display:none;position:relative;overflow:hidden}.card[data-banner=true] .cover{display:block;height:64px}.cover>img{display:block;width:100%;height:100%;object-fit:cover}
.profile-body{padding:12px}.identity{position:relative;display:flex;align-items:center;gap:9px;min-width:0}.avatar{display:grid;place-items:center;width:40px;height:40px;flex:none;overflow:hidden;border-radius:50%;background:#262630;color:var(--social-color)}.avatar img{width:100%;height:100%;object-fit:cover}.avatar svg{width:21px;height:21px;fill:currentColor}
.card[data-banner=true] .profile-body{padding-top:0}.card[data-banner=true] .identity{margin-top:-13px}.card[data-banner=true] .avatar{width:46px;height:46px;border:3px solid #121218}.card[data-banner=true] .words,.card[data-banner=true] .platform{padding-top:12px}
.words{flex:1;min-width:0}.name{display:flex;align-items:center;gap:4px;font-size:13px;font-weight:650;line-height:1.3;overflow-wrap:anywhere}.handle{margin-top:2px;color:#89899d;font-size:10px;overflow-wrap:anywhere}.platform{display:flex;align-items:center;gap:4px;align-self:flex-start;flex:none;color:#9292a6;font-size:9px;white-space:nowrap}.platform svg{display:block;width:13px;height:13px;fill:var(--social-color)}
.card:is([data-provider=x],[data-provider=instagram]) .profile-body{padding:13px}
.card:is([data-provider=x],[data-provider=instagram]) .avatar{width:42px;height:42px;background:#17212b;color:#b7cbdc;font-size:13px;font-weight:700}
.card[data-provider=x][data-banner=true] .cover{height:46px}
.card[data-provider=x][data-banner=true] .profile-body{padding-top:8px}
.card[data-provider=x][data-banner=true] .identity{margin-top:0}
.card[data-provider=x][data-banner=true] .avatar{margin-top:-18px;align-self:flex-start;border:2px solid #08090b}
.card[data-provider=x][data-banner=true] .words{padding-top:0}
.card[data-provider=instagram] .avatar{width:47px;height:47px;padding:2px;background:linear-gradient(145deg,#a754fa 6%,#ea517e 47%,#ffb45b 88%);color:#fff;border-radius:50%}
.card[data-provider=instagram] .avatar img{border:2px solid #20151f;border-radius:50%}
.card:is([data-provider=x],[data-provider=instagram]) .avatar img{display:block}
.card:is([data-provider=x],[data-provider=instagram]) .name{display:block;overflow:hidden;font-size:14px;font-weight:750;letter-spacing:-.015em;text-overflow:ellipsis;white-space:nowrap}
.card:is([data-provider=x],[data-provider=instagram]) .handle{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.card[data-provider=x] .description{margin-top:9px;-webkit-line-clamp:2;color:#dce0e4;font-size:11px}
.card[data-provider=x] .stats{margin-top:8px;gap:4px 10px}
.card[data-provider=x] :is(.handle,.stat small,.details){color:var(--x-muted)}
.verified{display:inline-flex;flex:none;color:var(--social-color)}.verified svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:2}
.card[data-provider=x] .verified{margin-inline-start:3px;color:var(--x-blue);vertical-align:middle}
.card[data-provider=x] .verified svg{width:15px;height:15px;stroke:none}
.card[data-provider=instagram] .verified{margin-inline-start:3px;color:#79a5ff;vertical-align:middle}
.card[data-provider=tiktok] .identity{display:grid;justify-items:center;gap:6px;text-align:center}
.card[data-provider=tiktok] .avatar{width:51px;height:51px;background:#242427}
.card[data-provider=tiktok] .words{max-width:100%}
.card[data-provider=tiktok] .name{justify-content:center;font-size:15px;font-weight:750}
.card[data-provider=tiktok] .platform{position:absolute;top:0;right:0;color:#e5e5e5;padding:0}
.card[data-provider=tiktok] .description{text-align:center}
.card[data-provider=youtube][data-banner=true] .cover{height:50px}
.card[data-provider=youtube] .profile-body{padding:12px}
.card[data-provider=youtube] .identity{margin-top:0}
.card[data-provider=youtube] .avatar{width:42px;height:42px;border:0;background:#272727;color:#f1f1f1}
.card[data-provider=youtube] .words{padding-top:0}
.card[data-provider=youtube] .name{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;font-weight:750}
.description{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;margin:9px 0 0;color:#c4c4d2;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5}.description:empty,.details:empty,.stats:empty,.gallery:empty,.status:empty,.uploads-note:empty{display:none}
.stats{display:flex;flex-wrap:wrap;gap:7px 12px;margin-top:9px}.stat{display:inline-flex;align-items:baseline;gap:4px}.stat strong{color:#ededf5;font-size:11px;font-weight:650}.stat small{color:#8f8fa2;font-size:10px}.details{margin-top:7px;color:#85859a;font-size:10px}
.gallery{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin-top:10px}.gallery a{display:block;position:relative;aspect-ratio:1;margin:0;padding:0;overflow:hidden;border:1px solid #ffffff08;border-radius:6px;background:#22222b}.gallery img{display:block;width:100%;height:100%;object-fit:cover}
.card[data-provider=instagram] .gallery:not(:empty){padding-top:10px;border-top:1px solid #ffffff15;gap:5px}
.card[data-provider=instagram] .gallery a{border:1px solid #ffffff16;border-radius:7px}
.card[data-provider=instagram] .gallery a:hover{border-color:#f39ac6}
.gallery[data-format=portrait]{grid-template-columns:repeat(2,minmax(0,1fr));max-width:206px;gap:6px}.gallery[data-format=portrait] a{aspect-ratio:3/4}.gallery[data-format=landscape]{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.gallery[data-format=landscape] a{aspect-ratio:auto;background:none;border:0}
.post-thumbnail{position:relative;display:block;aspect-ratio:16/9;overflow:hidden;border-radius:6px;background:#22222b}.post-title{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin-top:4px;color:#b9bacb;font-size:10px;line-height:1.35}.post-play{position:absolute;right:4px;bottom:4px;display:grid;place-items:center;padding:2px 4px;border-radius:3px;background:#000b;color:#fff;font-size:9px}.post-play svg{width:11px;height:11px;fill:currentColor}
.card[data-provider=tiktok] .stats{justify-content:center;gap:10px}
.card[data-provider=tiktok] .stat{flex-direction:column;align-items:center;gap:1px;padding-inline:6px}
.card[data-provider=tiktok] .stat strong{font-size:13px}
.card[data-provider=tiktok] .gallery{margin-inline:auto;gap:3px}
.card[data-provider=tiktok] .gallery a{aspect-ratio:9/16;border:0;border-radius:3px}
.card[data-provider=tiktok] .post-play{inset:auto auto 4px 4px}
.card[data-provider=youtube] .gallery:not(:empty){padding-top:10px;border-top:1px solid #303030}
.card[data-provider=youtube] .post-thumbnail{border-radius:8px;background:#272727}
.card[data-provider=youtube] .post-title{color:#f1f1f1;font-weight:600}
.recent-posts{margin:10px -13px -13px;border-top:1px solid var(--x-rule)}
.recent-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-bottom:1px solid var(--x-rule)}
.recent-tabs button{position:relative;padding:7px 3px;border:0;background:transparent;color:var(--x-muted);font:inherit;font-size:10px;font-weight:650;cursor:pointer}
.recent-tabs button:hover,.recent-tabs button:focus-visible{background:#55b7ff0c;color:#f3f5f7}
.recent-tabs button:focus-visible{outline:1px solid var(--x-blue);outline-offset:-2px}
.recent-tabs button[aria-selected=true]{color:#f3f5f7}
.recent-tabs button[aria-selected=true]::after{position:absolute;inset:auto 24% 0;height:2px;border-radius:2px 2px 0 0;background:#1d9bf0;content:''}
.recent-posts ul{margin:0;padding:0;list-style:none}
.recent-empty{margin:0;padding:10px 13px;color:var(--x-muted);font-size:10px}
.recent-posts li+li{border-top:1px solid var(--x-rule)}
.recent-posts a{display:grid;grid-template-columns:24px minmax(0,1fr) auto;grid-template-areas:"avatar excerpt media" ". meta meta";align-items:start;gap:4px 8px;padding:8px 13px;color:inherit}
.recent-posts a:not(:has(>.recent-thumbnail:not([hidden]))){grid-template-columns:24px minmax(0,1fr);grid-template-areas:"avatar excerpt" ". meta"}
.recent-posts a:hover,.recent-posts a:focus-visible{background:#55b7ff0c;text-decoration:none}
.recent-posts a:focus-visible{outline-offset:-2px}
.recent-copy{grid-area:excerpt;min-width:0}
.recent-excerpt{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;line-height:1.4}
.recent-thumbnail{grid-area:media;width:38px;height:34px;border:1px solid var(--x-rule);border-radius:6px;object-fit:cover}
.recent-avatar{grid-area:avatar;display:grid;place-items:center;width:24px;height:24px;overflow:hidden;border-radius:50%;background:#17212b;color:#b7cbdc;font-size:8px;font-weight:750}
.recent-avatar img{width:100%;height:100%;object-fit:cover}
.recent-author{display:flex;align-items:center;gap:4px;margin-bottom:3px;font-size:10px;line-height:1.25;white-space:nowrap}
.recent-author-name,.recent-author-handle{overflow:hidden;text-overflow:ellipsis}
.recent-author-name{font-weight:750}.recent-author-handle{color:var(--x-muted);font-size:9px}
.card[data-provider=x] .recent-author .verified{margin:0}
.card[data-provider=x] .recent-author .verified svg{width:12px;height:12px}
.recent-posts[data-view=media] ul{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:8px 13px 10px}
.recent-posts[data-view=media] li{min-width:0;border:0}
.recent-posts[data-view=media] a{position:relative;display:block;padding:0;overflow:hidden;aspect-ratio:1;border:1px solid var(--x-rule);border-radius:6px;background:#18202a}
.recent-posts[data-view=media] a:hover{border-color:var(--x-blue)}
.recent-posts[data-view=media] img{display:block;width:100%;height:100%;object-fit:cover}
.recent-media-play{position:absolute;bottom:4px;right:4px;display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:#000c;color:#fff}
.recent-media-play svg{width:11px;height:11px;fill:currentColor}
.recent-meta,.recent-counts{display:flex;align-items:center;flex-wrap:wrap}
.recent-meta{grid-area:meta;gap:3px 8px;color:var(--x-muted);font-size:9px}
.recent-counts{gap:4px 12px}
.recent-count{display:inline-flex;align-items:center;gap:4px;font-variant-numeric:tabular-nums;white-space:nowrap}
.recent-count svg{width:12px;height:12px;fill:currentColor;flex:none}
.recent-count[data-kind=repost]:hover svg{color:#51c7a1}.recent-count[data-kind=like]:hover svg{color:#f187aa}
.recent-metric-label{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.recent-posts time{margin-inline-start:auto;white-space:nowrap}
a{color:var(--social-color);text-decoration:none}a:hover{text-decoration:underline}a:focus-visible,.retry:focus-visible{outline:2px solid var(--social-color);outline-offset:3px}.open{display:block;margin-top:10px;padding-top:8px;border-top:1px solid #ffffff0b;font-size:10px;font-weight:500}
.card:is([data-provider=x],[data-provider=instagram]) .open{display:inline-flex;align-items:center;gap:5px;flex:none;margin:0;padding:5px 9px;border:1px solid #e8edf2;border-radius:999px;background:#e8edf2;color:#11151a;font-size:10px;font-weight:750;white-space:nowrap}
.card[data-provider=x] .open:hover{background:#ced9e3;border-color:#ced9e3;text-decoration:none}
.card[data-provider=instagram] .open{border-color:#aa93fa45;background:#af98ff1a;color:#e1d5ff}
.card[data-provider=instagram] .open:hover{background:#af98ff33;text-decoration:none}
.card:is([data-provider=x],[data-provider=instagram]) .open svg{width:11px;height:11px;fill:currentColor}
.card[data-provider=tiktok] .open{display:flex;justify-content:center;padding:7px 10px;border:0;border-radius:4px;background:#cf2048;color:white;font-weight:700}
.card[data-provider=tiktok] .open:hover{background:#b51b3e;text-decoration:none}
.card[data-provider=youtube] .open{display:inline-flex;align-items:center;gap:5px;flex:none;margin:0;padding:6px 9px;border:0;border-radius:999px;background:#272727;color:#f1f1f1;font-weight:700;white-space:nowrap}
.card[data-provider=youtube] .open:hover{background:#3f3f3f;text-decoration:none}
.card[data-provider=youtube] .open svg{width:13px;height:13px;fill:#ff0033}
.card[data-provider=x] :is(a,.retry):focus-visible{outline-color:var(--x-blue)}
.status,.uploads-note{margin:9px 0 0;color:#8b8b9f;font-size:10px}.retry{margin-top:8px;padding:4px 8px;border:1px solid #ffffff18;border-radius:5px;background:#ffffff05;color:#c6c6d6;font:inherit;font-size:10px;cursor:pointer}.retry:disabled{opacity:.5}.card[aria-busy=true] .avatar{opacity:.5}
.tip{position:absolute;bottom:-4px;width:8px;height:8px;transform:rotate(45deg);background:#15151c;border-right:1px solid #ffffff1b;border-bottom:1px solid #ffffff1b;pointer-events:none}:host([data-placement=below]) .tip{top:-4px;bottom:auto;transform:rotate(225deg)}
.card[data-provider=x] ~ .tip{background:#08090b;border-color:#2a2f36}
.card[data-provider=instagram] ~ .tip{background:#15121a;border-color:#e4408b3b}
.card[data-provider=tiktok] ~ .tip{background:#111113;border-color:#ffffff24}
.card[data-provider=youtube] ~ .tip{background:#0f0f0f;border-color:#303030}
    `;
    const card=document.createElement('section');card.className='card';card.id='social-preview-card';card.dataset.provider=identity.label.toLowerCase();card.setAttribute('role','dialog');card.setAttribute('aria-label',`${identity.label} profile preview`);card.style.setProperty('--social-color',identity.color);
    const heading=document.createElement('div');heading.className='identity';const avatar=document.createElement('span');avatar.className='avatar';avatar.setAttribute('aria-hidden','true');const brand=socialIcon(identity);avatar.append(brand.cloneNode(true));
    const words=document.createElement('div');words.className='words';
    const name=document.createElement('div');name.className='name';name.textContent=identity.display;const handle=document.createElement('div');handle.className='handle';words.append(name,handle);heading.append(avatar,words);
    const description=document.createElement('p');description.className='description';
    const stats=document.createElement('div');stats.className='stats';
    const cover=document.createElement('div');cover.className='cover';
    const open=link(identity.href);open.className='open';
    if(compactAccount){
      avatar.textContent=initials;
      open.setAttribute('aria-label',isYouTube?'View full YouTube channel':`View full ${identity.label} profile`);
      open.append(brand,isYouTube?'View channel':isInstagram?'Profile':'View profile');heading.append(open);
    }else{
      const platform=document.createElement('div');platform.className='platform';platform.append(brand,identity.label);heading.append(platform);
      open.textContent=identity.label==='Discord'?'Open Discord community ↗':`View full ${identity.label} profile ↗`;
    }
    const gallery=document.createElement('div');gallery.className='gallery';gallery.setAttribute('aria-label','Recent posts');const details=document.createElement('div');details.className='details';
    const recent=document.createElement('section');recent.className='recent-posts';recent.hidden=true;
    const recentTabs=document.createElement('div');recentTabs.className='recent-tabs';recentTabs.setAttribute('role','tablist');recentTabs.setAttribute('aria-label','X activity');
    const recentPanel=document.createElement('div');recentPanel.id='kr-x-activity';recentPanel.setAttribute('role','tabpanel');
    const recentList=document.createElement('ul'),empty=document.createElement('p');empty.className='recent-empty';empty.hidden=true;
    recentPanel.append(recentList,empty);recent.append(recentTabs,recentPanel);
    const status=document.createElement('p');status.className='status';status.setAttribute('role','status');status.textContent='Loading profile…';const retry=document.createElement('button');retry.className='retry';retry.type='button';retry.textContent='Retry preview';retry.hidden=true;const uploads=document.createElement('p');uploads.className='uploads-note';
    const body=document.createElement('div');body.className='profile-body';body.append(heading,description,stats,details,gallery,uploads,status,retry,recent);if(!compactAccount)body.append(open);card.append(cover,body);card.setAttribute('aria-busy','true');const tip=document.createElement('span');tip.className='tip';tip.setAttribute('aria-hidden','true');shadow.append(style,card,tip);document.body.append(host);
    const abort=new AbortController(),observer=new MutationObserver(records=>{if(!anchor.isConnected||records.some(record=>record.type==='attributes')&&!anchor.getClientRects().length)hideSocialPreview();});const current=socialPreview={host,anchor,abort,observer,requestId:null,mediaRequestId:null};anchor.setAttribute('aria-expanded','true');observer.observe(anchor.getRootNode(),{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});observer.observe(document.documentElement,{childList:true,subtree:true});
    const position=()=>{
      if(socialPreview!==current)return;if(!anchor.isConnected){hideSocialPreview();return;}
      const source=anchor.getBoundingClientRect();if(source.bottom<=0||source.top>=innerHeight){hideSocialPreview();return;}
      const box=host.getBoundingClientRect(),cursor=point&&point.x>=source.left&&point.x<=source.right&&point.y>=source.top&&point.y<=source.bottom?point:null,x=cursor?.x??source.left+source.width/2,y=cursor?.y??source.top;
      const above=y-box.height-12,below=source.bottom+10,left=Math.max(12,Math.min(x-box.width/2,innerWidth-box.width-12));host.dataset.placement=above>=12?'above':'below';
      host.style.left=`${left}px`;host.style.top=`${above>=12?above:Math.max(12,Math.min(below,innerHeight-box.height-12))}px`;tip.style.left=`${Math.max(12,Math.min(x-left-4,box.width-20))}px`;
    };
    try{host.showPopover();}catch{}position();
    host.addEventListener('pointerenter',()=>clearTimeout(hideTimer),{signal:abort.signal});
    host.addEventListener('pointerleave',()=>{if(!shadow.activeElement?.matches('[role=tab]'))deferHide();},{signal:abort.signal});
    host.addEventListener('focusin',()=>clearTimeout(hideTimer),{signal:abort.signal});host.addEventListener('focusout',deferHide,{signal:abort.signal});
    window.addEventListener('scroll',position,{capture:true,passive:true,signal:abort.signal});window.addEventListener('resize',position,{passive:true,signal:abort.signal});window.addEventListener('blur',hideSocialPreview,{signal:abort.signal});window.addEventListener('popstate',hideSocialPreview,{signal:abort.signal});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();hideSocialPreview();anchor.focus({preventScroll:true});cancelPending();}},{capture:true,signal:abort.signal});
    document.addEventListener('pointerdown',event=>{if(!event.composedPath().includes(anchor)&&!event.composedPath().includes(host))hideSocialPreview();},{capture:true,signal:abort.signal});
    const tabButtons=new Map();
    let timeline=null,activeView='posts',profileData=null,mediaFailed=false;
    const renderMedia=()=>{
      const items=[...(profileData?.mediaFeed||[]),...(timeline?.media||[])].sort((a,b)=>b.publishedAt-a.publishedAt);
      const used=new Set();
      for(const item of items){
        if(recentList.childElementCount===6)break;
        const href=KickRefinedSocialData.post(item.href,'x'),src=KickRefinedSocialData.image(item.image,'x');
        if(!href||!src||used.has(src))continue;
        used.add(src);
        const row=document.createElement('li'),entry=link(href),picture=image(src);
        const kind=item.kind==='video'?'Video':'Photo';
        entry.setAttribute('aria-label',`${kind} from X${typeof item.title==='string'?' · '+item.title.slice(0,180):''}`);
        picture.addEventListener('error',()=>{
          if(row.parentElement!==recentList)return;
          row.remove();if(!recentList.childElementCount){empty.textContent='Media thumbnails could not be loaded.';empty.hidden=false;}position();
        },{once:true});
        entry.append(picture);
        if(kind==='Video'){
          const play=document.createElement('span');play.className='recent-media-play';play.setAttribute('aria-hidden','true');
          play.innerHTML=globalThis.KickRefinedEmbedUI?.playSVG||'▶';entry.append(play);
        }
        row.append(entry);recentList.append(row);
      }
    };
    const appendPostAuthor=(entry,copy,post)=>{
      const postAuthor=typeof post.author==='string'?{handle:post.author}:post.author;
      const account=activeView==='posts'&&profileData?{
        handle:profileData.handle||postAuthor?.handle,name:profileData.author||postAuthor?.name,
        avatar:profileData.avatar||postAuthor?.avatar,verified:profileData.verified??postAuthor?.verified,
        verificationType:profileData.verificationType||postAuthor?.verificationType
      }:postAuthor;
      if(!account?.handle)return;
      const avatar=document.createElement('span');avatar.className='recent-avatar';avatar.setAttribute('aria-hidden','true');
      const initial=account.handle.slice(0,2).toUpperCase(),picture=image(KickRefinedSocialData.image(account.avatar,'x'));
      if(picture){
        picture.addEventListener('error',()=>{avatar.textContent=initial;},{once:true});avatar.append(picture);
      }else avatar.textContent=initial;
      const author=document.createElement('span');author.className='recent-author';
      const name=document.createElement('span');name.className='recent-author-name';name.textContent=account.name||account.handle;
      const handle=document.createElement('span');handle.className='recent-author-handle';handle.textContent='@'+account.handle;
      author.append(name);if(account.verified)author.append(verifiedBadge(account.verificationType,true));author.append(handle);
      entry.append(avatar);copy.append(author);
    };
    const renderRecent=()=>{
      const selected=tabButtons.get(activeView);
      const focusedMedia=activeView==='media'&&recent.dataset.view==='media'&&recentList.contains(shadow.activeElement)
        ?shadow.activeElement.querySelector('img')?.src:null;
      recent.dataset.view=activeView;
      recentPanel.setAttribute('aria-labelledby',selected.id);
      for(const [key,button] of tabButtons){
        button.setAttribute('aria-selected',String(activeView===key));
        button.tabIndex=activeView===key?0:-1;
      }
      recentList.replaceChildren();
      if(activeView==='media')renderMedia();
      else for(const post of (timeline?.[activeView]||[]).slice(0,3)){
        const href=KickRefinedSocialData.post(post.href,'x');
        if(!href||typeof post.title!=='string'||!post.title.trim())continue;
        const row=document.createElement('li'),entry=link(href),copy=document.createElement('div');copy.className='recent-copy';
        appendPostAuthor(entry,copy,post);
        const excerpt=document.createElement('span');excerpt.className='recent-excerpt';excerpt.textContent=post.title;copy.append(excerpt);entry.append(copy);
        const meta=document.createElement('div');meta.className='recent-meta';
        const counts=document.createElement('span');counts.className='recent-counts';
        for(const [key,kind] of [['reposts','repost'],['likes','like'],['views','views']]){
          const count=post[key];
          if(!Number.isSafeInteger(count)||count<0)continue;
          const stat=document.createElement('span');stat.className='recent-count';stat.dataset.kind=kind;
          const noun=count===1?key.slice(0,-1):key;
          stat.title=`${count.toLocaleString('en-US')} ${noun}`;
          const icon=globalThis.KickRefinedEmbedUI?.svg(kind);
          if(icon)stat.innerHTML=icon;
          const label=document.createElement('span');label.textContent=' '+noun;
          if(icon)label.className='recent-metric-label';
          stat.append(compactNumber(count),label);counts.append(stat);
        }
        if(counts.childElementCount)meta.append(counts);
        const published=new Date(post.publishedAt);
        if(post.publishedAt>0&&Number.isFinite(published.getTime())){
          const date=document.createElement('time');date.dateTime=published.toISOString();
          date.textContent=published.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});meta.append(date);
        }
        const preview=image(KickRefinedSocialData.image(post.image,'x'));
        if(preview){preview.className='recent-thumbnail';entry.append(preview);}
        if(meta.childElementCount)entry.append(meta);
        row.append(entry);recentList.append(row);
      }
      empty.hidden=!!recentList.children.length;
      if(!empty.hidden)empty.textContent=activeView==='media'?
        current.mediaRequestId?'Loading media…':mediaFailed&&!timeline?'Media preview is unavailable.':'No recent media found.':
        !timeline?'Recent activity is unavailable.':activeView==='posts'?'No recent posts.':'No reposts in this recent preview.';
      recent.hidden=false;
      position();
      if(focusedMedia){
        const previous=[...recentList.querySelectorAll('a')].find(entry=>entry.querySelector('img')?.src===focusedMedia);
        (previous||selected).focus({preventScroll:true});
      }
    };
    if(isX){
      const views=[['posts','Posts'],['media','Media'],['reposts','Reposts']];
      for(const [key,label] of views){
        const button=document.createElement('button');button.type='button';button.id='kr-x-tab-'+key;button.textContent=label;
        button.setAttribute('role','tab');button.setAttribute('aria-controls',recentPanel.id);
        button.addEventListener('click',()=>{button.focus({preventScroll:true});selectView(key);},{signal:abort.signal});
        tabButtons.set(key,button);recentTabs.append(button);
      }
      recentTabs.addEventListener('keydown',event=>{
        const index=views.findIndex(([key])=>key===activeView);
        const next={ArrowLeft:(index+2)%3,ArrowRight:(index+1)%3,Home:0,End:2}[event.key];
        if(next===undefined)return;
        event.preventDefault();selectView(views[next][0]);tabButtons.get(activeView).focus();
      },{signal:abort.signal});
    }
    const showTimeline=value=>{timeline=value;renderRecent();};
    const requestRecent=(data,view='posts')=>{
      if(!globalThis.KickRefined?.api?.runtime?.sendMessage)return;
      const mediaRequest=view==='media',slot=mediaRequest?'mediaRequestId':'requestId';
      const requestId=current[slot]=crypto.randomUUID();
      const finish=result=>{
        current[slot]=null;
        if(socialPreview!==current||profileData!==data)return;
        const ok=result?.ok&&result.item?.provider==='x'&&result.item?.id===data.id;
        if(mediaRequest){
          mediaFailed=!ok||!Array.isArray(result.item?.timeline?.media);
          if(!mediaFailed)data.mediaFeed=result.item.timeline.media;
          if(activeView==='media')renderRecent();
          return;
        }
        if(!ok||!Array.isArray(result.item.posts)){showTimeline(null);return;}
        data.timeline=result.item.timeline||{posts:result.item.posts,media:result.item.posts.filter(post=>post.image),reposts:[]};
        showTimeline(data.timeline);
      };
      Promise.resolve().then(()=>KickRefined.api.runtime.sendMessage({type:'immersion:x-profile-posts',href:data.href,requestId,view})).then(finish,()=>finish(null));
    };
    const selectView=view=>{
      activeView=view;
      if(view==='media'&&profileData&&!profileData.mediaFeed&&!mediaFailed&&!current.mediaRequestId)requestRecent(profileData,'media');
      renderRecent();
    };
    const render=(data,loadPosts=true)=>{
      if(socialPreview!==current)return;card.setAttribute('aria-busy','false');status.textContent='';retry.hidden=true;name.textContent=data.author||identity.display;
      profileData=data;
      const banner=KickRefinedSocialData.image(data.banner,data.provider);
      card.dataset.banner=String(!!banner);gallery.dataset.format=data.provider==='youtube'?'landscape':data.provider==='tiktok'?'portrait':'square';uploads.textContent=data.postsEmpty?'No public videos on this profile.':'';
      if(data.verified)name.append(verifiedBadge(data.verificationType,isX));
      handle.textContent=data.provider==='discord'?identity.display:data.handle?`@${data.handle}`:'';description.textContent=typeof data.description==='string'?data.description.slice(0,3000):'';details.textContent=typeof data.location==='string'?data.location:'';
      for(const [value,parent]of [[data.avatar,avatar],[banner,cover]]){const safe=globalThis.KickRefinedSocialData?.image(value,data.provider);if(!safe)continue;const picture=image(safe);if(!picture)continue;picture.addEventListener('load',position,{once:true});if(parent===avatar){if(compactAccount)picture.addEventListener('error',()=>{if(picture.parentElement===avatar)avatar.textContent=initials;},{once:true});avatar.replaceChildren(picture);}else{picture.addEventListener('error',()=>{card.dataset.banner='false';position();},{once:true});cover.querySelector('img')?.remove();cover.prepend(picture);}}
      stats.replaceChildren();for(const key of ['followers','following','posts','videos','likes','members','online']){const count=data.stats?.[key];if(!Number.isSafeInteger(count)||count<0)continue;const item=document.createElement('span');item.className='stat';item.title=`${count.toLocaleString('en-US')} ${key}`;const value=document.createElement('strong');value.textContent=compactNumber(count);const label=document.createElement('small');label.textContent=key;item.append(value,label);stats.append(item);}
      gallery.replaceChildren();for(const post of Array.isArray(data.posts)?data.posts.slice(0,['tiktok','youtube'].includes(data.provider)?2:6):[]){const href=KickRefinedSocialData.post(post.href,data.provider),src=KickRefinedSocialData.image(post.image,data.provider);if(!href||!src)continue;const anchor=link(href),picture=image(src,typeof post.title==='string'?post.title.slice(0,300):'Recent post');if(!picture)continue;anchor.setAttribute('aria-label',picture.alt);picture.addEventListener('error',()=>{anchor.remove();position();},{once:true});
        const video=['youtube','tiktok'].includes(data.provider),thumbnail=data.provider==='youtube'?document.createElement('span'):anchor;if(thumbnail!==anchor){thumbnail.className='post-thumbnail';anchor.append(thumbnail);}thumbnail.append(picture);
        if(video){const play=document.createElement('span');play.className='post-play';play.setAttribute('aria-hidden','true');if(typeof post.duration==='string'&&post.duration)play.textContent=post.duration;else play.innerHTML='<svg viewBox="0 0 24 24"><path d="m8 5 11 7-11 7Z"/></svg>';thumbnail.append(play);}
        if(data.provider==='youtube'){const title=document.createElement('span');title.className='post-title';title.textContent=picture.alt;anchor.append(title);}gallery.append(anchor);
      }
      if(isX&&!data.protected){
        if(data.timeline)showTimeline(data.timeline);
        else if(data.recentPosts)showTimeline({posts:data.recentPosts,media:data.recentPosts.filter(post=>post.image),reposts:[]});
        else if(data.stats?.posts===0)showTimeline({});
        else if(loadPosts)requestRecent(data);
      }
      position();
    };
    const item=globalThis.KickRefinedSocialData?.parse(identity.href),cached=previewCache.get(item?.key);
    if(cached&&Date.now()-cached.time<600000){render(cached.data);return;}
    const unavailable=result=>{
      if(socialPreview!==current)return;
      card.setAttribute('aria-busy','false');retry.disabled=false;retry.hidden=false;
      if(item?.provider==='discord'&&result?.reason==='invite-not-found'){
        status.textContent='Discord couldn’t find this invite. The link may have expired.';
        open.textContent='View Discord invite ↗';
        retry.hidden=true;
      }else if(item?.provider==='x'&&result?.reason!=='profile-restricted'&&cached&&Date.now()-cached.time<3600000){
        render(cached.data,false);
        status.textContent='Showing the last loaded profile. The X preview is temporarily unavailable.';
        retry.hidden=false;
      }else status.textContent='This public profile could not be loaded. Try again or view the full profile.';
      position();
    };
    const request=(again=false)=>{
      if(!item||!globalThis.KickRefined?.api?.runtime?.sendMessage){unavailable();retry.hidden=true;return;}
      card.setAttribute('aria-busy','true');status.textContent='Loading profile…';retry.disabled=true;const requestId=current.requestId=crypto.randomUUID();
      Promise.resolve().then(()=>KickRefined.api.runtime.sendMessage({type:'immersion:social-profile',href:item.href,requestId,retry:again})).then(result=>{current.requestId=null;if(socialPreview!==current)return;if(!result?.ok||result.item?.provider!==item.provider||result.item?.id!==item.id){unavailable(result);return;}previewCache.set(item.key,{data:result.item,time:Date.now()});while(previewCache.size>30)previewCache.delete(previewCache.keys().next().value);render(result.item);}).catch(()=>{current.requestId=null;unavailable();});
    };
    retry.addEventListener('click',()=>request(true),{signal:abort.signal});request();
  }
  globalThis.KickRefinedProfilePreview=Object.freeze({
    show:showSocialPreview,deferHide,cancelHide:()=>clearTimeout(hideTimer),
    get current(){return socialPreview;}
  });
})();
