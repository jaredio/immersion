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
    const canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;canvas.hidden=true;
    frame.append(canvas);
    const ctx=canvas.getContext('2d'),failed=new Set();
    let target=null,lookup,loadingStoryboard=false;
    let currentImage=null,recentImage=null,incoming=null;
    let sampler=null,transport=null,sampleTime=null,drawnTime=null,sampling=false,restartSampler=false,sampleFailed=false;

    function showSprite(cell,image){
      if(currentImage!==image){
        recentImage=currentImage;
        currentImage?.remove();currentImage=image;frame.prepend(image);
      }
      frame.style.aspectRatio=String(cell.aspect);
      const left=`${-cell.column*100}%`,top=`${-cell.row*100}%`;
      if(image.style.left!==left||image.style.top!==top||!image.style.width){
        image.style.cssText=`width:${cell.columns*100}%;left:${left};top:${top}`;
      }
      image.hidden=false;canvas.hidden=true;frame.hidden=false;
    }
    function sprite(cell){
      const cached=currentImage?.src===cell.src?currentImage:recentImage?.src===cell.src?recentImage:null;
      if(cached){showSprite(cell,cached);return;}
      if(incoming)return;
      // Keep the current tile visible while another sheet loads. Re-read the
      // cursor on completion so a slow response never jumps to an old position.
      const image=document.createElement('img');image.alt='';image.referrerPolicy='no-referrer';
      incoming=image;
      image.addEventListener('load',()=>{incoming=null;recentImage=image;render();},{once:true,signal});
      image.addEventListener('error',()=>{incoming=null;failed.add(cell.src);render();},{once:true,signal});
      image.src=cell.src;
    }
    function showCanvas(){
      frame.style.aspectRatio=`${canvas.width}/${canvas.height}`;
      if(currentImage)currentImage.hidden=true;
      frame.hidden=false;canvas.hidden=false;
    }
    function draw(){
      if(!sampling||sampleTime===null||sampler.seeking||sampler.readyState<2||!sampler.videoWidth||Math.abs(sampler.currentTime-sampleTime)>.05)return;
      canvas.height=Math.round(canvas.width*sampler.videoHeight/sampler.videoWidth);
      ctx.drawImage(sampler,0,0,canvas.width,canvas.height);
      drawnTime=sampleTime;sampleTime=null;
      showCanvas();seek();
    }
    function seek(){
      if(!sampling||!Number.isFinite(sampler.duration)||sampler.duration<=0||sampler.seeking&&sampleTime!==null)return;
      const time=Math.min(Math.floor(target*4)/4,Math.max(0,sampler.duration-.08));
      if(time===drawnTime){showCanvas();return;}
      if(time===sampleTime)return;
      sampleTime=time;
      if(sampler.seeking||Math.abs(sampler.currentTime-time)>.04)sampler.currentTime=time;
      if(transport){
        let buffered=false;
        for(let i=0;i<sampler.buffered.length;i++)if(time>=sampler.buffered.start(i)&&time<sampler.buffered.end(i)){buffered=true;break;}
        if(!buffered){transport.startLoad(time);restartSampler=false;}
      }
      draw();
    }
    function stopSampling(){
      if(!sampling)return;
      sampling=false;sampleTime=null;
      transport?.stopLoad();restartSampler=!!transport;
    }
    function sample(time,source){
      if(!ctx||sampleFailed)return;
      sampling=true;
      if(sampler){
        if(restartSampler&&!Number.isFinite(sampler.duration)){transport.startLoad(time);restartSampler=false;}
        seek();
        return;
      }
      sampler=document.createElement('video');sampler.muted=true;sampler.playsInline=true;sampler.preload='auto';
      sampler.addEventListener('loadedmetadata',seek,{signal});
      sampler.addEventListener('loadeddata',draw,{signal});
      sampler.addEventListener('seeked',draw,{signal});
      sampler.addEventListener('error',()=>{sampleFailed=true;if(sampling)frame.hidden=true;},{signal,once:true});
      openSampler(sampler,source,time,signal).then(player=>{
        if(signal.aborted)return;
        transport=player;
        if(!sampling){transport?.stopLoad();restartSampler=!!transport;}else seek();
      }).catch(()=>{sampleFailed=true;});
    }
    function render(){
      const source=getSource();if(target===null||!source)return;
      if(clip.kind==='vod'){
        if(lookup===undefined){
          if(!loadingStoryboard){
            loadingStoryboard=true;
            storyboard(clip,signal).catch(()=>null).then(result=>{lookup=result;if(!signal.aborted)render();});
          }
          return;
        }
        const next=lookup?.(target)||legacySheet(source,target);
        if(next&&!failed.has(next.src)){stopSampling();sprite(next);return;}
      }
      sample(target,source);
    }
    function hide(){
      target=null;frame.hidden=true;stopSampling();
    }
    signal.addEventListener('abort',()=>{
      hide();incoming?.removeAttribute('src');currentImage?.removeAttribute('src');recentImage?.removeAttribute('src');
      if(sampler){sampler.removeAttribute('src');sampler.load();}
    },{once:true});
    return {show(time){
      if(target===time)return;
      target=time;render();
    },hide};
  }

  globalThis.KickRefinedRecordedTimeline=Object.freeze({create});
})();
