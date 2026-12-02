/* The preview and workspace share the same MP4 download control. */
(() => {
  const styles=`
    .download{position:relative}
    .download-with-label::before{content:"";width:14px}
    .download-size{visibility:hidden}
    .download-content{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:6px;pointer-events:none}
    .download-content svg{flex:none;overflow:visible}
    .download-icon,.download-ring,.download-check,.download-error,.download-label{transition:opacity .18s ease,transform .22s ease}
    .download-ring,.download-check,.download-error,.download-label{opacity:0}
    .download-icon,.download-ring,.download-check,.download-error{transform-origin:12px 12px}
    .download-ring,.download-check{color:#8ed9a6}
    .download-error{color:#ed9c9c}
    .download-labels{position:relative;display:grid;place-items:center}
    .download-label{position:absolute;grid-area:1/1;text-align:center;transform:translateY(2px);visibility:hidden;transition:opacity .18s ease,transform .22s ease,visibility 0s linear .18s}
    .download[data-state] .download-icon{opacity:0;transform:translateY(2px)}
    .download:not([data-state]) .download-idle,.download[data-state="downloading"] .download-downloading,.download[data-state="processing"] .download-processing,.download[data-state="complete"] .download-complete,.download[data-state="failed"] .download-failed{position:relative;opacity:1;visibility:visible;transform:none;transition-delay:0s}
    .download[data-state] .download-content{gap:4px}
    .download-arc{stroke-dasharray:100;stroke-dashoffset:var(--download-remaining,70);transition:stroke-dashoffset .23s cubic-bezier(.22,.61,.36,1)}
    .download-spinner{transform-origin:12px 12px}
    .download[data-state="downloading"] .download-ring,.download[data-state="processing"] .download-ring{opacity:1}
    .download[data-state="downloading"]:not([data-progress]) .download-spinner,.download[data-state="processing"] .download-spinner{animation:download-spin .85s linear infinite}
    .download[data-state="processing"] .download-arc{stroke-dashoffset:70}
    .download[data-state="complete"]{cursor:default}
    .download[data-state="complete"] .download-spinner{animation:download-spin .85s linear infinite paused}
    .download[data-state="complete"] .download-ring{transform:scale(.76);transition:opacity .23s ease .04s,transform .27s ease}
    .download[data-state="complete"] .download-arc{stroke-dashoffset:0}
    .download-check path{stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset .26s ease}
    .download[data-state="complete"] .download-check,.download[data-state="failed"] .download-error{opacity:1}
    .download[data-state="complete"] .download-check path{stroke-dashoffset:0;transition-delay:.09s}
    .download-announcement{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
    @keyframes download-spin{to{transform:rotate(360deg)}}
    @media(prefers-reduced-motion:reduce){.download *{animation:none!important;transition:none!important}}
  `;
  function create({clip,getTitle,signal,compact=false}){
    const button=document.createElement('button');
    button.type='button';button.className=compact?'download':'download download-with-label';button.disabled=true;
    button.innerHTML=`${compact?'':'<span class="download-size" aria-hidden="true">Download</span>'}
      <span class="download-content" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
            <path class="download-icon" d="M12 3v12m-5-5 5 5 5-5M5 16v5h14v-5"/>
            <g class="download-ring" stroke-width="2">
              <circle cx="12" cy="12" r="8.5" opacity=".22"/>
              <g class="download-spinner"><circle class="download-arc" cx="12" cy="12" r="8.5" pathLength="100" transform="rotate(-90 12 12)" stroke-linecap="round"/></g>
            </g>
            <g class="download-check"><path d="m5.5 12.5 4.2 4.2 8.8-9.4" pathLength="1" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g>
            <g class="download-error" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 8v4.5m0 3.3v.2"/></g>
          </svg>
        ${compact?'':`
          <span class="download-labels">
            <span class="download-label download-idle">Download</span>
            <span class="download-label download-downloading">Downloading</span>
            <span class="download-label download-processing">Processing</span>
            <span class="download-label download-complete">Downloaded</span>
            <span class="download-label download-failed">Retry</span>
          </span>`}
      </span>`;
    const announcement=document.createElement('span');
    announcement.className='download-announcement';announcement.setAttribute('role','status');
    let data=null,request=null,resetTimer=0;
    function setState(state,error=''){
      const labels={idle:'Download clip',downloading:'Cancel clip download',processing:'Cancel clip download',complete:'Clip downloaded',failed:'Retry clip download'};
      const status={idle:'',downloading:'Downloading clip.',processing:'Processing MP4.',complete:'Clip downloaded.',failed:error};
      if(state==='idle')delete button.dataset.state;else button.dataset.state=state;
      button.removeAttribute('data-progress');button.style.removeProperty('--download-remaining');
      button.setAttribute('aria-label',labels[state]);button.setAttribute('aria-disabled',state==='complete'?'true':'false');
      button.title=error||(state==='idle'?'Download clip as MP4':labels[state]);announcement.textContent=status[state];
    }
    setState('idle');
    signal.addEventListener('abort',()=>{request?.abort();clearTimeout(resetTimer);},{once:true});
    button.addEventListener('click',async()=>{
      if(request){request.abort();return;}
      if(!data?.src||button.dataset.state==='complete')return;
      const source=data,controller=request=new AbortController();
      setState('downloading');
      try{
        if(!globalThis.KickRefinedClipDownload)await KickRefined.loadFeature('clip-download.js');
        controller.signal.throwIfAborted();
        const blob=await KickRefinedClipDownload.download(source,clip,{
          signal:controller.signal,
          onProgress(value){
            if(controller.signal.aborted)return;
            button.dataset.progress=String(value);button.style.setProperty('--download-remaining',String(100-value));
          },
          onProcessing(){if(!controller.signal.aborted)setState('processing');}
        });
        controller.signal.throwIfAborted();
        if(!button.isConnected)return;
        const url=URL.createObjectURL(blob),link=document.createElement('a');
        link.href=url;link.download=KickRefinedClipTools.filename(clip,getTitle());
        button.getRootNode().append(link);setTimeout(()=>URL.revokeObjectURL(url),30000);
        try{link.click();}finally{link.remove();}
        setState('complete');resetTimer=setTimeout(()=>setState('idle'),2000);
      }catch(error){
        if(signal.aborted)return;
        if(controller.signal.aborted)setState('idle');
        else setState('failed',error?.name==='AbortError'?'Clip download timed out. Try again.':error?.message||'Could not download this clip. Try again.');
      }finally{request=null;}
    },{signal});
    return {button,announcement,setData(value){data=value;button.disabled=!value?.src;}};
  }
  globalThis.KickRefinedClipDownloadControl=Object.freeze({create,styles});
})();
