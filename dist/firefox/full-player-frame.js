/* Isolate a complete Kick channel player without moving React-owned nodes.
 * This runs only in an explicitly named, same-site Immersion player frame. */
(() => {
  const match=window.name.match(/^kick-refined-full:([a-z0-9_]{1,40})$/);
  if(window===window.top||!match||!['kick.com','www.kick.com'].includes(location.hostname)||location.pathname.replace(/\/$/,'').toLowerCase()!==`/${match[1]}`)return;
  const dialogs='dialog,[role="dialog"],[role="alertdialog"]';
  const panel=':is(dialog[open],[role="dialog"],[role="alertdialog"]):not(:where(#clip-creator-dialog,#clip-creator-dialog *,[data-kr-player-settings]))';
  const confirmation='html[data-kr-full-player] [role="alertdialog"].z-alert-dialog[data-nosnippet]';
  const carousel='section[aria-roledescription]';
  const rewards=`html[data-kr-full-player] ${panel}:has(${carousel} > [data-carousel-slide])`;
  const rewardsHeader=`${rewards} > div:has(> h2)`;
  const rewardsBody=`${rewards} > div:has(${carousel} > [data-carousel-slide])`;
  const portal=`${dialogs},[data-modal-window].z-alert-dialog,[role="menu"],[role="listbox"],[role="tooltip"],[data-radix-popper-content-wrapper],[data-radix-portal],[data-floating-ui-portal]`;
  const player=':is(#injected-channel-player,#video-player,video)';
  const ignored='script,style,link,meta';
  const style=document.createElement('style');
  style.textContent=`
    html[data-kr-full-player],html[data-kr-full-player] body{width:100%!important;height:100%!important;min-height:0!important;margin:0!important;padding:0!important;overflow:hidden!important;background:#09090b!important}
    html[data-kr-full-player]:not(:has([data-kr-full-player-root])) body{visibility:hidden!important}
    html[data-kr-full-player] #channel-chatroom{display:none!important}
    html[data-kr-full-player] :is([data-page-background],canvas[class*="--ambient-"]){display:none!important}
    html[data-kr-full-player] [data-kr-full-hidden]{display:none!important}
    html[data-kr-full-player] [data-kr-full-shell]{position:static!important;transform:none!important;contain:none!important;overflow:visible!important;min-width:0!important;min-height:0!important;max-height:none!important}
    html[data-kr-full-player] [data-kr-full-player-root]{border-radius:0!important;display:block!important;position:fixed!important;inset:0!important;width:100vw!important;height:100dvh!important;min-height:0!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;aspect-ratio:auto!important;overflow:clip!important;z-index:1!important}
    html[data-kr-full-player] [data-kr-full-video-shell]{width:100%!important;height:100%!important;min-height:0!important;max-height:none!important;aspect-ratio:auto!important}
    html[data-kr-full-player] [data-kr-full-player-root] video{width:100%!important;height:100%!important;object-fit:contain!important}
    /* The iframe's layout viewport stays fixed as Immersion resizes the player tile. */
    html[data-kr-full-player] ${panel}{
      position:fixed!important;inset:50% auto auto 50%!important;margin:0!important;
      transform:none!important;translate:-50% -50%!important;scale:var(--kr-player-inverse,1)!important;transform-origin:center!important;
      box-sizing:border-box!important;width:max-content!important;min-width:0!important;
      max-width:min(26rem,calc(88dvw * var(--kr-player-scale,1)))!important;
      height:auto!important;min-height:0!important;max-height:calc(82dvh * var(--kr-player-scale,1))!important;
      overflow:auto!important;overscroll-behavior:contain;border-radius:10px!important;
    }
    html[data-kr-full-player] ${panel}::backdrop,
    html[data-kr-full-player] :is([data-vaul-overlay],[data-dialog-overlay],[class~="fixed"][class~="inset-0"]):has(+ ${panel}){
      background:#09090b30!important;backdrop-filter:none!important;
    }
    ${confirmation}{
      width:min(320px,calc(88dvw * var(--kr-player-scale,1)))!important;
      max-height:calc(90dvh * var(--kr-player-scale,1))!important;overflow:hidden!important;
    }
    ${rewards}{
      /* Measure the dialog in the tile's painted pixels, like the player controls. */
      width:min(352px,calc(82dvw * var(--kr-player-scale,1)))!important;
      max-height:min(400px,calc(82dvh * var(--kr-player-scale,1)))!important;
      display:flex!important;flex-direction:column!important;gap:0!important;padding:0!important;overflow:hidden!important;
      background:#141418!important;color:#eaeaf1;border:1px solid #ffffff18;box-shadow:0 10px 32px #0008;
      container:kr-rewards / inline-size;
    }
    ${rewardsHeader}{
      display:flex!important;flex:none;align-items:center;gap:6px!important;margin:0!important;padding:4px 7px!important;
      background:#18181e!important;border-bottom:1px solid #ffffff14!important;text-align:start!important;
    }
    ${rewardsHeader} > div:has(> svg){display:grid;place-items:center;flex:none;width:20px!important;height:20px!important}
    ${rewardsHeader} > :is(button,div) svg{width:14px!important;height:14px!important}
    ${rewardsHeader} > h2{
      flex:1;min-width:0;margin:0!important;color:inherit!important;
      font:600 clamp(12px,5.2cqw,17px)/1.25 system-ui,sans-serif!important;overflow-wrap:anywhere;
    }
    ${rewardsHeader} > button{
      box-sizing:border-box;flex:none;width:24px!important;height:24px!important;min-width:24px!important;min-height:24px!important;padding:4px!important;
      border:1px solid #ffffff14!important;border-radius:6px!important;background:#ffffff05!important;color:inherit!important;
    }
    ${rewardsHeader} > button:hover{background:#ffffff12!important}
    ${rewardsBody}{
      flex:1 1 auto!important;min-height:0!important;margin:0!important;padding:6px 0!important;
      overflow-x:hidden!important;overflow-y:auto!important;overscroll-behavior:contain;scrollbar-width:thin;
    }
    ${rewardsBody} > div{flex:none!important;gap:6px!important}
    ${rewardsBody} > div > .px-4{padding-inline:8px!important}
    ${rewardsBody} ${carousel}{gap:6px!important;scroll-padding-inline:8px!important}
    ${rewardsBody} ${carousel} > [data-carousel-slide]{width:calc(100% - 16px)!important;max-width:none!important}
    ${rewardsBody} ${carousel} > [data-carousel-slide]:first-child{margin-inline-start:8px!important}
    ${rewardsBody} ${carousel} > [data-carousel-slide]:last-child{margin-inline-end:8px!important}
    ${rewardsBody} [data-carousel-slide] > section{gap:6px!important;padding:clamp(5px,3cqw,10px)!important}
    ${rewardsBody} [data-carousel-slide] h3{font-size:clamp(11px,5cqw,15px)!important;line-height:1.3!important}
    ${rewardsBody} p{font-size:clamp(10px,4cqw,12px)!important;line-height:1.35!important}
    ${rewardsBody} [data-carousel-slide] > section > [class*="aspect-"]{
      width:min(100%,clamp(60px,calc(50dvh * var(--kr-player-scale,1)),170px))!important;align-self:center;
    }
    ${rewardsBody} ${carousel} ~ button[aria-keyshortcuts]{
      inset-block:6px auto!important;z-index:2;width:22px!important;height:24px!important;padding:0!important;
      border:1px solid #ffffff14!important;border-radius:6px!important;background:#1c1c23!important;
    }
    ${rewardsBody} ${carousel} ~ button[aria-keyshortcuts] svg{width:14px!important;height:14px!important}
    ${rewardsBody} [data-slot="button"]{min-height:26px!important;font-size:12px!important}
    @container kr-rewards (max-width:190px){
      ${rewardsHeader}{gap:4px!important;padding-inline:5px!important}
      ${rewardsHeader} > h2{font-size:11px!important}
      ${rewardsHeader} > div:has(> svg){display:none!important}
    }
  `;
  let timer=0,current=null,anchor=null,branches=new Map();
  const hidden=new Set(),videoShells=new Set();
  function mark(node,key,set){if(!node.hasAttribute(key))node.setAttribute(key,'');set.add(node);}
  function matchesWithin(node,selector){return node.nodeType===1&&(node.matches(selector)||node.firstElementChild&&node.querySelector(selector));}
  function reconcile(previous,next,key){
    for(const node of previous)if(!next.has(node))node.removeAttribute(key);
    previous.clear();for(const node of next)previous.add(node);
  }
  function hideSibling(node){
    if(!node.matches(ignored)&&!matchesWithin(node,portal))mark(node,'data-kr-full-hidden',hidden);
    else if(hidden.delete(node))node.removeAttribute('data-kr-full-hidden');
  }
  function syncVideoShells(){
    const next=new Set();
    for(const video of current?.querySelectorAll('video')||[]){
      if(video.closest(`#clip-creator-dialog,${dialogs}`))continue;
      for(let node=video.parentElement;node&&node!==current;node=node.parentElement)mark(node,'data-kr-full-video-shell',next);
    }
    reconcile(videoShells,next,'data-kr-full-video-shell');
  }
  function syncBranches(next){
    for(const parent of branches.keys())if(!next.has(parent))parent.removeAttribute('data-kr-full-shell');
    branches=next;
    for(const [parent,branch] of branches){
      if(parent!==document.documentElement&&parent!==document.body&&!parent.hasAttribute('data-kr-full-shell'))parent.setAttribute('data-kr-full-shell','');
      for(const sibling of parent.children)if(sibling!==branch)hideSibling(sibling);
    }
    for(const node of hidden)if(!branches.has(node.parentElement)||branches.get(node.parentElement)===node){
      node.removeAttribute('data-kr-full-hidden');hidden.delete(node);
    }
  }
  function scan(){
    timer=0;
    if(!document.documentElement)return;
    if(!style.isConnected)(document.head||document.documentElement).append(style);
    const candidate=[...document.querySelectorAll('#injected-channel-player,#video-player,[class~="group/frame"]:has(video),main video')].find(node=>node.closest('main')&&!node.closest(`#clip-creator-dialog,${dialogs}`));
    if(!candidate)return;
    if(!candidate.dispatchEvent(new Event('kick-refined:surface-ready',{bubbles:true,cancelable:true}))){timer=setTimeout(scan,100);return;}
    const main=candidate.closest('main');let root=candidate;
    // The current frame sits inside display:contents wrappers, which cannot
    // own viewport dimensions. Isolate the frame itself when it is available.
    if(!root.matches('[class~="group/frame"]'))while(root.parentElement&&root.parentElement!==main)root=root.parentElement;
    if(root===main||root===document.body)return;
    const next=new Map();
    for(let branch=root;branch.parentElement&&branch!==document.body;branch=branch.parentElement)next.set(branch.parentElement,branch);
    if(current!==root){current?.removeAttribute('data-kr-full-player-root');current=root;}
    anchor=candidate;
    syncBranches(next);syncVideoShells();
    if(!root.hasAttribute('data-kr-full-player-root'))root.setAttribute('data-kr-full-player-root','');
  }
  let unsubscribe=()=>{};
  function changed(records){
    let rescan=false,videoChanged=false;
    const siblings=new Set();
    for(const record of records){
      if(record.type==='attributes')continue;
      const target=record.target.nodeType===1?record.target:record.target.parentElement;
      if(!current?.isConnected||!anchor?.isConnected||!style.isConnected){rescan=true;break;}
      if(branches.has(target)){
        const branch=branches.get(target);
        if(branch.parentElement!==target||[...record.removedNodes].includes(branch)){rescan=true;break;}
        for(const node of record.removedNodes)if(hidden.delete(node))node.removeAttribute('data-kr-full-hidden');
        for(const node of record.addedNodes){
          if(node.nodeType!==1||node.parentElement!==target||node===branch)continue;
          if(matchesWithin(node,'main')||node.closest('main')&&matchesWithin(node,player))rescan=true;
          siblings.add(node);
        }
        continue;
      }
      if(current.contains(target)){
        for(const nodes of [record.addedNodes,record.removedNodes])for(const node of nodes){
          if(matchesWithin(node,'#injected-channel-player,#video-player'))rescan=true;
          if(matchesWithin(node,'video'))videoChanged=true;
        }
        continue;
      }
      for(let node=target;node?.parentElement;node=node.parentElement){
        if(!branches.has(node.parentElement))continue;
        if([...record.addedNodes,...record.removedNodes].some(child=>matchesWithin(child,portal)))siblings.add(node);
        if([...record.addedNodes].some(child=>matchesWithin(child,'main')||node.closest('main')&&matchesWithin(child,player)))rescan=true;
        break;
      }
    }
    if(rescan){if(!timer)timer=setTimeout(scan,40);return;}
    for(const node of siblings)if(branches.has(node.parentElement)&&branches.get(node.parentElement)!==node)hideSibling(node);
    if(videoChanged)syncVideoShells();
  }
  function init(){
    document.documentElement.setAttribute('data-kr-full-player','');
    (document.head||document.documentElement).append(style);
    scan();unsubscribe=KickRefinedPlayerDOM.subscribe(changed);
  }
  if(document.documentElement)init();else document.addEventListener('DOMContentLoaded',init,{once:true});
  window.addEventListener('pagehide',event=>{if(!event.persisted){unsubscribe();clearTimeout(timer);}});
})();
