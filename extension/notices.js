/* Keep compact labels on native live alerts. The stylesheet owns their appearance. */
(() => {
  function create({enabled=true}={}){
    const records=new Map();let active=false,disposed=false,unsubscribe=()=>{};
    const selector='.max-w-xvw:has(> a[title="Watch now"])';
    const textObserver=new MutationObserver(changes=>onMutations(changes));
    const dismissLabel='Dismiss notification';
    function restore(record){
      if(record.label.textContent==='Watch')record.label.textContent='Watch now';
      if(record.addedCloseLabel&&record.close.getAttribute('aria-label')===dismissLabel)record.close.removeAttribute('aria-label');
    }
    function enhance(root){
      const label=[...root.querySelectorAll(':scope > div a > span')].find(node=>['Watch now','Watch'].includes(node.textContent.trim()));
      const close=root.querySelector(':scope > div button');
      const prior=records.get(root),changed=prior?.label!==label||prior?.close!==close;
      if(changed){
        if(prior){restore(prior);records.delete(root);}
        if(label){
          const addedCloseLabel=!!close&&!close.hasAttribute('aria-label');
          records.set(root,{label,close,addedCloseLabel});
          if(addedCloseLabel)close.setAttribute('aria-label',dismissLabel);
        }
      }
      if(label&&label.textContent!=='Watch')label.textContent='Watch';
      return changed;
    }
    function observeLabels(){
      textObserver.disconnect();
      for(const {label} of records.values())textObserver.observe(label,{characterData:true,subtree:true,childList:true});
    }
    function refresh(roots){
      let labelsChanged=false;
      for(const [root,record] of records)if(!root.isConnected){restore(record);records.delete(root);labelsChanged=true;}
      for(const root of roots)if(root.isConnected&&enhance(root))labelsChanged=true;
      if(labelsChanged)observeLabels();
    }
    function onMutations(changes){
      if(!active)return;
      const roots=new Set();
      for(const change of changes){
        const parent=change.target.nodeType===1?change.target:change.target.parentElement;
        if(parent?.closest('#chatroom-messages,#kr-root,#kr-multi-root'))continue;
        const root=parent?.closest(selector);
        if(root){roots.add(root);continue;}
        for(const node of change.addedNodes)if(node.nodeType===1){
          if(node.matches(selector))roots.add(node);
          if(node.firstElementChild)for(const nested of node.querySelectorAll(selector))roots.add(nested);
        }
      }
      refresh(roots);
    }
    function setEnabled(value){
      if(disposed||active===value)return;
      active=value;unsubscribe();unsubscribe=()=>{};
      if(!active){textObserver.disconnect();for(const record of records.values())restore(record);records.clear();return;}
      refresh(document.querySelectorAll(selector));
      unsubscribe=KickRefinedDOM.subscribePage(onMutations);
    }
    setEnabled(enabled);
    return {setEnabled,destroy(){setEnabled(false);disposed=true;}};
  }
  globalThis.KickRefinedNotices=Object.freeze({create});
})();
