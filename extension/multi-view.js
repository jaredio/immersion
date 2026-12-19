/* Workspace markup and icons; no player or session ownership. */
(() => {
  const text=(node,value)=>{value=String(value??'');if(node.textContent!==value)node.textContent=value;};
  const attr=(node,name,value)=>{value=String(value);if(node.getAttribute(name)!==value)node.setAttribute(name,value);};
  const css=(node,name,value)=>{value=String(value);if(node.style.getPropertyValue(name)!==value)node.style.setProperty(name,value);};
  function create({onKeydown,onPosition}) {
    const {api}=KickRefined;
    const iconPaths = {
      undo:'M9 5 3 11l6 6M3 11h10a7 7 0 0 1 7 7', more:'M4 12h1m6 0h1m6 0h1',
      mix:'M4 11v2M8 7v10M12 4v16M16 7v10M20 11v2', manage:'M4 7h16M7 4v6M4 17h16M16 14v6',
      mute:'m11 5-5 4H3v6h3l5 4zM16 9l5 6m0-6-5 6', sound:'m11 5-5 4H3v6h3l5 4zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
      soundLow:'m11 5-5 4H3v6h3l5 4zM15 8a6 6 0 0 1 0 8',
      chevron:'m6 9 6 6 6-6',
      settings:'M4 7h16M7 4v6M4 17h16M16 14v6', fullscreen:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5', exitFullscreen:'M3 8h5V3m13 5h-5V3M3 16h5v5m13-5h-5v5', single:'M4 4h16v16H4zM9 4v16',
      chat:'M21 4H3v13h5l4 4 4-4h5z', add:'M12 5v14M5 12h14', save:'M4 3h13l4 4v14H3V3zM7 3v6h10V3M7 21v-8h10v8',
      trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7', link:'m10 13 4-4M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m0 12a4 4 0 0 0 6 0l5-5a4 4 0 0 0-6-6l-1 1',
      play:'m8 5 11 7-11 7z', pause:'M8 5v14M16 5v14', focus:'M3 4h18v16H3zM15 4v16', grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
      close:'m6 6 12 12M18 6 6 18', pop:'M8 3h13v13H8zM3 8v13h13v-5M8 7h13', external:'M13 5h6v6m0-6-9 9m-1-8H5v13h13v-4'
    };
    const icon = name => {
      const playerIcon=name==='settings'?globalThis.KickRefinedPlayerControls?.icon(name):'';
      return playerIcon?playerIcon.replace('<svg ','<svg class="multi-icon" '):`<svg class="multi-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${iconPaths[name]}"/></svg>`;
    };
    const decorated=new WeakMap();
    function decorate(button, symbol, label, caption='') {
      const signature=`${symbol}:${label}:${caption}`;if(decorated.get(button)===signature)return;decorated.set(button,signature);globalThis.KickRefinedPerf?.count('view.iconWrites');
      button.innerHTML=icon(symbol);
      if(caption){
        const text=document.createElement('span');text.className='multi-action-label';text.textContent=caption;button.append(text);
      }
      if(!button.hasAttribute('aria-label'))button.setAttribute('aria-label',label);
      button.title=label;button.classList.toggle('multi-icon-only',!caption);
    }
    const host = document.createElement('div'); host.id = 'kr-multi-root';
    const shadow = host.attachShadow({ mode: 'open' });
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = api.runtime.getURL('ui.css');
    const stylesReady=new Promise(resolve=>{
      css.addEventListener('load',resolve,{once:true});
      css.addEventListener('error',resolve,{once:true});
    });
    shadow.append(css);
    const panel = document.createElement('section'); panel.className = 'multiview inline-multi'; panel.setAttribute('aria-label','Multiview workspace');
    panel.innerHTML = `
      <div class="multi-toolbar" role="group" aria-label="Workspace toolbar">
        <div class="multi-header" id="multi-settings-bar">
          <div class="multi-toolbar-group">
            <label class="multi-toolbar-select"><select id="multi-layout" aria-label="Multiview layout" title="Change layout"><option value="grid">Grid</option><option value="focus">Focus</option><option value="columns">Columns</option></select>${icon('chevron')}</label>
            <button type="button" id="multi-manage" aria-expanded="false" aria-controls="multi-settings-options">Manage</button>
          </div>
          <div class="multi-toolbar-group" role="group" aria-label="Workspace audio">
            <button type="button" id="multi-mix" aria-pressed="false">Mix audio</button>
            <button type="button" id="multi-mute" disabled>Mute all</button>
          </div>
          <div class="multi-toolbar-group multi-toolbar-chat" role="group" aria-label="Workspace chat">
            <label class="multi-toolbar-select multi-chat-select"><select id="multi-chat-channel" aria-label="Chat channel"></select>${icon('chevron')}</label>
            <button type="button" id="multi-chat-toggle" aria-label="Chat" aria-pressed="true">Chat</button>
            <a id="multi-chat-external" target="_blank" rel="noopener noreferrer" aria-label="Open chat in a new tab" hidden></a>
          </div>
          <button type="button" id="multi-fullscreen" aria-label="Fullscreen multiview"></button>
        </div>
        <div class="multi-toolbar-group multi-window-actions">
          <button type="button" id="multi-toolbar-toggle" aria-controls="multi-settings-bar multi-settings-options"></button>
          <button type="button" class="multi-exit" aria-label="Close multiview"></button>
        </div>
      </div>
      <div class="multi-options" id="multi-settings-options" hidden>
        <div class="multi-tools"><form id="multi-add-form"><input id="multi-add" aria-label="Add channel to multiview" list="multi-suggestions" placeholder="Channel name or Kick URL" autocomplete="off" maxlength="120"><datalist id="multi-suggestions"></datalist><button type="submit">Add stream</button></form></div>
        <div class="multi-player-options"><label for="multi-player-mode">Player mode</label><select id="multi-player-mode" aria-describedby="multi-player-mode-help"><option value="full">Full Kick players</option><option value="embed">Standard embeds</option></select><label class="multi-suspend-label" title="Offscreen muted streams reconnect when visible"><input type="checkbox" id="multi-suspend-offscreen"> Unload offscreen muted streams</label><p id="multi-player-mode-help">Full Kick players include native controls. Standard embeds load only the player. This page’s stream keeps its current player.</p></div>
        <div class="multi-footer"><div class="multi-save"><input id="multi-name" aria-label="Layout name" placeholder="Name this session" maxlength="48"><button type="button" id="multi-save">Save</button><select id="multi-sessions" aria-label="Saved multiview sessions"><option value="">Saved sessions…</option></select><button type="button" id="multi-delete" disabled>Delete saved</button></div><button type="button" id="multi-share">Copy link</button><input id="multi-share-url" aria-label="Workspace link" readonly hidden></div>
      </div>
      <div id="multi-notice" class="multi-notice" role="status"></div><div class="multi-body"><div id="multi-grid" class="multi-grid"></div><aside class="multi-chat"><div class="multi-chat-mount"></div></aside></div>`;
    shadow.append(panel);
    const featureStyle=document.createElement('style');
    featureStyle.textContent=KickRefinedChannelPanel.styles+KickRefinedClipDownloadControl.styles;shadow.append(featureStyle);
    const directory=document.createElement('section');directory.className='multi-directory';directory.setAttribute('aria-label','Stream details');directory.innerHTML='<div id="multi-channel-list"></div>';panel.append(directory);
    for(const [selector,symbol,caption] of [['#multi-mix','mix','Mix audio'],['#multi-manage','manage','Manage'],['#multi-mute','mute'],['#multi-fullscreen','fullscreen'],['.multi-exit','close'],['#multi-chat-external','external'],['#multi-add-form button','add','Add stream'],['#multi-save','save','Save'],['#multi-delete','trash'],['#multi-share','link','Copy link']]) {
      const button=panel.querySelector(selector),label=button.getAttribute('aria-label')||button.textContent;
      decorate(button,symbol,label,caption);
    }
    const toolbarToggle=panel.querySelector('#multi-toolbar-toggle');
    const stage=document.createElement('div');stage.className='multi-stage';
    const gridElement=panel.querySelector('#multi-grid');gridElement.before(stage);stage.append(gridElement);
    gridElement.addEventListener('scroll',onPosition,{passive:true});
    const divider=document.createElement('div');divider.className='multi-divider';divider.tabIndex=0;divider.setAttribute('role','separator');divider.setAttribute('aria-label','Resize featured stream');divider.setAttribute('aria-orientation','vertical');divider.setAttribute('aria-valuemin','45');divider.setAttribute('aria-valuemax','80');divider.title='Drag to resize · arrow keys to adjust · double-click to reset';stage.append(divider);
    const sizing=document.createElement('label');sizing.className='multi-sizing';sizing.hidden=true;sizing.innerHTML='Featured width <input type="range" min="45" max="80" value="74" aria-label="Featured stream size"><output>74%</output>';
    panel.querySelector('.multi-player-options').after(sizing);
    for(const type of ['keydown','kick-refined-keydown'])shadow.addEventListener(type,event=>{onKeydown?.(event);event.stopPropagation();});
    for(const type of ['keyup','keypress'])shadow.addEventListener(type,event=>event.stopPropagation());
    const $ = s => panel.querySelector(s);
    return {host,shadow,panel,directory,toolbarToggle,stage,gridElement,divider,sizing,stylesReady,$,decorate};
  }
  globalThis.KickRefinedMultiView=Object.freeze({create,text,attr,css});
})();
