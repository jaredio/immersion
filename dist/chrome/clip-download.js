/* Bounded download of a complete public clip. */
(() => {
  const maxBytes=256*1024*1024,maxDuration=600,partLimit=64*1024*1024;
  function resource(value,base,id){const url=new URL(value,base);if(!KickRefinedClips.mediaURL(url.href,id))throw Error('Unsupported clip media address.');return url.href;}
  function range(value,previous,url){
    const match=/^(\d+)(?:@(\d+))?$/.exec(value||'');if(!match)throw Error('Invalid clip byte range.');
    const length=Number(match[1]),start=match[2]===undefined?(previous?.url===url?previous.end+1:NaN):Number(match[2]),end=start+length-1;
    if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(end)||length<1||length>maxBytes)throw Error('Invalid clip byte range.');return {url,start,end};
  }
  function playlist(text,base,id){
    if(typeof text!=='string'||text.length>1048576||!text.trimStart().startsWith('#EXTM3U'))throw Error('Invalid clip playlist.');
    const lines=text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean),variants=[],segments=[];
    let bandwidth=null,pendingRange=null,previous=null,init=null,duration=0;
    for(const line of lines){
      if(line.startsWith('#EXT-X-STREAM-INF:')){bandwidth=Number(/(?:^|,)BANDWIDTH=(\d+)/.exec(line.split(':').slice(1).join(':'))?.[1])||0;continue;}
      if(line.startsWith('#EXT-X-KEY:')&&!/METHOD=NONE(?:,|$)/.test(line))throw Error('Encrypted clips cannot be downloaded here.');
      if(line.startsWith('#EXT-X-MEDIA:')&&/TYPE=AUDIO/.test(line)&&/URI=/.test(line))throw Error('This clip uses a separate audio track. Open it on Kick to download.');
      if(line==='#EXT-X-DISCONTINUITY')throw Error('This clip has multiple media timelines. Open it on Kick to download.');
      if(line.startsWith('#EXTINF:')){const seconds=Number(line.slice(8).split(',')[0]);if(!Number.isFinite(seconds)||seconds<=0)throw Error('Invalid clip duration.');duration+=seconds;}
      if(line.startsWith('#EXT-X-BYTERANGE:'))pendingRange=line.slice(17);
      if(line.startsWith('#EXT-X-MAP:')){const uri=/URI="([^"]+)"/.exec(line)?.[1];if(!uri)throw Error('Invalid MP4 initialization.');const url=resource(uri,base,id),raw=/BYTERANGE="([^"]+)"/.exec(line)?.[1],next={url,range:raw?range(raw,null,url):null};if(init&&JSON.stringify(init)!==JSON.stringify(next))throw Error('Clip initialization changed.');init=next;}
      if(line.startsWith('#'))continue;
      const url=resource(line,base,id);
      if(bandwidth!==null){variants.push({url,bandwidth});bandwidth=null;continue;}
      const bytes=pendingRange?range(pendingRange,previous,url):null;segments.push({url,range:bytes});previous=bytes;pendingRange=null;
    }
    if(variants.length)return {variant:variants.sort((a,b)=>b.bandwidth-a.bandwidth)[0].url};
    if(!lines.includes('#EXT-X-ENDLIST')||!segments.length||segments.length>400||duration>maxDuration)throw Error('Only completed clips up to ten minutes can be downloaded.');
    return {segments,init,duration};
  }
  async function bytes(response,limit,signal,onRead){
    if(!response.ok)throw Error(`Clip download failed (${response.status}).`);
    const length=Number(response.headers.get('content-length'));
    const measurable=length>0&&!response.headers.get('content-encoding');
    if(length>limit){void response.body?.cancel().catch(()=>{});throw Error('Clip download is too large.');}
    signal.throwIfAborted();
    if(!response.body)throw Error('Clip download returned no media.');
    const reader=response.body.getReader(),parts=[];let size=0;
    const cancel=()=>{void reader.cancel().catch(()=>{});};
    signal.addEventListener('abort',cancel,{once:true});
    try{
      while(true){
        const {done,value}=await reader.read();signal.throwIfAborted();if(done)break;
        size+=value.byteLength;if(size>limit)throw Error('Clip download is too large.');
        parts.push(value);if(measurable&&size<=length)onRead?.(size/length);
      }
    }finally{signal.removeEventListener('abort',cancel);cancel();reader.releaseLock();}
    if(!size)throw Error('Clip download returned no media.');
    return new Blob(parts);
  }
  async function exportInWorker(source,isMP4,expectedDuration,signal){
    if(typeof Worker!=='function')return null;
    const url=KickRefined.api.runtime.getURL('clip-remux-worker.mjs');
    let worker,entry,timer,cancel;
    try{
      // A blob entry inherits the content document's origin. The packaged module
      // and its dependencies are served by the extension.
      entry=URL.createObjectURL(new Blob(['import '+JSON.stringify(url)],{type:'text/javascript'}));
      worker=new Worker(entry,{type:'module'});
      return await new Promise((resolve,reject)=>{
        let started=false;
        cancel=()=>reject(signal.reason);
        signal.addEventListener('abort',cancel,{once:true});
        if(signal.aborted){cancel();return;}
        timer=setTimeout(()=>resolve(null),5000);
        worker.onerror=event=>{event.preventDefault();if(started)reject(Error('Clip processing stopped.'));else resolve(null);};
        worker.onmessage=({data})=>{
          if(data.ready&&!started){
            clearTimeout(timer);started=true;
            worker.postMessage({source,isMP4,expectedDuration});
          }else if(started){
            if(data.blob)resolve(data.blob);
            else reject(Error(data.error||'Could not save this clip.'));
          }
        };
      });
    }catch(error){
      if(worker||signal.aborted)throw error;
      return null;
    }finally{
      signal.removeEventListener('abort',cancel);clearTimeout(timer);worker?.terminate();
      if(entry)URL.revokeObjectURL(entry);
    }
  }
  async function download(data,clip,{signal,onProgress=()=>{},onProcessing=()=>{}}){
    const controller=new AbortController(),stop=()=>controller.abort(signal.reason),timer=setTimeout(()=>controller.abort(),120000);signal.addEventListener('abort',stop,{once:true});if(signal.aborted)stop();
    let previousProgress=-1;
    const progress=fraction=>{
      const value=Math.floor(fraction*100);
      if(value>previousProgress){previousProgress=value;onProgress(value);}
    };
    try{
      const parts=[];let remaining=maxBytes;
      const read=async(url,{binary=false,partRange=null,onRead}={})=>{
        controller.signal.throwIfAborted();resource(url,url,clip.id);
        const headers=partRange?{Range:`bytes=${partRange.start}-${partRange.end}`}:{},response=await fetch(url,{signal:controller.signal,headers,credentials:'omit',referrerPolicy:'no-referrer'});
        if(!response.ok)throw Error(`Clip download failed (${response.status}).`);
        if(!binary)return KickRefined.readText(response,{maxBytes:1048576,signal:controller.signal});
        const limit=partRange&&response.status===200?partLimit:Math.min(remaining,partLimit);
        let part=await bytes(response,limit,controller.signal,onRead);
        if(partRange){const size=partRange.end-partRange.start+1;if(response.status===200){if(part.size<=partRange.end)throw Error('Incomplete clip byte range.');part=part.slice(partRange.start,partRange.end+1);}else if(response.status!==206||part.size!==size||response.headers.get('content-range')?.split('/')[0]!==`bytes ${partRange.start}-${partRange.end}`)throw Error('Incomplete clip byte range.');}
        remaining-=part.size;if(remaining<0)throw Error('Clip download is too large.');
        return part;
      };
      let isMP4=/\.mp4(?:\?|$)/i.test(data.src),expectedDuration=data.duration||0;
      if(isMP4){
        parts.push(await read(data.src,{binary:true,onRead:progress}));
      }else{
        let url=data.src,parsed;
        for(let depth=0;depth<4;depth++){parsed=playlist(await read(url),url,clip.id);if(!parsed.variant)break;url=parsed.variant;}
        if(!parsed.segments)throw Error('Clip playlist is too deeply nested.');
        isMP4=!!parsed.init;expectedDuration=parsed.duration||expectedDuration;
        if(parsed.init)parts.push(await read(parsed.init.url,{binary:true,partRange:parsed.init.range}));
        const {segments}=parsed;
        let completed=0;
        for(let i=0;i<segments.length;){
          controller.signal.throwIfAborted();
          // Reserve up to one response limit per concurrent fetch. The playlist
          // order is preserved even when the fragments arrive out of order.
          const count=Math.max(1,Math.min(4,Math.floor(remaining/partLimit)));
          const batch=segments.slice(i,i+count);
          parts.push(...await Promise.all(batch.map(async ({url,range})=>{
            const part=await read(url,{binary:true,partRange:range});
            progress(++completed/segments.length);
            return part;
          })));
          i+=batch.length;
        }
      }
      controller.signal.throwIfAborted();
      onProcessing();
      const source=new Blob(parts);
      parts.length=0;
      const workerResult=await exportInWorker(source,isMP4,expectedDuration,controller.signal);
      if(workerResult)return workerResult;
      const load=path=>import(KickRefined.api.runtime.getURL(path));
      const [{exportMP4},media]=await Promise.all([load('clip-remux.mjs'),load('vendor/mediabunny.mjs')]);
      return await exportMP4(media,source,isMP4,expectedDuration,controller.signal);
    }catch(error){
      controller.abort(error);
      throw error;
    }finally{clearTimeout(timer);signal.removeEventListener('abort',stop);}
  }
  globalThis.KickRefinedClipDownload=Object.freeze({playlist,download});
})();
