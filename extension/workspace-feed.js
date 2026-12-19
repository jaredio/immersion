/* Opt-in, read-only chat. Only watch same-origin Kick popouts while this feed is visible. */
(() => {
  const colors=['#b0ff8c','#91caff','#ffb47e','#d6afff','#ff97b7','#78e3d7'];
  function create(mount,parent){
    const scope=parent.child(),feeds=new Map();
    const pane=document.createElement('section');pane.className='studio-feed';pane.setAttribute('aria-label','Combined chat');
    const bar=document.createElement('nav');bar.setAttribute('aria-label','Filter messages');
    const list=document.createElement('div');list.className='studio-messages';list.setAttribute('role','log');
    const status=document.createElement('small');status.textContent='Waiting for chat…';
    pane.append(bar,list,status);mount.append(pane);scope.defer(()=>pane.remove());
    let filter='',signature='';
    function show(key){
      filter=key;
      for(const b of bar.children){
        b.setAttribute('aria-pressed',String(b.dataset.key===key));
        if(!key||key===b.dataset.key)delete b.dataset.unread;
      }
      for(const row of list.children)row.hidden=!!key&&row.dataset.key!==key;
      list.scrollTop=list.scrollHeight;
    }
    function tab(key,image,color){
      const b=document.createElement('button');b.dataset.key=key;b.title=key||'All streams';b.setAttribute('aria-label',b.title);
      b.style.setProperty('--channel',color);b.textContent=key?key.slice(0,2).toUpperCase():'All';
      if(image?.src)b.replaceChildren(image.cloneNode());
      b.onclick=()=>show(key);bar.append(b);return b;
    }
    function watch(key,button,color){
      const local=scope.child(),frame=document.createElement('iframe');
      frame.title='Chat for '+key;frame.tabIndex=-1;frame.setAttribute('aria-hidden','true');
      frame.style.cssText='position:absolute;width:280px;height:360px;visibility:hidden;pointer-events:none;inset:0';
      let observer;
      local.listen(frame,'load',()=>{
        observer?.disconnect();
        const doc=frame.contentDocument;if(!doc)return;
        const seen=new Map();
        function capture(row){
          const text=row.textContent.trim().slice(0,1000),id=row.dataset.index;
          if(!text||seen.get(id)===text)return;
          seen.set(id,text);if(seen.size>200)seen.delete(seen.keys().next().value);
          const entry=document.createElement('p'),name=document.createElement('b');name.textContent=key;name.style.color=color;
          entry.dataset.key=key;entry.hidden=!!filter&&filter!==key;
          if(entry.hidden)button.dataset.unread='true';
          entry.append(name,document.createTextNode(' '+text));list.append(entry);
          status.hidden=true;
          while(list.childElementCount>240)list.firstElementChild.remove();
        }
        function update(records){
          const root=doc.getElementById('chatroom-messages');if(!root)return;
          const follow=list.scrollHeight-list.scrollTop-list.clientHeight<60;
          if(!records)for(const row of [...root.querySelectorAll('[data-index]')].slice(-12))capture(row);
          else for(const record of records)for(const node of record.addedNodes){
            if(node.nodeType!==1)continue;
            if(node.matches('[data-index]')&&root.contains(node))capture(node);
            else if(root.contains(node)||node.contains(root)){
              for(const row of node.querySelectorAll('#chatroom-messages [data-index]'))capture(row);
            }
          }
          if(follow)list.scrollTop=list.scrollHeight;
        }
        observer=new MutationObserver(update);observer.observe(doc,{subtree:true,childList:true});update();
      });
      local.defer(()=>{observer?.disconnect();frame.remove();});
      frame.src=location.origin+'/popout/'+encodeURIComponent(key)+'/chat';pane.append(frame);return local;
    }
    function sync(tiles){
      const next=[...tiles.keys()].join(',');
      if(signature===next)return;
      signature=next;
      for(const [key,local] of feeds)if(!tiles.has(key)){
        local.dispose();feeds.delete(key);
        for(const row of [...list.children])if(row.dataset.key===key)row.remove();
      }
      if(!bar.children.length)tab('',null,'var(--accent)');
      for(const button of [...bar.children])if(button.dataset.key&&!tiles.has(button.dataset.key))button.remove();
      for(const [key,tile] of tiles)if(!feeds.has(key)){
        const used=new Set([...bar.children].map(b=>b.style.getPropertyValue('--channel')));
        const color=colors.find(c=>!used.has(c))||colors[0];
        const button=tab(key,tile.card.querySelector('.multi-tile-identity img'),color);
        feeds.set(key,watch(key,button,color));
      }
      show(tiles.has(filter)?filter:'');
    }
    return {sync,dispose:scope.dispose};
  }
  globalThis.KickRefinedWorkspaceFeed=Object.freeze({create});
})();
