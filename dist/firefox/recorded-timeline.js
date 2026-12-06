/* Load recording sprite sheets or sample a muted copy of the video on demand. */
(() => {
  function spriteURL(value) {
    try {
      const url=new URL(value);
      if(url.protocol==='https:'&&url.hostname.endsWith('.kick.com')&&!url.port&&!url.username&&!url.password)return url.href;
    } catch {}
    return '';
  }

  async function storyboard(clip,signal) {
    const response=await fetch(`https://web.kick.com/api/v1/videos/${clip.id}/storyboards`,{
      credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.any([signal,AbortSignal.timeout(2500)])
    });
    if(!response.ok)return null;
    const {interval_secs:interval,count,renditions}=JSON.parse(await KickRefined.readText(response,{signal,maxBytes:512000}));
    if(!Number.isFinite(interval)||interval<=0||!Number.isSafeInteger(count)||count<1||!Array.isArray(renditions))return null;
    const sheetList=renditions.filter(rendition=>{
      if(!rendition)return false;
      const {columns,rows,tile,sheets}=rendition;
      return [columns,rows].every(value=>Number.isInteger(value)&&value>=1&&value<=100)&&
        Number.isFinite(tile?.width)&&tile.width>0&&Number.isFinite(tile?.height)&&tile.height>0&&Array.isArray(sheets)&&sheets.length;
    }).sort((a,b)=>a.tile.width-b.tile.width);
    const rendition=sheetList[0];
    if(!rendition)return null;
    const {columns,rows,sheets,tile}=rendition;
    return time=>{
      const index=Math.min(count-1,Math.round(time/interval)),perSheet=columns*rows;
      const src=spriteURL(sheets[Math.floor(index/perSheet)]);
      return src?{src,columns,column:index%columns,row:Math.floor(index%perSheet/columns),aspect:tile.width/tile.height}:null;
    };
  }

  function legacySheet(source,time) {
    const url=new URL(source);
    if(!url.pathname.endsWith('/media/hls/master.m3u8'))return null;
    const index=Math.floor(time/60),perSheet=250,cell=index%perSheet;
    url.pathname=url.pathname.replace('/hls/master.m3u8',`/thumbnails/thumbnail-sheet-${Math.floor(index/perSheet)}.webp`);
    return {src:url.href,columns:5,column:cell%5,row:Math.floor(cell/5),aspect:180/101};
  }

  function create({frame,clip,getSource,openSampler,signal}) {
    const image=document.createElement('img');image.alt='';image.referrerPolicy='no-referrer';image.hidden=true;
    const canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;canvas.hidden=true;
    frame.append(image,canvas);
    const ctx=canvas.getContext('2d'),failed=new Set();
    let target=null,timer=0,sheets=null,sprite=null,sampler=null,transport=null,sampleTime=null,sampleFailed=false;
    function showImage(){
      if(target===null||!sprite||!image.naturalWidth)return;
      image.hidden=false;canvas.hidden=true;frame.hidden=false;
    }
    image.addEventListener('load',showImage,{signal});
    image.addEventListener('error',()=>{
      const src=image.getAttribute('src');if(src)failed.add(src);
      if(!sprite)return;
      sprite=null;image.hidden=true;
      if(target!==null)sample(target);
    },{signal});
    function draw(){
      if(target===null||!sampler||sampler.seeking||sampler.readyState<2||!sampler.videoWidth||Math.abs(sampler.currentTime-sampleTime)>.2)return;
      canvas.height=Math.round(canvas.width*sampler.videoHeight/sampler.videoWidth);
      ctx.drawImage(sampler,0,0,canvas.width,canvas.height);
      frame.style.aspectRatio=`${canvas.width}/${canvas.height}`;
      frame.hidden=false;canvas.hidden=false;image.hidden=true;
      transport?.stopLoad();
    }
    function seek(){
      if(target===null||!sampler||!Number.isFinite(sampler.duration)||sampler.duration<=0)return;
      sampleTime=Math.min(Math.floor(target*2)/2,Math.max(0,sampler.duration-.08));
      if(Math.abs(sampler.currentTime-sampleTime)>.04){
        sampler.currentTime=sampleTime;
        let buffered=false;
        for(let i=0;i<sampler.buffered.length;i++)if(sampleTime>=sampler.buffered.start(i)&&sampleTime<sampler.buffered.end(i)){buffered=true;break;}
        if(!buffered)transport?.startLoad(sampleTime);
      }else draw();
    }
    function sample(time){
      if(!ctx||sampleFailed)return;
      if(sampler){
        if(!Number.isFinite(sampler.duration))transport?.startLoad(time);
        else seek();
        return;
      }
      const source=getSource();if(!source)return;
      sampler=document.createElement('video');sampler.muted=true;sampler.playsInline=true;sampler.preload='auto';
      sampler.addEventListener('loadedmetadata',seek,{signal});
      sampler.addEventListener('loadeddata',draw,{signal});
      sampler.addEventListener('seeked',draw,{signal});
      sampler.addEventListener('error',()=>{sampleFailed=true;frame.hidden=true;},{signal,once:true});
      openSampler(sampler,source,time,signal).then(player=>{
        if(signal.aborted)return;
        transport=player;
        if(target===null)transport?.stopLoad();else seek();
      }).catch(()=>{sampleFailed=true;});
    }
    async function render(time){
      const source=getSource();if(!source)return;
      let next=null;
      if(clip.kind==='vod'){
        sheets??=storyboard(clip,signal).catch(()=>null);
        const getSheet=await sheets;
        if(signal.aborted||target!==time)return;
        next=getSheet?.(time)||legacySheet(source,time);
      }
      if(next&&!failed.has(next.src)){
        sprite=next;canvas.hidden=true;
        frame.style.aspectRatio=String(next.aspect);
        image.style.cssText=`width:${next.columns*100}%;left:${-next.column*100}%;top:${-next.row*100}%`;
        if(image.getAttribute('src')!==next.src){image.hidden=true;frame.hidden=true;image.src=next.src;}
        else if(image.complete)showImage();
      }else sample(time);
    }
    function hide(){
      clearTimeout(timer);target=null;sprite=null;frame.hidden=true;
      transport?.stopLoad();
    }
    signal.addEventListener('abort',()=>{
      hide();image.removeAttribute('src');
      if(sampler){sampler.removeAttribute('src');sampler.load();}
    },{once:true});
    return {show(time){
      if(target===time)return;
      target=time;clearTimeout(timer);timer=setTimeout(()=>void render(time),120);
    },hide};
  }

  globalThis.KickRefinedRecordedTimeline=Object.freeze({create});
})();
