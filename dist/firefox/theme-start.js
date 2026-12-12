/* Apply saved theme preferences before the heavier DOM enhancements initialize. */
(() => {
  if(window!==window.top&&window.name!=='kick-refined-chat'&&!/^\/popout\/[^/]+\/chat\/?$/.test(location.pathname))return;
  const api=globalThis.browser||globalThis.chrome;if(!api?.storage?.local)return;
  const pending=Promise.resolve().then(()=>api.storage.local.get('settings')).catch(()=>({}));
  globalThis.KickRefinedThemeSettings=pending;
  const channelPath=window===window.top&&/^\/[a-z0-9_]{1,40}(?:\/(?:about|videos|clips|schedule))?\/?$/i.test(location.pathname);
  let revealTimer,channelTimer;
  function prepare(root){
    root.dataset.krThemePending='true';
    // Release the page if extension storage stalls.
    revealTimer=setTimeout(()=>{delete root.dataset.krThemePending;},250);
    if(channelPath){
      root.dataset.krChannelPending='true';
      // A slow or unsupported channel must remain usable if the header never mounts.
      channelTimer=setTimeout(()=>{delete root.dataset.krChannelPending;},2500);
    }
    return root;
  }
  const rootReady=document.documentElement?Promise.resolve(prepare(document.documentElement)):new Promise(resolve=>{
    const observer=new MutationObserver(()=>{if(document.documentElement){observer.disconnect();resolve(prepare(document.documentElement));}});
    observer.observe(document,{childList:true});
  });
  Promise.all([pending,rootReady]).then(([saved,root])=>{
    const settings=saved?.settings||{};
    for(const [key,attribute,fallback]of [['enabled','krEnabled',true],['performance','krPerformance',false],['fastChat','krFastChat',false],['compact','krCompact',false],['hideRecommended','krHideRecommended',false],['textOnly','krTextOnly',false]])root.dataset[attribute]=String(typeof settings[key]==='boolean'?settings[key]:fallback);
    root.dataset.krAccent=['mint','violet','blue','neutral'].includes(settings.accent)?settings.accent:'mint';
    for(const [key,property,min,max,fallback]of [['chatWidth','--kr-chat-width',280,440,340],['fontSize','--kr-font-size',12,18,14]])root.style.setProperty(property,`${Number.isFinite(settings[key])?Math.min(max,Math.max(min,Math.round(settings[key]))):fallback}px`);
    if(channelPath&&settings.enabled===false){clearTimeout(channelTimer);delete root.dataset.krChannelPending;}
    clearTimeout(revealTimer);
    delete root.dataset.krThemePending;
  });
})();
