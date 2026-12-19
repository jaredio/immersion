/* Experimental workspace. Reposition the existing players without reparenting frames. */
(() => {
  const modes={auto:'Auto',grid:'Grid',focus:'Focus',cinema:'Cinema',pip:'Picture in picture'};
  const featured=mode=>['focus','cinema','pip'].includes(mode);
  const split=(axis,items)=>items.length<=1?items[0]:[axis,1/items.length,items[0],split(axis,items.slice(1))];
  function preset(mode,keys,focus,width,height,ratio=.72){
    if(keys.length<=1)return keys[0];
    const rail=keys.filter(key=>key!==focus);
    if(mode==='auto'&&keys.length===3)mode=width>height?'focus':'cinema';
    if(featured(mode)&&rail.length<keys.length){
      const vertical=mode==='cinema'||width<540;
      return [vertical?'y':'x',ratio,focus,split(vertical?'x':'y',rail)];
    }
    // Choose the grid whose cells best fit 16:9 video, with a small penalty for empty space.
    const score=n=>Math.abs(Math.log(width/n/(height/Math.ceil(keys.length/n))*9/16))+
      (Math.ceil(keys.length/n)*n-keys.length)*.25;
    const columns=[1,2,3].filter(n=>n<=keys.length).sort((a,b)=>score(a)-score(b))[0];
    const rows=[];
    for(let i=0;i<keys.length;i+=columns)rows.push(split('x',keys.slice(i,i+columns)));
    return split('y',rows);
  }
  // Each subtree has a linear height = width / aspect + offset. Columns
  // share a height and rows share a width. Solve both before moving any frame.
  function fit(tree,box,metrics=new Map()){
    const panes=new Map();
    function measure(node){
      if(typeof node==='string'){
        const {aspect=16/9,chrome=36}=metrics.get(node)||{};
        // Reserve 8px of gutters, 2px of horizontal borders and the measured chrome.
        return {key:node,aspect,offset:chrome+8-10/aspect};
      }
      const a=measure(node[2]),b=measure(node[3]),across=node[0]==='x';
      const aspect=across?a.aspect+b.aspect:1/(1/a.aspect+1/b.aspect);
      const offset=across?(a.aspect*a.offset+b.aspect*b.offset)/aspect:a.offset+b.offset;
      return {a,b,across,aspect,offset};
    }
    function layout(node,x,y,w,h){
      if(node.key){panes.set(node.key,{x,y,w,h});return;}
      const {a,b,across}=node;
      if(across){
        const left=(h-a.offset)*a.aspect;
        layout(a,x,y,left,h);layout(b,x+left,y,w-left,h);
      }else{
        const top=w/a.aspect+a.offset;
        layout(a,x,y,w,top);layout(b,x,y+top,w,h-top);
      }
    }
    if(!tree)return {panes,height:220};
    const root=measure(tree);
    const width=Math.min(box.w,Math.max(0,(box.h-root.offset)*root.aspect));
    const height=width/root.aspect+root.offset;
    layout(root,box.x+(box.w-width)/2,box.y,width,height);
    return {panes,height};
  }
  function order(node){
    return Array.isArray(node)?[...order(node[2]),...order(node[3])]:[node];
  }
  function place(tree,source,target,side,internal){
    function visit(node){
      if(Array.isArray(node)){
        const a=visit(node[2]),b=visit(node[3]);
        return a&&b?[node[0],node[1],a,b]:a||b;
      }
      if(node===source)return side==='center'?target:null;
      if(node!==target)return node;
      if(side==='center')return source;
      const axis=['left','right'].includes(side)?'x':'y';
      return [axis,.5,...(['left','above'].includes(side)?[source,target]:[target,source])];
    }
    if(internal&&source===target)return tree;
    return visit(tree);
  }
  const styles=`
  .studio [hidden],.studio .multi-tile-resize,.studio .multi-divider,.studio .multi-sizing,
  .studio .multi-toolbar,.studio .multi-tools,.studio .multi-grid .multi-tile-resize{display:none!important}
  .studio .multi-stage{position:relative;min-width:0}
  .studio .multi-grid{position:relative;display:block!important;overflow:visible!important;height:var(--studio-height)}
  .studio .multi-grid>.multi-tile:not(:fullscreen){position:absolute;left:var(--sx);top:var(--sy);width:var(--sw);height:var(--sh);border-radius:10px;border:1px solid #ffffff12;background:#060608;box-sizing:border-box}
  .studio .multi-grid>.multi-tile[data-audio=true]{border-color:color-mix(in srgb,var(--accent) 55%,transparent)}
  .studio .multi-tile:not(:fullscreen)>.multi-player{flex:1 1 0;aspect-ratio:auto;min-height:0}
  .studio .multi-tile-header{touch-action:none;background:#15151b;cursor:grab;gap:6px;padding:4px 8px}
  .studio .multi-tile-header[data-movable=true]::before{content:'';width:9px;height:16px;flex:none;background:radial-gradient(circle,#838390 1px,transparent 1.4px) 0 0/4px 5px}
  .studio .multi-tile[data-audio=true] .multi-tile-header::before{background-image:radial-gradient(circle,var(--accent) 1px,transparent 1.4px)}
  .studio .studio-promote{position:absolute;z-index:7;display:grid;place-items:center;padding:0;border:0;background:transparent;cursor:pointer;color:#fff}
  .studio .studio-promote span{display:flex;gap:5px;align-items:center;opacity:0;border:1px solid #ffffff22;background:#111116da;padding:6px 9px;border-radius:20px;transition:opacity .15s}
  .studio .studio-promote:is(:hover,:focus-visible) span{opacity:1}
  .studio .studio-promote svg{width:14px;height:14px}
  .studio .multi-tile-header[data-movable=false]{cursor:default}
  .studio .multi-tile-header:active{cursor:grabbing}
  .studio .multi-tile[data-secondary=true] .multi-tile-header{cursor:pointer}
  .studio .multi-grid>.multi-empty{height:100%;display:grid;place-items:center}
  .studio .studio-dock{position:relative;z-index:15;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;width:fit-content;max-width:calc(100% - 16px);margin:6px auto 0;padding:4px;gap:2px;border:1px solid #ffffff16;border-radius:14px;background:#17171df5;box-shadow:0 6px 22px #0003;transition:opacity .2s}
  .studio .studio-dock[data-idle=true]:not(:hover,:focus-within){opacity:.28}
  .studio .studio-dock button,.studio-sheet button{display:inline-flex;align-items:center;justify-content:center;gap:7px;border:1px solid transparent;background:transparent;color:#cbcad4;padding:7px 10px;font-size:12px;font-weight:550;min-height:32px;border-radius:9px}
  .studio .studio-dock button:is(:hover,:focus-visible),.studio-sheet button:hover{background:#ffffff0c;color:white}
  .studio .studio-dock button:is([aria-expanded=true],[aria-pressed=true]),.studio-sheet button[aria-pressed=true]{background:color-mix(in srgb,var(--accent) 10%,transparent);color:var(--accent)}
  .studio .studio-dock button:disabled{opacity:.35}
  .studio .studio-dock .multi-icon-only{padding:6px;width:32px}
  .studio .studio-dock .multi-icon{width:16px;height:16px}
  .studio-dock .studio-count{font-size:11px;color:#a6a6b3;padding:0 9px;font-variant-numeric:tabular-nums;border-inline-end:1px solid #ffffff20}
  .studio .studio-dock .multi-exit:hover{background:#fb71851a;color:#ff919d}
  .studio-sheet{position:absolute;top:calc(100% + 7px);left:50%;transform:translateX(-50%);background:#19191ffb;border:1px solid #ffffff19;box-shadow:0 12px 38px #0008;padding:14px;border-radius:14px;width:min(360px,100%);max-height:60vh;overflow:auto;box-sizing:border-box}
  .studio-sheet strong{display:block;font-size:13px;letter-spacing:-.2px;margin:0 0 10px}
  .studio-sheet .studio-presets{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
  .studio-presets button{flex-direction:column;font-size:11px;background:#ffffff05;padding:9px 2px}
  .studio-presets button svg{width:42px;height:28px}
  .studio-sheet .studio-row,.studio-sheet label{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;padding:7px 0}
  .studio-sheet .studio-row input[type=range]{width:45%;accent-color:var(--accent)}
  .studio-sheet .studio-row span{min-width:0;overflow:hidden;text-overflow:ellipsis}
  .studio-sheet .studio-row button{padding:4px}
  .studio-sheet .studio-row img{height:22px;width:22px;border-radius:50%}
  .studio-sheet #multi-add-form{display:flex;flex-wrap:wrap;gap:6px}
  .studio-sheet #multi-add{width:100%;max-width:none;flex:1 1 160px;color:white;border:1px solid #ffffff18;background:#101014;padding:9px;border-radius:8px}
  .studio-sheet #multi-add-form button{background:var(--accent);color:#111}
  .studio-sheet small{display:block;color:#aaaab6;line-height:1.5;margin-top:10px}
  .studio .studio-dock #multi-add-form .multi-icon{width:14px}
  .studio .multi-options{background:#141419;border-radius:10px;margin:8px 12px}
  .studio .multi-body{padding:8px}
  .studio[data-toolbar-hidden=true] .multi-options:not([hidden]){display:block}
  .studio[data-combined=true] .multi-body{grid-template-columns:minmax(0,1fr) 290px}
  .studio .multi-chat:has(.studio-feed){height:var(--feed-height,65vh)}
  .studio-feed{position:relative;height:100%;display:flex;flex-direction:column;background:#101014}
  .studio-feed nav{display:flex;gap:5px;padding:10px;border-bottom:1px solid #ffffff14}
  .studio-feed nav button{position:relative;border-radius:50%;width:31px;height:31px;padding:1px;border:1px solid #ffffff1c}
  .studio-feed nav button[aria-pressed=true]{color:var(--channel);border-color:var(--channel)}
  .studio-feed nav button[data-unread]::after{content:'';position:absolute;right:0;top:0;border-radius:50%;width:7px;height:7px;background:var(--channel)}
  .studio-feed nav img{width:100%;height:100%;border-radius:50%}
  .studio-feed small{padding:12px;color:#aaaab6}
  .studio-messages{overflow:auto;overscroll-behavior:contain;padding:6px 12px}
  .studio-messages p{font-size:13px;overflow-wrap:anywhere;margin:7px 0;line-height:1.45}
  .studio-messages b{font-weight:600;font-size:11px}
  @media(max-width:840px){.studio[data-combined=true] .multi-body{grid-template-columns:minmax(0,1fr)}}
  .studio[data-immersive=true] .multi-directory{display:none}
  .studio[data-immersive=true] .studio-dock{position:absolute;top:6px;left:50%;transform:translateX(-50%);width:max-content}
  .studio[data-immersive=true] .studio-dock[data-idle=true]:not(:hover,:focus-within){opacity:0}
  @container (max-width:260px){.studio .multi-tile-header .multi-tile-identity img{display:none}.studio .multi-tile-header .multi-quick-actions{gap:0}}
  @media(max-width:1050px){.studio .studio-dock>.multi-action-label,.studio .studio-dock>button .multi-action-label,.studio-count{display:none}.studio .studio-dock>button{padding:6px}}
  @media(prefers-reduced-motion:reduce){.studio *{transition:none!important}}
  `;
  function create({panel,stage,grid,$,scope,decorate,get,commit,restore,volume,listen,focus,drag,add,chat,position}){
    const style=document.createElement('style');style.textContent=styles;panel.append(style);
    const dock=document.createElement('div');dock.className='studio-dock';dock.setAttribute('role','group');dock.setAttribute('aria-label','Workspace controls');
    const count=document.createElement('span');count.className='studio-count';dock.append(count);
    const sheet=document.createElement('div');sheet.className='studio-sheet';sheet.hidden=true;
    panel.prepend(dock);panel.classList.add('studio');
    const moved=[];
    function move(node,parent=dock){
      const marker=document.createComment('workspace control');node.before(marker);moved.push([marker,node]);parent.append(node);
    }
    let opened='',locked=false,collapsed=false,history=[],prior=null,tree,metrics,maxHeight,idleTimer,immersive=false,wasChat=false;
    let combined=false,feed=null;
    const promotions=new Map();
    const bound=new Set(),form=$('#multi-add-form');
    const state=()=>get().state;
    function config(){
      const s=state();
      return s.studio??={mode:s.layout==='focus'?'focus':'auto',tree:null,lockAudio:false,pinChat:false};
    }
    function snapshot(){
      const {state,audio,tiles}=get();
      return {state:KickRefined.multiState(state),audio:[...audio],volumes:new Map([...tiles].map(([key,t])=>[key,t.volume]))};
    }
    function remember(){
      history.push(snapshot());if(history.length>15)history.shift();
      undo.disabled=false;
    }
    function reset(){combined=false;history=[];prior=null;collapsed=false;undo.disabled=true;hide();}
    let lastWake=0;
    function wake(){
      if(performance.now()-lastWake<250&&idleTimer&&dock.dataset.idle==='false')return;
      lastWake=performance.now();
      dock.dataset.idle='false';clearTimeout(idleTimer);
      idleTimer=setTimeout(()=>{if(!opened&&$('.multi-options').hidden)dock.dataset.idle='true';idleTimer=null;},2600);
    }
    function hide(){
      if(sheet.contains(form))formHome.append(form);
      sheet.hidden=true;opened='';sheet.replaceChildren();
      for(const button of dock.querySelectorAll(':scope > [aria-expanded=true]:not(#multi-manage)'))button.setAttribute('aria-expanded','false');
      wake();
    }
    function action(title,symbol,callback,caption=''){
      const b=document.createElement('button');b.type='button';decorate(b,symbol,title,caption);
      b.setAttribute('aria-label',title);scope.listen(b,'click',callback);dock.append(b);return b;
    }
    const menus=new Map();
    function menu(name,symbol,caption){
      const b=action(name,symbol,()=>{if(opened===name){hide();return;}hide();opened=name;
        if(!$('.multi-options').hidden){$('#multi-manage').click();opened=name;}
        b.setAttribute('aria-expanded','true');drawMenu();sheet.hidden=false;
        if(name==='Add streams')$('#multi-add').focus();
      },caption);
      b.setAttribute('aria-expanded','false');menus.set(name,b);return b;
    }
    const plus=menu('Add streams','add','Add');
    const layout=menu('Layout','grid','Auto');
    const collapse=action('Collapse filmstrip','chevron',()=>{collapsed=!collapsed;sync();});
    menu('Audio mixer','mix','Audio');
    menu('Chat channels','chat','Chat');
    const undo=action('Undo workspace change','undo',()=>{const last=history.pop();if(last){prior=null;collapsed=false;hide();restore(last);}});
    undo.disabled=true;
    move($('#multi-manage'));decorate($('#multi-manage'),'more','Manage workspace');
    move($('#multi-fullscreen'));move($('.multi-exit'));dock.append(sheet);
    const formHome=document.createElement('div');formHome.hidden=true;panel.append(formHome);move(form,formHome);
    const input=$('#multi-add');input.placeholder='Channels or Kick URLs';input.maxLength=720;
    scope.listen(form,'submit',event=>{
      event.preventDefault();event.stopImmediatePropagation();
      if(add(input.value.split(/[\s,]+/).filter(Boolean))){input.value='';hide();}
    },true);
    function el(tag,parent,text,cls){
      const node=document.createElement(tag);if(cls)node.className=cls;if(text)node.textContent=text;parent.append(node);return node;
    }
    function choice(parent,label,active,run){
      const b=el('button',parent,label);b.setAttribute('aria-pressed',String(active));b.onclick=run;return b;
    }
    function check(label,prop){
      const row=el('label',sheet,label),toggle=el('input',row);toggle.type='checkbox';toggle.checked=!!config()[prop];
      toggle.onchange=()=>{config()[prop]=toggle.checked;commit();};
    }
    function drawMenu(){
      if(!opened)return;
      sheet.replaceChildren();el('strong',sheet,opened);
      const {tiles,audio,state:s}=get(),c=config();
      if(opened==='Add streams'){
        sheet.append(form);el('small',sheet,'Separate names with commas. Shift-click sidebar channels to drag a group. Up to six tiles.');
      }else if(opened==='Layout'){
        const group=el('div',sheet,'','studio-presets');
        const diagrams={auto:'M3 3h34v20H3z M24 3v20 M24 13h13',grid:'M3 3h34v20H3z M20 3v20 M3 13h34',focus:'M3 3h34v20H3z M27 3v20 M27 10h10 M27 17h10',cinema:'M3 3h34v20H3z M3 16h34 M14 16v7 M26 16v7',pip:'M3 3h34v20H3z M23 12h11v8H23z'};
        for(const [mode,label] of Object.entries(modes)){
          const b=choice(group,label,c.mode===mode,()=>{hide();choose(mode);});
          b.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 40 26" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"><path d="'+diagrams[mode]+'"/></svg>');
          b.disabled=mode==='pip'&&(tiles.size!==2||get().clips.size>0);
        }
        const lock=el('label',sheet,'Lock tile positions'),box=el('input',lock);box.type='checkbox';box.checked=locked;
        box.onchange=()=>{locked=box.checked;sync();};
        el('small',sheet,'Drag headers to swap or split. Tiles fit the video automatically. Picture in picture needs two streams.');
      }else if(opened==='Audio mixer'){
        const mix=choice(sheet,'Mix audio',s.mixAudio,()=>{$('#multi-mix').click();drawMenu();});
        mix.after(choice(sheet,'Mute all',false,()=>{$('#multi-mute').click();drawMenu();}));
        for(const [key,tile] of tiles){
          const row=el('div',sheet,'','studio-row'),b=choice(row,'',audio.has(key),()=>{listen(key);drawMenu();});
          decorate(b,audio.has(key)?'sound':'mute','Toggle audio for '+key);
          el('span',row,key);
          const range=el('input',row);range.type='range';range.value=Math.round(tile.volume*100);range.setAttribute('aria-label','Volume for '+key);
          const output=el('output',row,range.value+'%');
          range.oninput=()=>{volume(tile,range.value);output.textContent=range.value+'%';};
          range.onchange=()=>{commit();drawMenu();};
        }
        check('Keep audio when switching focus','lockAudio');
      }else{
        choice(sheet,s.chatVisible?'Hide chat':'Show chat',s.chatVisible,()=>{chat(s.chat,!s.chatVisible);drawMenu();});
        choice(sheet,'Combined chat',combined,()=>{combined=!combined;chat(s.chat,true);drawMenu();});
        for(const [key,tile] of tiles){
          const b=choice(sheet,key,!combined&&s.chat===key&&s.chatVisible,()=>{combined=false;chat(key,true);drawMenu();});
          b.className='studio-row';const image=tile.card.querySelector('.multi-tile-identity img');
          if(image?.src)b.prepend(image.cloneNode());
        }
        check('Pin chat when switching focus','pinChat');
        el('small',sheet,'Combined chat opens a Kick chat for each stream. Read only. Select a channel here to send messages.');
      }
    }
    function choose(mode,key=state().focus){
      const s=state(),c=config();
      if(!featured(c.mode)&&featured(mode))prior={mode:c.mode,tree:c.tree,focus:s.focus,chat:s.chat};
      if(!featured(mode))prior=null;
      remember();collapsed=false;c.mode=mode;c.tree=null;
      s.layout=featured(mode)?'focus':'grid';
      if(featured(mode)&&get().tiles.has(key))focus(key);else commit();
    }
    function leave(){
      if(!featured(config().mode))return false;
      const s=state(),c=config();
      c.mode=prior?.mode||'grid';c.tree=prior?.tree||null;s.layout='grid';
      if(prior){
        s.focus=prior.focus;
        if(!c.pinChat&&s.channels.includes(prior.chat))s.chat=prior.chat;
      }
      prior=null;collapsed=false;commit();return true;
    }
    function promote(key){
      const c=config();
      if(featured(c.mode)&&get().focusKey===key)return leave();
      choose(featured(c.mode)?c.mode:'focus',key);
    }
    function escape(){
      if(opened){const trigger=menus.get(opened);hide();trigger.focus();return true;}
      if(!$('.multi-options').hidden){$('#multi-manage').click();return true;}
      return leave();
    }
    scope.listen(dock,'focusout',event=>{if(opened&&event.relatedTarget&&!dock.contains(event.relatedTarget))hide();});
    scope.listen(document,'pointerdown',e=>{if(opened&&!e.composedPath().includes(dock))hide();},true);
    scope.listen($('#multi-manage'),'click',hide);
    scope.listen(document,'pointermove',wake,{passive:true});
    scope.listen(panel,'focusin',wake);
    function keydown(e){
      if(opened&&e.key==='Escape'&&!e.defaultPrevented){escape();e.preventDefault();e.stopPropagation();return;}
      if(e.defaultPrevented||document.documentElement.dataset.krDragging||document.fullscreenElement||document.querySelector('dialog[open]')||e.composedPath().some(n=>n.matches?.('textarea,input,select,[contenteditable=true],[role=dialog]')))return;
      if(e.key==='Escape'&&escape()){e.preventDefault();e.stopPropagation();}
    }
    scope.listen(document,'keydown',keydown);
    for(const event of ['keydown','kick-refined-keydown'])scope.listen(panel,event,keydown);
    function fullscreen(){
      const next=!!document.fullscreenElement&&document.fullscreenElement.contains(panel.getRootNode().host);
      if(next===immersive)return;
      immersive=next;panel.dataset.immersive=String(next);
      if(next)wasChat=state().chatVisible;
      chat(state().chat,next?false:wasChat,false);wake();
    }
    scope.listen(document,'fullscreenchange',fullscreen);
    function bind(tile){
      const header=tile.card.querySelector('.multi-tile-header');
      header.dataset.movable=String(!locked);
      if(bound.has(header))return;
      bound.add(header);
      observer.observe(header);
      const controls=tile.card.querySelector('.multi-tile-controls');
      if(controls)observer.observe(controls);
      const local=scope.child(),release=tile.scope.defer(()=>local.dispose());
      local.defer(()=>{observer.unobserve(header);if(controls)observer.unobserve(controls);bound.delete(header);delete header.dataset.movable;delete tile.card.dataset.secondary;release();});
      const button=document.createElement('button'),label=document.createElement('span');
      button.className='studio-promote';button.setAttribute('aria-label','Promote '+tile.slug);
      decorate(label,'focus','Promote '+tile.slug,'Focus');button.append(label);grid.append(button);promotions.set(tile.slug,button);
      local.listen(button,'click',()=>promote(tile.slug));
      local.defer(()=>{button.remove();promotions.delete(tile.slug);});
      let down=null,session=null,moved=false;
      function cancel(){session?.cancel();session=down=null;}
      local.defer(cancel);
      local.listen(header,'dragstart',e=>e.preventDefault());
      local.listen(header,'pointerdown',e=>{
        moved=false;
        if(locked||!e.isPrimary||e.button!==0||e.target.closest('button,a,input'))return;
        down={x:e.clientX,y:e.clientY,id:e.pointerId};header.setPointerCapture(e.pointerId);
      });
      local.listen(header,'pointermove',e=>{
        if(down?.id!==e.pointerId)return;
        if(!moved&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>6){
          moved=true;hide();session=drag(e,tile.slug,header);
        }
        session?.move(e);
      });
      local.listen(header,'pointerup',e=>{
        if(down?.id!==e.pointerId)return;
        session?.finish(e);session=down=null;
      });
      for(const event of ['pointercancel','lostpointercapture'])local.listen(header,event,cancel);
      local.listen(header,'click',e=>{
        if(!moved&&e.detail===1&&tile.card.dataset.secondary==='true'&&!e.target.closest('a,button,input'))promote(tile.slug);
      });
      for(const type of ['keydown','kick-refined-keydown'])local.listen(header,type,e=>{
        if(e.target===header&&e.key==='Enter'){e.preventDefault();promote(tile.slug);}
      });
      header.tabIndex=0;local.defer(()=>header.removeAttribute('tabindex'));
    }
    function arrange(){
      const {tiles,clips,focusKey,state:s,nativeKey,nativeVideo}=get(),all=new Map([...tiles,...clips]);
      const keys=[...s.channels,...clips.keys()],c=config(),width=grid.clientWidth;
      if(!width)return;
      metrics=new Map();
      for(const [key,tile] of all){
        const video=key===nativeKey?nativeVideo:tile.player.querySelector('video');
        const ratio=video?.videoWidth/video?.videoHeight||tile.aspect;
        const aspect=Number.isFinite(ratio)&&ratio>=.25&&ratio<=4?ratio:16/9;
        let chrome=2;
        for(const child of tile.card.children){
          if(child!==tile.player&&child.offsetHeight&&getComputedStyle(child).position!=='absolute')chrome+=child.offsetHeight;
        }
        metrics.set(key,{aspect,chrome});
      }
      const available=immersive?innerHeight-16:Math.max(250,innerHeight-155);
      const pip=c.mode==='pip'&&keys.length===2;
      const solo=collapsed&&c.mode==='cinema';
      tree=c.mode==='custom'&&c.tree&&!clips.size?c.tree:preset(c.mode,keys,focusKey,width,available);
      if(width<540&&keys.length>1&&!solo&&!pip)tree=split('y',featured(c.mode)?[focusKey,...keys.filter(k=>k!==focusKey)]:keys);
      maxHeight=width<540&&!immersive?Infinity:available;
      const box={x:0,y:0,w:width,h:maxHeight};
      let plan=fit(pip||solo?focusKey:tree,box,metrics);
      // Reflow a saved arrangement if a narrower window makes a pane unusable.
      if(!pip&&!solo&&[...plan.panes.values()].some(r=>r.w<144||r.h<104)){
        tree=preset('grid',keys,focusKey,width,available);
        plan=fit(tree,box,metrics);
      }
      if(pip){
        const key=keys.find(k=>k!==focusKey),base=plan.panes.get(focusKey);
        const inset=fit(key,{x:0,y:0,w:base.w*.36,h:base.h*.5},metrics).panes.get(key);
        inset.x=base.x+base.w-inset.w-10;inset.y=base.h-inset.h-10;
        plan.panes.set(key,inset);
      }
      grid.style.setProperty('--studio-height',plan.height+'px');
      panel.style.setProperty('--feed-height',Math.max(320,plan.height)+'px');
      for(const [key,tile] of all){
        const r=plan.panes.get(key);
        if(!r){
          tile.card.style.visibility='hidden';
          if(promotions.has(key))promotions.get(key).hidden=true;
          continue;
        }
        const secondary=featured(c.mode)&&key!==focusKey;
        tile.card.dataset.secondary=String(secondary);
        const promoteButton=promotions.get(key);
        if(promoteButton){
          promoteButton.hidden=!secondary||solo||r.h<104||r.w<100;
          if(!promoteButton.hidden)Object.assign(promoteButton.style,{left:(r.x+5)+'px',top:(r.y+40)+'px',width:(r.w-10)+'px',height:(r.h-89)+'px'});
        }
        tile.card.style.visibility=solo&&secondary?'hidden':'';
        tile.card.style.zIndex=pip&&secondary?'4':'';
        for(const k of ['x','y','w','h'])tile.card.style.setProperty('--s'+k,(r[k]+('xy'.includes(k)?4:-8))+'px');
      }
      position();
    }
    function sync(){
      const {tiles,clips,state:s}=get(),c=config();
      const visible=combined&&s.chatVisible&&tiles.size>0;
      panel.dataset.combined=String(visible);
      if(visible){
        feed??=KickRefinedWorkspaceFeed.create($('.multi-chat-mount'),scope);
        feed.sync(tiles);
      }else{feed?.dispose();feed=null;}
      if(c.mode==='pip'&&(tiles.size!==2||clips.size))c.mode='focus';
      if(s.layout==='focus'&&!featured(c.mode))c.mode='focus';
      if(s.layout!=='focus'&&featured(c.mode))c.mode='grid';
      if(c.mode!=='cinema')collapsed=false;
      for(const tile of tiles.values())bind(tile);
      if(!tiles.size&&!clips.size){
        const empty=grid.querySelector('.multi-empty');
        if(empty)empty.textContent='Drag a channel here or choose Add to start watching.';
      }
      count.textContent=(tiles.size+clips.size)+' / 6';
      const suspended=[...tiles.values()].filter(t=>t.suspended).length;
      count.title=(tiles.size-suspended)+' active streams · '+suspended+' suspended · '+clips.size+' recordings';
      plus.disabled=tiles.size+clips.size>=6;
      decorate(layout,c.mode==='focus'?'focus':'grid','Layout',c.mode==='pip'?'PiP':modes[c.mode]||'Custom');
      collapse.hidden=c.mode!=='cinema';collapse.setAttribute('aria-pressed',String(collapsed));
      collapse.setAttribute('aria-label',collapsed?'Show filmstrip':'Collapse filmstrip');
      arrange();
    }
    function targets(){
      const {tiles,clips}=get(),rect=grid.getBoundingClientRect();
      // Use the same split calculation for the drag outline and the committed layout.
      function project(source,target,side,internal){
        if(!tree||clips.size||side==='center')return null;
        const proposed=place(tree,source,target,side,internal);
        return fit(proposed,{x:rect.left,y:rect.top,w:rect.width,h:maxHeight},metrics).panes;
      }
      return {locked,project,available:6-tiles.size-clips.size,full:tiles.size+clips.size>=6,rect,
        items:clips.size?[]:[...tiles.values()].filter(t=>t.card.style.visibility!=='hidden').sort((a,b)=>Number(b.card.style.zIndex)-Number(a.card.style.zIndex)).map(t=>({key:t.slug,rect:t.card.getBoundingClientRect()}))};
    }
    function drop(key,placement){
      const {tiles,clips,state:s,audio}=get(),{target,side}=placement;
      if(locked)return;
      if(!target)return add(placement.batch||[key]);
      if(!tiles.has(target)||clips.size||key===target||!tree)return;
      const internal=tiles.has(key),replace=side==='center'&&!internal;
      if(!internal&&!replace&&tiles.size>=6)return;
      remember();
      if(internal&&side==='center'&&featured(config().mode)){
        if([target,key].includes(s.focus))focus(target===s.focus?key:target);
        else{s.channels=s.channels.map(k=>k===key?target:k===target?key:k);commit();}
        return;
      }
      const next=place(tree,key,target,side,internal);
      if(replace){
        if(audio.delete(target))audio.add(key);
        if(s.focus===target)s.focus=key;
        if(s.chat===target)s.chat=key;
      }
      s.channels=order(next);
      if(!(replace&&featured(config().mode))){
        config().tree=next;config().mode='custom';s.layout='grid';
      }
      collapsed=false;commit();
    }
    const observer=new ResizeObserver(arrange);observer.observe(stage);
    scope.listen(window,'resize',arrange);wake();
    scope.defer(()=>{
      observer.disconnect();clearTimeout(idleTimer);
      if(immersive)state().chatVisible=wasChat;
      delete panel.dataset.immersive;delete panel.dataset.combined;panel.style.removeProperty('--feed-height');delete stage.dataset.resizing;
      for(const [marker,node] of moved)marker.replaceWith(node);
      input.placeholder='Channel name or Kick URL';input.maxLength=120;
      decorate($('#multi-manage'),'manage','Manage','Manage');
      for(const tile of [...get().tiles.values(),...get().clips.values()]){
        tile.card.style.visibility='';tile.card.style.zIndex='';delete tile.card.dataset.secondary;
        for(const k of 'xywh')tile.card.style.removeProperty('--s'+k);
      }
      grid.style.removeProperty('--studio-height');
      panel.classList.remove('studio');style.remove();dock.remove();formHome.remove();
    });
    return {sync,targets,drop,promote,remember,reset,
      persistentState:()=>immersive?{...state(),chatVisible:wasChat}:state(),
      arrange,
      get hiddenNative(){return collapsed&&config().mode==='cinema'&&get().focusKey!==get().nativeKey;}};
  }
  globalThis.KickRefinedStudio=Object.freeze({create,preset,fit,place});
})();
