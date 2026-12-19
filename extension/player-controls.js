/* One workspace control strip for retained channel players and player frames.
 * Native controls stay in their React-owned tree; action buttons forward clicks. */
(() => {
  if(globalThis.KickRefinedPlayerControls)return;
  const states=new WeakMap(),roots=new WeakMap(),clocks=new Set();let clockTimer=0;
  const unifiedRow='[data-kr-unified-row]';
  const nativeControl='button,.z-controls';
  const settingsSurfaces='[role="menu"],[role="dialog"],[role="listbox"],[data-vaul-drawer],dialog[open]';
  const settingsRows=':is([role="menuitem"],[role="menuitemradio"],[role="menuitemcheckbox"],[role="radio"],[role="option"],label:has(input[type="radio"]),button:not([data-kr-settings-close],[aria-label]:has(svg)))';
  const radioLabelRow='[role="radiogroup"] > div:has(button[role="radio"] + label[for])';
  let settingsPopup=null;
  const seekbar='[class~="group/seekbar"]';
  const nativeSeekbar=`:is([data-kr-native-timeline]${seekbar},[data-kr-native-timeline] ${seekbar})`;
  const seekbarOverlay=`${nativeSeekbar} > .absolute:has(> .tabular-nums)`;
  const thumbnail='[aria-hidden="true"].overflow-hidden';
  const storyboard=`.absolute:has(> ${thumbnail})`;
  function updateClock(state){
    const time=globalThis.KickRefinedStreamClock?.format(state.options.getState().startedAt)||'';
    if(state.elapsed.textContent!==time){state.elapsed.textContent=time;globalThis.KickRefinedPerf?.count('controls.clockUpdates');}
    if(state.elapsed.hidden!==!time)state.elapsed.hidden=!time;const title=time?'Total stream time':'';if(state.elapsed.title!==title)state.elapsed.title=title;
    if(time)clocks.add(state);else clocks.delete(state);
  }
  function scheduleClock(){if(clocks.size&&!document.hidden&&!clockTimer)clockTimer=setInterval(clockTick,1000);else if((!clocks.size||document.hidden)&&clockTimer){clearInterval(clockTimer);clockTimer=0;}}
  function clockTick(){for(const state of clocks)if(!state.row.isConnected)clocks.delete(state);else if(!document.hidden)updateClock(state);scheduleClock();}
  function syncClock(state){updateClock(state);scheduleClock();}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)scheduleClock();else clockTick();});
  function releaseState(state){
    if(state){
      clocks.delete(state);state.disposeVolume?.();state.row.remove();
      state.bar.removeEventListener('pointermove',positionSeekPreview,true);
      state.bar.removeEventListener('pointerdown',positionSeekPreview,true);
      state.bar.style.removeProperty('--kr-seek-hover');
      state.bar.style.removeProperty('--kr-seek-sprite-scale');
    }
    if(!clocks.size&&clockTimer){clearInterval(clockTimer);clockTimer=0;}
  }

  function bindVolumeRange(input){
    let pointer=null;
    const set=event=>{const box=input.getBoundingClientRect();if(!box.width)return;const min=Number(input.min)||0,max=Number(input.max)||100,step=Number(input.step)||1;const value=Math.max(min,Math.min(max,min+Math.round(((event.clientX-box.left)/box.width)*(max-min)/step)*step));if(Number(input.value)!==value){input.value=String(value);input.dispatchEvent(new Event('input',{bubbles:true}));}};
    const down=event=>{if(event.button!==0)return;event.preventDefault();event.stopPropagation();input.focus({preventScroll:true});pointer=event.pointerId;if(event.isTrusted)input.setPointerCapture(pointer);set(event);};
    const move=event=>{if(event.pointerId!==pointer)return;event.preventDefault();event.stopPropagation();set(event);};
    const end=event=>{if(event.pointerId!==pointer)return;event.stopPropagation();if(event.type==='pointerup')set(event);const id=pointer;pointer=null;if(input.hasPointerCapture(id))input.releasePointerCapture(id);input.dispatchEvent(new Event('change',{bubbles:true}));};
    const click=event=>event.stopPropagation();
    const listeners={pointerdown:down,pointermove:move,pointerup:end,pointercancel:end,click};
    for(const [type,handler]of Object.entries(listeners))input.addEventListener(type,handler);
    return()=>{for(const [type,handler]of Object.entries(listeners))input.removeEventListener(type,handler);if(pointer!==null&&input.hasPointerCapture(pointer))input.releasePointerCapture(pointer);pointer=null;};
  }
  function positionSeekPreview(event){
    const timeline=event.target.closest?.(nativeSeekbar);
    if(timeline?.closest('[data-kr-unified-bar]')!==event.currentTarget)return;
    const {left,width}=timeline.getBoundingClientRect();
    if(!width)return;
    // Normalize the cursor in painted coordinates, then position the preview in track units.
    const fraction=Math.min(1,Math.max(0,(event.clientX-left)/width));
    const spriteScale=String(Math.min(1,timeline.clientWidth*.12/101));
    const style=event.currentTarget.style;
    style.setProperty('--kr-seek-hover',`${fraction*100}cqw`);
    if(style.getPropertyValue('--kr-seek-sprite-scale')!==spriteScale)style.setProperty('--kr-seek-sprite-scale',spriteScale);
  }

  const paths={share:'M18 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 23a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 10l7-5M8 14l7 5',report:'M12 3 2 21h20zM12 9v5m0 3v1',play:'m8 5 11 7-11 7z',pause:'M8 5v14M16 5v14',mute:'m11 5-5 4H3v6h3l5 4zM16 9l5 6m0-6-5 6',sound:'m11 5-5 4H3v6h3l5 4zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',clip:'M4 9h16v11H4zM4 9l-1-4 16-3 1 4zM8 4l3 4m3-5 3 4',theatre:'M3 5h18v14H3zM7 5v14m10-14v14',pip:'M3 4h18v16H3zM12 12h7v6h-7z',fullscreen:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',
    settings:'M10 3h4l.65 2.6a7 7 0 0 1 1.55.9l2.58-.74 2 3.46-1.92 1.86a7 7 0 0 1 0 1.84l1.92 1.86-2 3.46-2.58-.74a7 7 0 0 1-1.55.9L14 21h-4l-.65-2.6a7 7 0 0 1-1.55-.9l-2.58.74-2-3.46 1.92-1.86a7 7 0 0 1 0-1.84L3.22 9.22l2-3.46 2.58.74a7 7 0 0 1 1.55-.9L10 3zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    close:'m6 6 12 12M18 6 6 18',focus:'M3 4h18v16H3zM15 4v16',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'};
  const svg=name=>!paths[name]?'':`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"${name==='settings'||name==='close'?' stroke-linecap="round" stroke-linejoin="round"':''} aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  const style=document.createElement('style');style.textContent=`
    [data-kr-unified-bar]{container-type:inline-size!important;container-name:kr-player!important;width:100%!important;height:auto!important;min-height:0!important;display:flex!important;flex-direction:column!important;gap:8px!important;padding:6px 8px!important;box-sizing:border-box!important;background:linear-gradient(180deg,transparent,#09090bed 60%)!important}
    [data-kr-unified-bar]>:not([data-kr-unified-row]):not([data-kr-native-timeline]){display:none!important}
    [data-kr-unified-source]{display:none!important}
    [data-kr-unified-player] .z-controls:not(.bottom-0):not(:has(.z-controls.bottom-0)){display:none!important}
    [data-kr-unified-bar]>[data-kr-native-timeline]{position:relative!important;inset:auto!important;box-sizing:border-box!important;width:100%!important;max-width:100%!important;flex:none!important}
    ${nativeSeekbar}{container-type:inline-size!important}
    ${seekbarOverlay}{
      --kr-seek-preview-height:min(101px,12cqw);
      position:absolute!important;inset:auto auto calc(100% - 4px) 0!important;
      width:max-content!important;max-width:100%!important;display:grid!important;justify-items:center;
      pointer-events:none!important;
      transform:translateX(clamp(0px,calc(var(--kr-seek-hover,0cqw) - 50%),calc(100cqw - 100%)))!important;
    }
    ${seekbarOverlay} > :is(.tabular-nums,${thumbnail},${storyboard},img.object-none){
      position:relative!important;inset:auto!important;transform:none!important;grid-column:1;
    }
    ${seekbarOverlay} > .tabular-nums{
      grid-row:2;padding:2px 5px!important;font:600 clamp(10px,3.4cqw,12px)/14px system-ui,sans-serif!important;
      font-variant-numeric:tabular-nums!important;white-space:nowrap;background:#141418ed!important;color:#eaeaf1!important;border-radius:5px;
    }
    ${seekbarOverlay} > :is(${thumbnail},${storyboard},img.object-none){grid-row:1;margin-block-end:4px!important}
    ${seekbarOverlay} > :is(${thumbnail},${storyboard}){height:var(--kr-seek-preview-height)!important;max-height:none!important;max-width:100cqw!important}
    ${seekbarOverlay} > ${storyboard} > ${thumbnail}{position:relative!important;inset:auto!important;transform:none!important;height:100%!important}
    /* Zoom shrinks the legacy sprite's layout box and keeps its native pixel crop. */
    ${seekbarOverlay} > img.object-none{width:180px!important;height:101px!important;zoom:var(--kr-seek-sprite-scale,1)}
    [data-kr-unified-bar] [data-kr-unified-row]{display:flex!important;align-items:center!important;gap:8px!important;width:100%!important;min-height:28px!important;flex:none!important;color:#dcdce7;font:11px/1 system-ui;box-sizing:border-box}
    [data-kr-unified-bar] [data-kr-unified-row] button{display:inline-flex!important;align-items:center!important;justify-content:center!important;box-sizing:border-box!important;flex:0 0 auto!important;width:28px!important;height:28px!important;min-width:28px!important;min-height:28px!important;margin:0!important;padding:5px!important;border:1px solid #ffffff12!important;border-radius:7px!important;background:#ffffff05!important;color:#dcdce7!important;font:11px/1 system-ui!important;cursor:pointer}
    [data-kr-unified-row] button:hover{color:var(--kr-player-accent,var(--kr-accent,#b0ff8c))!important;background:#ffffff12!important}
    [data-kr-unified-bar] [data-kr-unified-row] button svg{width:16px!important;height:16px!important}
    [data-kr-unified-row] [data-kr-volume]{display:block!important;appearance:none!important;flex:0 1 96px!important;width:clamp(36px,9vw,96px)!important;min-width:28px!important;height:28px!important;margin:0!important;padding:0!important;border:0!important;border-radius:4px!important;background:transparent!important;cursor:pointer;touch-action:none!important}
    [data-kr-volume]::-webkit-slider-runnable-track{height:4px;border-radius:4px;background:#73737f}
    [data-kr-volume]::-moz-range-track{height:4px;border-radius:4px;background:#73737f}
    [data-kr-volume]::-webkit-slider-thumb{margin-top:-3px;appearance:none;width:10px;height:10px;border-radius:50%;background:#e6e6ef}
    [data-kr-volume]::-moz-range-thumb{width:10px;height:10px;border:0;border-radius:50%;background:#e6e6ef}
    [data-kr-unified-bar] [data-kr-unified-row] [data-kr-live]{width:auto!important;min-width:0!important;gap:5px!important;white-space:nowrap}
    [data-kr-unified-row] [data-kr-live]::before{content:'';width:5px;height:5px;flex:none;border-radius:50%;background:var(--kr-player-accent,var(--kr-accent,#b0ff8c))}
    [data-kr-elapsed]{font-size:10px;white-space:nowrap;font-variant-numeric:tabular-nums;color:#b5b5c3}
    [data-kr-control-spacer]{flex:1!important;min-width:0!important}
    [data-kr-unified-row] button[hidden]{display:none!important}
    html [data-kr-settings-layer]{
      position:fixed!important;inset:auto auto var(--kr-settings-bottom) var(--kr-settings-left)!important;z-index:2147483646!important;
      width:var(--kr-settings-width)!important;min-width:0!important;max-width:none!important;height:auto!important;min-height:0!important;
      margin:0!important;transform:none!important;translate:none!important;scale:var(--kr-player-inverse,1)!important;
      transform-origin:bottom left!important;animation:none!important;transition:none!important;visibility:visible!important;pointer-events:auto!important;
    }
    html [data-kr-settings-layer]:not([data-kr-player-settings]){padding:0!important;border:0!important;background:none!important}
    html [data-kr-player-settings]{
      box-sizing:border-box!important;width:100%!important;min-width:0!important;max-width:none!important;height:auto!important;
      min-height:0!important;max-height:var(--kr-settings-height)!important;overflow:auto!important;overscroll-behavior:contain;
      padding:4px!important;border:1px solid #ffffff18!important;border-radius:9px!important;background:#141418!important;
      color:#eaeaf1!important;font:var(--kr-settings-font)/1.35 system-ui,sans-serif!important;box-shadow:0 8px 28px #0008!important;
      animation:none!important;transition:none!important;pointer-events:auto!important;touch-action:pan-y!important;
    }
    html [data-kr-player-settings][data-kr-settings-layer]{width:var(--kr-settings-width)!important}
    html :is([data-kr-player-settings],[data-kr-settings-exiting])[data-state="closed"]{display:none!important}
    html [data-kr-player-settings][data-vaul-drawer]::after{display:none!important}
    html [data-kr-player-settings] :is([data-vaul-handle],[data-vaul-handle-hitarea]){display:none!important}
    html [data-kr-player-settings][data-vaul-drawer] > .cursor-grab.rounded-full{display:none!important}
    html [data-kr-player-settings][data-vaul-drawer]:has(> .no-scrollbar.overflow-y-auto){
      display:flex!important;flex-direction:column!important;gap:0!important;overflow:hidden!important;
    }
    html [data-kr-player-settings][data-vaul-drawer] > .no-scrollbar.overflow-y-auto{
      flex:0 1 auto!important;min-height:0!important;padding:0!important;overflow-y:auto!important;
      scrollbar-width:thin!important;scrollbar-color:#53535f transparent;overscroll-behavior:contain;
    }
    html [data-kr-player-settings] :is([role="radiogroup"],ul){gap:1px!important;margin:0!important;padding:0!important}
    html [data-kr-player-settings] ${settingsRows}{
      box-sizing:border-box!important;display:flex;align-items:center;gap:7px!important;width:100%!important;min-height:var(--kr-settings-row)!important;
      height:auto!important;margin:0!important;padding:3px 7px!important;border:0!important;border-radius:6px!important;
      background:transparent!important;color:inherit!important;font:inherit!important;text-align:left;cursor:pointer;
    }
    html [data-kr-player-settings] ${settingsRows} :is(span,p){font:inherit!important}
    html [data-kr-player-settings] ${settingsRows} :is(svg, input[type="radio"], [data-state="checked"],[data-state="unchecked"]){
      width:14px!important;height:14px!important;flex:none;accent-color:var(--kr-player-accent,var(--kr-accent,#b0ff8c));
    }
    html [data-kr-player-settings] ${settingsRows}:is(:hover,:focus-visible,[data-highlighted]){background:#ffffff0c!important}
    html [data-kr-player-settings] :is([aria-checked="true"],[aria-selected="true"],label:has(input:checked)){
      color:var(--kr-player-accent,var(--kr-accent,#b0ff8c))!important;
    }
    html [data-kr-player-settings] ${radioLabelRow}{
      min-height:var(--kr-settings-row)!important;padding:3px 7px;box-sizing:border-box;border-radius:6px;
    }
    html [data-kr-player-settings] ${radioLabelRow}:hover{background:#ffffff0c}
    html [data-kr-player-settings] ${radioLabelRow} > div{gap:7px!important}
    html [data-kr-player-settings] ${radioLabelRow} label{color:inherit!important;font:inherit!important;cursor:pointer}
    html [data-kr-player-settings] ${radioLabelRow}:has([aria-checked="true"]){color:var(--kr-player-accent,var(--kr-accent,#b0ff8c))}
    html [data-kr-player-settings] button[role="radio"]:has(+ label[for]){
      display:grid!important;place-items:center;flex:none;width:14px!important;height:14px!important;
      min-width:0!important;min-height:0!important;padding:0!important;border:1px solid #ffffff55!important;border-radius:50%!important;
    }
    html [data-kr-player-settings] button[role="radio"]:has(+ label[for])[aria-checked="true"]{border-color:currentColor!important}
    html [data-kr-player-settings] button[role="radio"]:has(+ label[for]) > *{display:none!important}
    html [data-kr-player-settings] button[role="radio"]:has(+ label[for])[aria-checked="true"]::before{
      content:'';width:6px;height:6px;border-radius:50%;background:currentColor;
    }
    html [data-kr-player-settings] [data-kr-settings-header]{
      position:sticky;top:-4px;z-index:1;display:flex;flex:none;align-items:center;justify-content:space-between;gap:4px;
      padding:0 0 3px 7px;background:#141418;color:#b5b5c3;font-weight:600;
    }
    html [data-kr-player-settings] button[data-kr-settings-close]{
      display:grid!important;place-items:center;flex:none;width:24px!important;height:24px!important;min-width:0!important;
      min-height:0!important;padding:4px!important;border:0!important;border-radius:5px!important;background:transparent!important;
      color:#eaeaf1!important;cursor:pointer;
    }
    html [data-kr-player-settings] button[data-kr-settings-close]:hover{background:#ffffff12!important}
    html [data-kr-player-settings] [data-kr-settings-close] svg{width:14px;height:14px}
    html:has([data-kr-player-settings][data-vaul-drawer]) [data-vaul-overlay]{background:transparent!important;backdrop-filter:none!important}
    @container kr-player (max-width:600px){[data-kr-unified-bar] [data-kr-unified-row] [data-kr-action=share],[data-kr-unified-bar] [data-kr-unified-row] [data-kr-action=report]{display:none!important}}
    @container kr-player (max-width:460px){[data-kr-unified-bar] [data-kr-unified-row]{gap:5px!important}[data-kr-elapsed]{display:none}[data-kr-unified-row] [data-kr-volume]{flex-basis:48px!important}[data-kr-unified-bar] [data-kr-unified-row] [data-kr-action=theatre],[data-kr-unified-bar] [data-kr-unified-row] [data-kr-action=pip]{display:none!important}}
    @container kr-player (max-width:340px){[data-kr-unified-bar] [data-kr-unified-row] [data-kr-action=clip]{display:none!important}}
    @container kr-player (max-width:260px){[data-kr-unified-bar] [data-kr-unified-row] [data-kr-action=fullscreen],[data-kr-unified-bar] [data-kr-unified-row] [data-kr-live]{display:none!important}[data-kr-unified-row] [data-kr-volume]{flex-basis:32px!important}}
  `;
  function kind(button){
    const label=[button.getAttribute('aria-label'),button.title,button.dataset.testid,button.querySelector('svg')?.getAttribute('data-ds-icon'),button.textContent].filter(Boolean).join(' ').toLowerCase();
    if(/picture.in.picture|\bpip\b/.test(label))return 'pip';
    if(/theat(er|re)|cinema/.test(label))return 'theatre';
    if(/fullscreen|full.screen/.test(label))return 'fullscreen';
    if(/settings|quality|\bgear\b/.test(label))return 'settings';
    if(/\bclip\b/.test(label))return 'clip';
    if(/share/.test(label))return 'share';
    if(/report/.test(label))return 'report';
    if(/\b(play|pause)\b/.test(label)&&!/display|playback.speed/.test(label))return 'play';
    if(/volume|sound|speaker|mute/.test(label))return 'volume';
    return '';
  }
  function findSettingsSource(root){
    const buttons=[...root.querySelectorAll('.z-controls button')].filter(button=>!button.closest(`${unifiedRow},${settingsSurfaces}`));
    return buttons.find(button=>kind(button)==='settings');
  }
  function isOpenSettings(surface){
    return surface?.isConnected&&!surface.hidden&&surface.getAttribute('data-state')!=='closed';
  }
  function settingsOpen(){return isOpenSettings(settingsPopup?.panel);}
  function isSettingsDialog(panel){return panel.matches('[role="dialog"],[data-vaul-drawer],dialog');}
  function positionSettings(popup){
    const {surface,anchor,layer,panel}=popup;
    const scale=Number(document.documentElement.style.getPropertyValue('--kr-player-scale'))||1;
    const box=surface.getBoundingClientRect();
    const left=Math.max(0,box.left),right=Math.min(innerWidth,box.right),top=Math.max(0,box.top),bottom=Math.min(innerHeight,box.bottom);
    const anchorBox=anchor?.getBoundingClientRect();
    // Kick can rebuild the bar on hover while its portal remains open.
    if(anchorBox?.height)popup.anchorOffset={right:(box.right-anchorBox.right)*scale,bottom:(box.bottom-anchorBox.top)*scale};
    const offset=popup.anchorOffset;
    const anchorRight=box.right-(offset?.right??0)/scale,anchorTop=box.bottom-(offset?.bottom??34)/scale;
    const edge=6/scale,availableWidth=Math.max(0,(right-left)*scale-12);
    const width=Math.min(208,Math.max(132,availableWidth*.48),availableWidth);
    const compact=availableWidth<280||(bottom-top)*scale<180;
    const row=compact?23:28;
    let base=Math.min(bottom,anchorTop)-edge;
    if(compact){
      const options=panel.querySelectorAll('[role="menuitemradio"],[role="radio"],[role="option"]');
      if(options.length){
        // Keep up to three choices in view, using the space below the gear when needed.
        const chrome=isSettingsDialog(panel)?37:10;
        const minimum=chrome+Math.min(3,options.length)*(row+1);
        base=Math.max(base,Math.min(bottom-edge,top+edge+minimum/scale));
      }
    }
    const height=Math.min(272,Math.max(0,(base-top-edge)*scale));
    const x=Math.max(left+edge,Math.min(right-edge,anchorRight)-width/scale);
    for(const [property,value] of Object.entries({left:x,bottom:innerHeight-base,width,height,font:compact?11:12,row})){
      layer.style.setProperty(`--kr-settings-${property}`,`${value}px`);
    }
  }
  function restoreSettingsPanel({header,panel,layer}){
    // Hide the native exit frame before handing its styling back to Kick.
    if(panel?.isConnected&&panel.getAttribute('data-state')==='closed')panel.setAttribute('data-kr-settings-exiting','');
    header?.remove();panel?.removeAttribute('data-kr-player-settings');
    layer?.removeAttribute('data-kr-settings-layer');
    for(const property of ['left','bottom','width','height','font','row'])layer?.style.removeProperty(`--kr-settings-${property}`);
  }
  function restoreSettingsPopup(popup){
    settingsPopup=null;
    popup.observer.disconnect();popup.resize.disconnect();popup.events.abort();
    clearTimeout(popup.timeout);cancelAnimationFrame(popup.frame);
    popup.anchor?.setAttribute('aria-expanded','false');popup.anchor?.removeAttribute('aria-controls');
    restoreSettingsPanel(popup);
    if(popup.returnFocus&&popup.anchor?.isConnected)popup.anchor.focus({preventScroll:true});
  }
  function dismissSettings(popup,returnFocus=true){
    popup.returnFocus=returnFocus;
    const {panel}=popup;
    if(!isOpenSettings(panel))return;
    panel.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}));
    if(panel.matches('dialog[open]'))panel.close();
  }
  function clearSettings(root){
    const popup=settingsPopup;
    if(!popup||root!==popup.root)return;
    dismissSettings(popup,false);restoreSettingsPopup(popup);
  }
  const settingsGear='[data-kr-action="settings"]:not([hidden])';
  function toggleSettings(root,{source=findSettingsSource(root),anchor=root.querySelector(settingsGear)}={}){
    if(!source||source.disabled)return false;
    if(settingsPopup){
      if(settingsPopup.root===root&&settingsOpen()){dismissSettings(settingsPopup);return true;}
      clearSettings(settingsPopup.root);
    }
    if(!style.isConnected)(document.head||document.documentElement).append(style);
    const surface=root.nodeType===9?root.documentElement:root;
    const existing=new Set([...document.querySelectorAll(settingsSurfaces)].filter(isOpenSettings));
    const events=new AbortController();
    const popup={root,surface,source,anchor,events,panel:null,layer:null,header:null,frame:0,returnFocus:true};
    function findPanel(previous){
      const controlled=document.getElementById(popup.source.getAttribute('aria-controls'));
      const linked=controlled?.matches(settingsSurfaces)?controlled:controlled?.querySelector(settingsSurfaces);
      if(isOpenSettings(linked)&&linked.getAttribute('aria-hidden')!=='true')return linked;
      return [...document.querySelectorAll(settingsSurfaces)].find(node=>{
        if(node===previous||existing.has(node)||!isOpenSettings(node)||node.getAttribute('aria-hidden')==='true')return false;
        if(!previous)return true;
        if(previous.id&&node.id===previous.id)return true;
        return previous.matches('[data-vaul-drawer]')&&node.matches('[data-vaul-drawer]')&&
          previous.getAttribute('aria-label')===node.getAttribute('aria-label')&&previous.querySelector('[role="radiogroup"]')&&node.querySelector('[role="radiogroup"]');
      });
    }
    function update(){
      popup.frame=0;
      if(!surface.isConnected){restoreSettingsPopup(popup);return;}
      if(!popup.source.isConnected)popup.source=findSettingsSource(root)||popup.source;
      if(!popup.anchor?.isConnected)popup.anchor=root.querySelector(settingsGear)||popup.anchor;
      const previous=popup.panel;
      const panel=isOpenSettings(previous)?previous:findPanel(previous);
      if(previous&&!panel){restoreSettingsPopup(popup);return;}
      if(!panel)return;
      if(panel!==previous){
        restoreSettingsPanel(popup);
        clearTimeout(popup.timeout);
        popup.panel=panel;
        popup.layer=panel.closest('[data-radix-popper-content-wrapper]')||panel;
        panel.removeAttribute('data-kr-settings-exiting');
        popup.layer.setAttribute('data-kr-settings-layer','');panel.setAttribute('data-kr-player-settings','');
      }
      positionSettings(popup);
      const dialog=isSettingsDialog(panel);
      if(popup.anchor?.isConnected){
        popup.anchor.setAttribute('aria-haspopup',panel.getAttribute('role')||(dialog?'dialog':'menu'));
        popup.anchor.setAttribute('aria-expanded','true');if(panel.id)popup.anchor.setAttribute('aria-controls',panel.id);
      }
      if(dialog){
        if(!popup.header){
          const header=document.createElement('div');header.dataset.krSettingsHeader='';header.setAttribute('data-vaul-no-drag','');
          const title=document.createElement('span');title.textContent=settingsLabel(source);
          const close=document.createElement('button');close.type='button';close.dataset.krSettingsClose='';
          close.setAttribute('aria-label','Close player settings');close.innerHTML=svg('close');
          close.addEventListener('click',()=>dismissSettings(popup),{signal:events.signal});
          header.append(title,close);popup.header=header;
        }
        if(popup.header.parentElement!==panel)panel.prepend(popup.header);
      }
    }
    function schedule(){if(!popup.frame)popup.frame=requestAnimationFrame(update);}
    popup.observer=new MutationObserver(records=>{
      if(!isOpenSettings(popup.panel)||!popup.source.isConnected||popup.anchor&&!popup.anchor.isConnected||
        popup.header&&popup.header.parentElement!==popup.panel||records.some(record=>record.type==='attributes'&&(record.target===surface||record.target===document.documentElement)))schedule();
    });
    popup.observer.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-state','hidden','aria-hidden']});
    const geometry={attributes:true,attributeFilter:['style']};
    popup.observer.observe(surface,geometry);
    if(surface!==document.documentElement)popup.observer.observe(document.documentElement,geometry);
    popup.resize=new ResizeObserver(schedule);popup.resize.observe(surface);
    window.addEventListener('resize',schedule,{signal:events.signal});
    window.addEventListener('scroll',event=>{if(!popup.panel?.contains(event.target))schedule();},{capture:true,signal:events.signal});
    window.addEventListener('pointerdown',event=>{
      if(!popup.panel)return;
      const path=event.composedPath();
      if(!path.includes(popup.panel)&&!path.includes(popup.anchor))dismissSettings(popup,false);
    },{capture:true,signal:events.signal});
    settingsPopup=popup;
    // Radix menu triggers handle pointerdown. Click-based controls include the compact drawer.
    const pointer=source.getAttribute('aria-haspopup')==='menu'&&new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:0,buttons:1,pointerType:'mouse',isPrimary:true});
    if(!pointer||source.dispatchEvent(pointer))source.click();
    popup.timeout=setTimeout(()=>restoreSettingsPopup(popup),1200);schedule();
    return true;
  }
  function settingsLabel(source){return /quality/i.test([source.getAttribute('aria-label'),source.title,source.dataset.testid,source.querySelector('svg')?.getAttribute('data-ds-icon'),source.textContent].join(' '))?'Quality':'Settings';}
  // Give the observer its own closure: it must not retain the first sync call's
  // bar and button-handler environment after Kick replaces that native bar.
  function createOwner(root,options){
    const owner={bar:null,dirty:true,frame:0,options,marked:new Set()};
    owner.observer=new MutationObserver(records=>{
      const relevant=owner.bar&&!root.contains(owner.bar)||records.some(record=>{
        const target=record.target.nodeType===1?record.target:record.target.parentElement;
        if(target?.closest(unifiedRow))return false;
        if(target?.closest(nativeControl)){
          if(record.type==='attributes')return true;
          if(record.removedNodes.length)return true;
          // Inserting our row should not trigger another discovery pass.
          for(const node of record.addedNodes)if(node!==owner.state?.row)return true;
          return false;
        }
        if(record.type==='attributes')return false;
        for(const nodes of [record.addedNodes,record.removedNodes])for(const node of nodes){
          if(node.nodeType!==1||node.matches(unifiedRow))continue;
          if(node.matches(nativeControl)||node.querySelector(nativeControl))return true;
        }
        return false;
      });if(!relevant)return;
      owner.dirty=true;
      if(!owner.frame)owner.frame=requestAnimationFrame(()=>{owner.frame=0;if(root.isConnected||root.nodeType===9)sync(root,owner.options);});
    });
    owner.observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-label','title','data-testid']});roots.set(root,owner);
    return owner;
  }
  function sync(root,options,currentVideo){
    if(!root)return false;
    let owner=roots.get(root);
    const bar=owner?.bar?.isConnected&&root.contains(owner.bar)?owner.bar:root.querySelector('.z-controls.bottom-0:has(button)');
    if(!bar){
      // Keep the root observer so a later native bar can be discovered, but let
      // replaced bars, their sources and control callbacks be collected now.
      if(owner?.bar){releaseState(owner.state);states.delete(owner.bar);owner.bar=owner.state=null;for(const node of owner.marked)for(const name of ['data-kr-unified-source','data-kr-unified-bar','data-kr-native-timeline'])node.removeAttribute(name);owner.marked.clear();owner.dirty=true;}
      return false;
    }
    if(!bar.dispatchEvent(new Event('kick-refined:surface-ready',{bubbles:true,cancelable:true})))return false;
    if(!owner)owner=createOwner(root,options);
    owner.options=options;
    if(owner.bar!==bar){releaseState(owner.state);if(owner.bar)states.delete(owner.bar);owner.bar=bar;owner.dirty=true;}owner.marked.add(bar);
    if(!style.isConnected)(document.head||document.documentElement).append(style);
    const surface=root.nodeType===9?root.documentElement:root;
    if(!surface.hasAttribute('data-kr-unified-player'))surface.setAttribute('data-kr-unified-player','');
    if(!bar.hasAttribute('data-kr-unified-bar'))bar.setAttribute('data-kr-unified-bar','');let state=states.get(bar);
    if(!state){
      const row=document.createElement('div');row.dataset.krUnifiedRow='';
      state={bar,row,buttons:{},sources:{},options};states.set(bar,state);
      bar.addEventListener('pointermove',positionSeekPreview,true);
      bar.addEventListener('pointerdown',positionSeekPreview,true);
      const button=(key,label,handler)=>{const node=document.createElement('button');node.type='button';node.dataset.krAction=key;node.title=label;node.setAttribute('aria-label',label);node.innerHTML=svg(key);node.addEventListener('click',event=>{event.stopPropagation();handler();});row.append(node);state.buttons[key]=node;return node;};
      button('play','Pause',()=>state.options.onToggle());
      button('sound','Mute',()=>{const current=state.options.getState();state.options.onVolume(!current.muted,current.volume);});
      const volume=document.createElement('input');volume.type='range';volume.min='0';volume.max='100';volume.step='1';volume.dataset.krVolume='';volume.setAttribute('aria-label','Volume');volume.addEventListener('input',()=>state.options.onVolume(Number(volume.value)===0,Number(volume.value)/100));row.append(volume);state.volume=volume;state.disposeVolume=bindVolumeRange(volume);
      const elapsed=document.createElement('span');elapsed.dataset.krElapsed='';row.append(elapsed);state.elapsed=elapsed;
      const live=button('live','Go live',()=>{const video=state.options.getVideo();if(video?.seekable.length)video.currentTime=video.seekable.end(video.seekable.length-1);});live.dataset.krLive='';live.textContent='LIVE';
      const spacer=document.createElement('span');spacer.dataset.krControlSpacer='';row.append(spacer);
      for(const key of ['clip','share','report','theatre','pip','fullscreen','settings'])button(key,{clip:'Clip',share:'Share',report:'Report',theatre:'Theatre mode',pip:'Picture in picture',fullscreen:'Fullscreen',settings:'Settings'}[key],()=>{
        if(key==='settings'){toggleSettings(root,{source:state.sources.settings,anchor:state.buttons.settings});return;}
        if(key==='fullscreen'&&state.options.onFullscreen){Promise.resolve(state.options.onFullscreen()).catch(()=>{});return;}
        const source=state.sources[key];if(source)source.click();else if(key==='fullscreen')root.requestFullscreen?.().catch(()=>{});
      });
      state.buttons.settings.setAttribute('aria-expanded','false');
      const focus=button('focus','Focus stream',()=>state.options.onFocus());focus.dataset.krWorkspaceFocus='';
      bar.append(row);
    }
    state.options=options;owner.state=state;if(state.row.parentElement!==bar)bar.append(state.row);
    globalThis.KickRefinedPerf?.count('controls.updates');
    if(owner.dirty){
    globalThis.KickRefinedPerf?.count('controls.discoveries');
    for(const node of owner.marked)if(!root.contains(node)){for(const name of ['data-kr-unified-source','data-kr-unified-bar','data-kr-native-timeline'])node.removeAttribute(name);owner.marked.delete(node);}
    state.sources={};
    for(const source of root.querySelectorAll('button')){
      if(source.closest('[data-kr-unified-row],[role="menu"],[role="dialog"]'))continue;
      const key=kind(source);if(!key||key==='settings')continue;owner.marked.add(source);
      if(!source.hasAttribute('data-kr-unified-source'))source.setAttribute('data-kr-unified-source','');if(!state.sources[key])state.sources[key]=source;
    }
    const settingsSource=findSettingsSource(root);
    if(settingsSource){state.sources.settings=settingsSource;owner.marked.add(settingsSource);settingsSource.setAttribute('data-kr-unified-source','');}
    for(const child of bar.children){
      if(child===state.row)continue;
      const candidates=[child,...child.querySelectorAll('input,[role="slider"]')];
      const timeline=candidates.some(node=>(node.matches('input[type="range"],[role="slider"]'))&&!/volume|sound/i.test([node.getAttribute('aria-label'),node.dataset.testid].join(' ')));
      if(timeline&&!child.querySelector('button')){owner.marked.add(child);if(!child.hasAttribute('data-kr-native-timeline'))child.setAttribute('data-kr-native-timeline','');}
    }
    for(const key of ['clip','share','report','theatre','pip','settings']){
      const node=state.buttons[key];if(node.hidden!==!state.sources[key])node.hidden=!state.sources[key];
      if(key==='settings'&&settingsSource){const label=settingsLabel(settingsSource);if(node.title!==label)node.title=label;if(node.getAttribute('aria-label')!==label)node.setAttribute('aria-label',label);if(settingsSource.hasAttribute('aria-haspopup'))node.setAttribute('aria-haspopup',settingsSource.getAttribute('aria-haspopup'));else node.removeAttribute('aria-haspopup');}
    }
    owner.dirty=false;
    }
    const current=options.getState(),video=currentVideo===undefined?options.getVideo():currentVideo,playing=!!video&&!video.paused;
    for(const [key,label,icon]of [['play',playing?'Pause':'Play',playing?'pause':'play'],['sound',current.muted?'Unmute':'Mute',current.muted?'mute':'sound'],['focus',current.focused?'Return to grid':'Focus stream',current.focused?'grid':'focus']]){
      const node=state.buttons[key];if(node.title!==label||!node.dataset.krIcon){node.title=label;node.setAttribute('aria-label',label);node.innerHTML=svg(icon);node.dataset.krIcon=icon;}
    }
    const value=String(Math.round(current.volume*100));if(state.volume.value!==value)state.volume.value=value;if(state.volume.title!==`Volume ${value}%`)state.volume.title=`Volume ${value}%`;
    syncClock(state);
    return true;
  }
  function clear(root){
    clearSettings(root);
    const owner=roots.get(root);if(owner){owner.observer.disconnect();cancelAnimationFrame(owner.frame);releaseState(owner.state);if(owner.bar)states.delete(owner.bar);for(const node of owner.marked)for(const name of ['data-kr-unified-source','data-kr-unified-bar','data-kr-native-timeline'])node.removeAttribute(name);owner.marked.clear();roots.delete(root);}
    (root?.nodeType===9?root.documentElement:root)?.removeAttribute('data-kr-unified-player');
    for(const bar of root?.querySelectorAll('[data-kr-unified-bar]')||[]){releaseState(states.get(bar));states.delete(bar);}
    for(const node of root?.querySelectorAll('[data-kr-unified-row]')||[])node.remove();
    for(const node of root?.querySelectorAll('[data-kr-unified-source],[data-kr-unified-bar],[data-kr-native-timeline]')||[]){node.removeAttribute('data-kr-unified-source');node.removeAttribute('data-kr-unified-bar');node.removeAttribute('data-kr-native-timeline');}
  }
  globalThis.KickRefinedPlayerControls={sync,clear,icon:svg,styles:style.textContent,toggleSettings,settingsOpen,bindVolumeRange};
})();
