/* Public clip metadata and timestamped chat replay data. */
(() => {
  function image(value){try{const url=new URL(value);return url.protocol==='https:'&&url.hostname.endsWith('.kick.com')&&!url.username&&!url.password&&!url.port?url.href:'';}catch{return '';}}
  function replayAnchor(id,start){
    const channelId=typeof id==='string'&&/^\d+$/.test(id)?Number(id):id;
    if(!Number.isSafeInteger(channelId)||channelId<=0||typeof start!=='string')return null;
    // Legacy VOD metadata uses a UTC datetime with a space instead of a timezone.
    const normalized=/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:\.\d+)?$/.test(start)?start.replace(' ','T')+'Z':start;
    const startedAt=/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(normalized)?Date.parse(normalized):NaN;
    return Number.isFinite(startedAt)&&startedAt>0?{channelId,startedAt}:null;
  }
  function details(data,clip){
    const channel=data.channel,match=typeof channel?.slug==='string'&&channel.slug.toLowerCase()===clip.channel.toLowerCase();
    return {channelName:match&&typeof channel.username==='string'?channel.username.slice(0,80):clip.channel,channelImage:match?image(channel.profile_picture):'',replay:replayAnchor(data.channel_id||channel?.id,data.started_at)};
  }
  function filename(clip,title){return `${clip.channel}-${typeof title==='string'?title:'clip'}`.replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g,'').replace(/[. ]+$/g,'').slice(0,130)+'-'+clip.id+'.mp4';}
  function messages(body,replay,duration){
    if(!Array.isArray(body?.data?.messages))throw Error('Chat replay is unavailable.');
    const seen=new Set(),out=[];
    for(const value of body.data.messages.slice(0,5000)){
      if(!value||typeof value!=='object'||typeof value.created_at!=='string')continue;
      const at=Date.parse(value.created_at),time=(at-replay.startedAt)/1000;
      if(!Number.isFinite(time)||time<0||time>duration||typeof value.content!=='string'||!['message','reply'].includes(value.type||'message'))continue;
      const id=typeof value.id==='string'?value.id.slice(0,100):`${at}:${value.sender?.id}:${value.content.slice(0,100)}`;if(seen.has(id))continue;seen.add(id);
      out.push({id,time,content:value.content.slice(0,4000),name:typeof value.sender?.username==='string'?value.sender.username.slice(0,80):'Viewer',color:/^#[0-9a-f]{6}$/i.test(value.sender?.identity?.color||'')?value.sender.identity.color:'#b8b8c8'});
    }
    return out.sort((a,b)=>a.time-b.time);
  }
  function replayFailure(error){
    const status=error?.status;
    if(status===404||status===410)return {message:'Kick no longer has chat replay for this video.',retryable:false};
    if(status===401||status===403)return {message:'Kick blocked this replay request. Try again, or check the video on Kick.',retryable:true};
    if(status===429)return {message:'Kick is limiting replay requests. Wait a moment and try again.',retryable:true};
    if(error?.name==='TimeoutError'||error?.name==='AbortError')return {message:'Chat replay timed out. Try again.',retryable:true};
    if(error?.name==='TypeError')return {message:'Could not connect to Kick chat replay. Reload the updated extension and refresh Kick, then try again.',retryable:true};
    return {message:'Chat replay is temporarily unavailable. Try again.',retryable:true};
  }
  globalThis.KickRefinedClipTools=Object.freeze({details,filename,messages,replayAnchor,replayFailure});
})();
