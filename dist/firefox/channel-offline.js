/* Reversible styling for offline profiles and their native category links. */
(() => {
  const categorySelector='[data-testid="category-card-root"]';
  const channelArt='img[src*="/banner_image/"]';
  const defaultArt='img[src*="/default-channel-banners/"]';
  const offlineArt='img[src*="/offline_banner/"]';
  const bannerArt=`${channelArt},${defaultArt},${offlineArt}`;
  const text=node=>node?.textContent.replace(/\s+/g,' ').trim().toLowerCase()||'';
  function banners(main,slug,title,header,confirmedOffline){
    const found=new Set();
    const labels=new Set([`${slug} is offline`,`${title.toLowerCase()} is offline`]);
    for(const label of main.querySelectorAll('p,h1,h2,h3,[data-testid*="offline"]')){
      if(!labels.has(text(label))||label.closest('aside,#channel-chatroom,[data-index]'))continue;
      const copy=label.parentElement;
      for(let node=copy?.parentElement;node&&node!==main&&!node.contains(header);node=node.parentElement){
        if(node.querySelector(`${categorySelector},#channel-chatroom`))break;
        if(node.querySelector(bannerArt)||node.matches('[data-testid*="offline-banner"]')){found.add(node);break;}
      }
    }
    // Kick's compact mobile banner has no status text, only a decorative strip.
    if(confirmedOffline||found.size)for(const image of main.querySelectorAll(bannerArt)){
      if([...found].some(node=>node.contains(image)))continue;
      for(let node=image.parentElement;node&&node!==main&&!node.contains(header);node=node.parentElement){
        if(node.querySelector(`${categorySelector},#channel-chatroom`))break;
        const height=parseFloat(node.style.height);
        if(node.classList.contains('relative')&&height>0&&height<=80){found.add(node);break;}
      }
    }
    return found;
  }
  function bannerSource(found){
    // The visible channel strip and the offline player placeholder are separate images.
    for(const selector of [channelArt,defaultArt,offlineArt,'img[src],img[srcset]']){
      for(const banner of found){
        const image=banner.querySelector(selector);
        // currentSrc may still refer to the previous banner until the new image loads.
        const url = image?.srcset || image?.closest?.('picture')
          ? image.currentSrc || image.src
          : image?.src || image?.currentSrc;
        if(url)return url;
      }
    }
    return '';
  }
  function create(){
    const saved=new Map();
    let bannerImage='';
    function restore(node,name,value){if(value===null)node.removeAttribute(name);else node.setAttribute(name,value);}
    function reconcile(wanted){
      for(const [node,attributes]of saved){
        for(const [name,value]of attributes)if(!wanted.get(node)?.has(name)){restore(node,name,value);attributes.delete(name);}
        if(!attributes.size)saved.delete(node);
      }
      for(const [node,attributes]of wanted){
        if(!saved.has(node))saved.set(node,new Map());
        for(const [name,value]of attributes){if(!saved.get(node).has(name))saved.get(node).set(name,node.getAttribute(name));if(node.getAttribute(name)!==value)node.setAttribute(name,value);}
      }
    }
    function clear(){bannerImage='';reconcile(new Map());}
    function refresh({main,slug,title=slug,header,live,nativeLive}={}){
      if(!main||!slug||nativeLive==='live'){clear();return false;}
      const found=banners(main,slug,title,header,live==='offline');
      if(!found.size&&live!=='offline'){clear();return false;}
      bannerImage=bannerSource(found);
      globalThis.KickRefinedDiscovery?.loadStyle();
      const wanted=new Map();
      const mark=(node,name,value='')=>{if(!node)return;if(!wanted.has(node))wanted.set(node,new Map());wanted.get(node).set(name,value);};
      mark(main,'data-kr-channel-offline');
      for(const banner of found)mark(banner,'data-kr-offline-banner');
      for(const heading of main.querySelectorAll('h2,h3')){
        if(!/^recently streamed categories$/i.test(text(heading)))continue;
        let section=heading.parentElement;
        while(section&&section!==main&&!section.querySelector(categorySelector))section=section.parentElement;
        if(!section||section===main||section.contains(header))continue;
        mark(section,'data-kr-offline-categories');mark(heading,'data-kr-offline-section-title');
        for(const card of section.querySelectorAll(categorySelector)){
          mark(card,'data-kr-discovery-category');mark(card.parentElement,'data-kr-discovery-grid','categories');mark(card.parentElement,'data-kr-offline-grid');
          const dot=card.querySelector('[data-testid="live-status-dot"]');
          if(dot?.parentElement.querySelector('span[title]'))mark(dot.parentElement,'data-kr-offline-viewers');
        }
      }
      reconcile(wanted);return true;
    }
    return {refresh,clear,destroy:clear,get bannerImage(){return bannerImage;}};
  }
  globalThis.KickRefinedOffline=Object.freeze({create});
})();
