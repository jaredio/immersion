/* Workspace-style playback controls for clips and recordings. */
(() => {
  const css=`
    [data-kr-recorded-controls]{position:absolute!important;z-index:2;inset:auto 0 0;width:100%;touch-action:manipulation}
    [data-kr-recorded-controls] [hidden]{display:none!important}
    .recorded-timeline{position:relative;height:16px;display:flex;align-items:center}
    .recorded-track{position:absolute;inset:calc(50% - 2px) 0 auto;height:4px;border-radius:3px;overflow:hidden;background:#ffffff35;pointer-events:none}
    .recorded-track span{position:absolute;height:100%;background:#ffffff58}
    .recorded-track::after{content:'';position:absolute;inset:0 auto 0 0;width:var(--played,0%);background:var(--clip-accent)}
    .recorded-timeline input{appearance:none;position:relative;display:block;width:100%;height:16px;margin:0;touch-action:none;background:transparent;cursor:pointer}
    .recorded-timeline input:focus-visible{outline:2px solid var(--clip-accent);outline-offset:2px;border-radius:4px}
    .recorded-timeline input::-webkit-slider-thumb{appearance:none;width:10px;height:10px;border-radius:50%;background:var(--clip-accent)}
    .recorded-timeline input::-moz-range-thumb{width:10px;height:10px;border:0;border-radius:50%;background:var(--clip-accent)}
    .recorded-hover{position:absolute;bottom:100%;left:0;width:max-content;max-width:100%;display:grid;justify-items:center;gap:4px;pointer-events:none;font-variant-numeric:tabular-nums;transform:translateX(clamp(0px,calc(var(--hover-x) - 50%),calc(var(--timeline-width) - 100%)))}
    .recorded-frame{position:relative;width:clamp(74px,26cqw,160px);aspect-ratio:16/9;overflow:hidden;border:1px solid #ffffff45;border-radius:7px;background:#09090b}
    .recorded-frame img{position:absolute;max-width:none;height:auto}.recorded-frame canvas{display:block;width:100%;height:100%}
    .recorded-hover output{padding:1px 5px;border-radius:4px;background:#121216;color:#f4f4fa;font-size:11px}
    .recorded-time{color:#c9c9d4;white-space:nowrap;font-variant-numeric:tabular-nums}
    .recorded-settings{position:absolute;right:8px;bottom:100%;min-width:142px;display:grid;gap:8px;padding:10px;border:1px solid #ffffff26;border-radius:8px;background:#1c1c23;color:#ededf5}
    .recorded-settings label{display:flex;justify-content:space-between;align-items:center;gap:9px}.recorded-settings select{font:inherit;color:inherit;background:#2b2b34;border:1px solid #ffffff26;border-radius:4px}
    @container kr-player (max-width:320px){.recorded-time-total{display:none}}
  `;

  function clock(time) {
    const seconds=Math.max(0,Math.floor(time)),tail=String(seconds%60).padStart(2,'0');
    if(seconds<3600)return `${Math.floor(seconds/60)}:${tail}`;
    return `${Math.floor(seconds/3600)}:${String(Math.floor(seconds/60)%60).padStart(2,'0')}:${tail}`;
  }

  function create({video,surface,clip,getSource,getHls,openSampler,fullscreen}) {
    const abort=new AbortController(),{signal}=abort;
    const {icon,styles}=KickRefinedPlayerControls;
    const sheet=document.createElement('style');sheet.textContent=styles+css;
    const bar=document.createElement('div');bar.dataset.krUnifiedBar='';bar.dataset.krRecordedControls='';
    const timeline=document.createElement('div');timeline.className='recorded-timeline';timeline.dataset.krNativeTimeline='';
    const track=document.createElement('div');track.className='recorded-track';track.setAttribute('aria-hidden','true');
    const seek=document.createElement('input');seek.type='range';seek.min='0';seek.max='0';seek.step='any';seek.disabled=true;seek.setAttribute('aria-label','Seek');
    const hover=document.createElement('div');hover.className='recorded-hover';hover.hidden=true;hover.setAttribute('aria-hidden','true');
    const frame=document.createElement('div');frame.className='recorded-frame';frame.hidden=true;
    const hoverTime=document.createElement('output');hover.append(frame,hoverTime);timeline.append(track,seek,hover);
    const frames=KickRefinedRecordedTimeline.create({frame,clip,getSource,openSampler,signal});
    const row=document.createElement('div');row.dataset.krUnifiedRow='';
    const button=(key,label,action)=>{
      const node=document.createElement('button');node.type='button';node.dataset.krAction=key;
      labelButton(node,label,key);node.addEventListener('click',action,{signal});row.append(node);return node;
    };
    function labelButton(node,label,glyph){
      if(node.title===label)return;
      node.title=label;node.setAttribute('aria-label',label);node.innerHTML=icon(glyph);
    }
    function toggle(){if(video.paused)void video.play().catch(()=>{});else video.pause();}
    const play=button('play','Play',toggle);
    let lastVolume=video.volume||1;
    const mute=button('sound','Mute',()=>{const silent=video.muted||video.volume===0;if(video.volume===0)video.volume=lastVolume;video.muted=!silent;});
    const volume=document.createElement('input');volume.type='range';volume.min='0';volume.max='100';volume.dataset.krVolume='';volume.setAttribute('aria-label','Volume');
    volume.addEventListener('input',()=>{video.volume=Number(volume.value)/100;video.muted=video.volume===0;},{signal});row.append(volume);
    const time=document.createElement('span');time.className='recorded-time';const elapsed=document.createElement('span'),total=document.createElement('span');total.className='recorded-time-total';time.append(elapsed,total);row.append(time);
    const spacer=document.createElement('span');spacer.dataset.krControlSpacer='';row.append(spacer);
    const settings=document.createElement('div');settings.className='recorded-settings';settings.hidden=true;
    const field=label=>{const wrapper=document.createElement('label'),select=document.createElement('select');wrapper.append(label,select);settings.append(wrapper);return select;};
    const speed=field('Speed');for(const rate of [.5,.75,1,1.25,1.5,1.75,2])speed.add(new Option(`${rate}×`,rate));
    speed.addEventListener('change',()=>{video.playbackRate=Number(speed.value);},{signal});
    const quality=field('Quality');quality.addEventListener('change',()=>{const hls=getHls();if(hls)hls.currentLevel=Number(quality.value);},{signal});
    const settingsButton=button('settings','Settings',()=>{
      settings.hidden=!settings.hidden;settingsButton.setAttribute('aria-expanded',String(!settings.hidden));
      if(!settings.hidden){hide();updateSettings();speed.focus();}
    });
    settingsButton.setAttribute('aria-expanded','false');
    function updateSettings(){
      const hls=getHls(),levels=hls?.levels||[];
      quality.parentElement.hidden=levels.length<2;
      if(levels.length>=2){
        quality.replaceChildren(new Option('Auto','-1'),...levels.map((level,index)=>new Option(level.height?`${level.height}p`:`${Math.round(level.bitrate/1000)} kbps`,index)));
        quality.value=String(hls.manualLevel);
      }
      speed.value=String(video.playbackRate);
    }
    function settingsKey(event){
      if(event.key!=='Escape')return;
      event.preventDefault();event.stopPropagation();settings.hidden=true;settingsButton.setAttribute('aria-expanded','false');settingsButton.focus();
    }
    if(document.pictureInPictureEnabled&&video.requestPictureInPicture)button('pip','Picture in picture',()=>{
      void (document.pictureInPictureElement===video?document.exitPictureInPicture():video.requestPictureInPicture()).catch(()=>{});
    });
    button('fullscreen','Fullscreen',fullscreen);
    row.append(settings);bar.append(timeline,row);surface.append(sheet,bar);
    video.controls=false;video.tabIndex=0;

    const duration=()=>Number.isFinite(video.duration)&&video.duration>0?video.duration:0;
    let ranges='';
    function update(){
      const length=duration(),current=video.currentTime;
      seek.disabled=!length;seek.max=String(length);seek.value=String(current);
      seek.setAttribute('aria-valuetext',`${clock(current)} of ${clock(length)}`);
      const position=clock(current),end=` / ${clock(length)}`;
      if(elapsed.textContent!==position)elapsed.textContent=position;
      if(total.textContent!==end)total.textContent=end;
      track.style.setProperty('--played',`${length?100*current/length:0}%`);
      const buffered=[];
      if(length)for(let index=0;index<video.buffered.length;index++)buffered.push([100*video.buffered.start(index)/length,100*video.buffered.end(index)/length]);
      const next=JSON.stringify(buffered);
      if(ranges!==next){
        ranges=next;
        track.replaceChildren(...buffered.map(([start,end])=>{
          const span=document.createElement('span');span.style.left=`${start}%`;span.style.width=`${end-start}%`;return span;
        }));
      }
      labelButton(play,video.paused?'Play':'Pause',video.paused?'play':'pause');
      const silent=video.muted||video.volume===0;
      if(video.volume>0)lastVolume=video.volume;
      labelButton(mute,silent?'Unmute':'Mute',silent?'mute':'sound');volume.value=String(Math.round((silent?0:video.volume)*100));
    }
    function show(fraction){
      const length=duration();if(!length)return;
      const target=length*fraction,width=timeline.clientWidth,center=width*fraction;
      hoverTime.value=clock(target);hover.hidden=false;
      hover.style.setProperty('--hover-x',`${center}px`);hover.style.setProperty('--timeline-width',`${width}px`);
      frames.show(Math.min(target,Math.max(0,length-.05)));
    }
    let pointerFrame=0,pointerX=0;
    function hide(){cancelAnimationFrame(pointerFrame);pointerFrame=0;hover.hidden=true;frames.hide();}
    seek.addEventListener('input',()=>{video.currentTime=Number(seek.value);show(video.currentTime/duration());},{signal});
    timeline.addEventListener('pointermove',event=>{
      if(event.pointerType==='touch')return;
      pointerX=event.clientX;
      if(!pointerFrame)pointerFrame=requestAnimationFrame(()=>{
        pointerFrame=0;
        const box=seek.getBoundingClientRect();if(box.width)show(Math.max(0,Math.min(1,(pointerX-box.left)/box.width)));
      });
    },{signal});
    for(const type of ['pointerleave','focusout','pointercancel'])timeline.addEventListener(type,hide,{signal});
    video.addEventListener('click',toggle,{signal});
    function videoKey(event){
      if(event.altKey||event.ctrlKey||event.metaKey)return;
      if(event.key===' '||event.key.toLowerCase()==='k'){event.preventDefault();toggle();}
      if(event.key.toLowerCase()==='f'){event.preventDefault();fullscreen();}
      if((event.key==='ArrowLeft'||event.key==='ArrowRight')&&duration()){
        event.preventDefault();video.currentTime=Math.min(duration(),Math.max(0,video.currentTime+(event.key==='ArrowLeft'?-5:5)));
      }
    }
    for(const type of ['keydown','kick-refined-keydown']){
      settings.addEventListener(type,settingsKey,{signal});
      video.addEventListener(type,videoKey,{signal});
    }
    for(const type of ['loadedmetadata','durationchange','progress','timeupdate','seeked','play','pause','ended','volumechange'])video.addEventListener(type,update,{signal});
    update();
    return {destroy(){cancelAnimationFrame(pointerFrame);abort.abort();bar.remove();sheet.remove();}};
  }

  globalThis.KickRefinedRecordedPlayer=Object.freeze({create});
})();
