/* Hover-only public profile reads. Fixed provider URLs, no cookies or publisher scripts. */
(() => {
  const api=typeof browser!=='undefined'?browser:chrome,data=KickRefinedSocialData,media=KickRefinedMediaData,cache=new Map();
  function xProfile(value,item){
    const user=value?.user;
    return {...media.profile({...value,user:{...user,statuses:user?.statuses??user?.tweets}},item),banner:data.image(user?.banner_url||user?.banner,'x'),...data.xVerification(user),protected:user?.protected===true,location:typeof user?.location==='string'?user.location.slice(0,100):'',posts:[]};
  }
  async function profile(item,signal){
    let retries=1;
    const pause=delay=>new Promise((resolve,reject)=>{
      const stop=()=>{clearTimeout(timer);signal.removeEventListener('abort',stop);reject(Error('Profile request cancelled'));},timer=setTimeout(()=>{signal.removeEventListener('abort',stop);resolve();},delay);
      signal.addEventListener('abort',stop,{once:true});if(signal.aborted)stop();
    });
    const read=async(url,redirect='error')=>{
      for(;;){
        const controller=new AbortController(),stop=()=>controller.abort(),timer=setTimeout(stop,6000);signal.addEventListener('abort',stop,{once:true});if(signal.aborted)stop();let retryDelay=300;
        try{
          const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect,signal:controller.signal});
          if(!response.ok){
            const error=Error('Profile unavailable');error.status=response.status;error.retryable=[408,429,500,502,503,504].includes(response.status);
            const after=response.headers?.get('Retry-After');if(after)retryDelay=Math.max(300,/^\d+(?:\.\d+)?$/.test(after)?Number(after)*1000:Date.parse(after)-Date.now());
            await response.body?.cancel();throw error;
          }
          const body=await KickRefined.readText(response,{maxBytes:4194304,signal:controller.signal});return {body,url:response.url||url};
        }catch(error){
          signal.throwIfAborted();
          if(!retries||!(error.retryable||error.name==='TypeError'||controller.signal.aborted)||!Number.isFinite(retryDelay)||retryDelay>2000)throw error;
          retries--;
        }finally{clearTimeout(timer);signal.removeEventListener('abort',stop);}
        await pause(retryDelay);
      }
    };
    if(item.provider==='x'){
      // The provider can deploy/cache its v2 and legacy routes independently.
      // Validate the same requested account on either route before showing it.
      let missing=false;
      for(const route of ['2/profile/',''])try{
        const value=JSON.parse((await read(`https://api.fxtwitter.com/${route}${item.handle}`)).body);
        if(value?.code===404){missing=true;continue;}
        return xProfile(value,item);
      }catch(error){
        signal.throwIfAborted();
        if([401,403,429].includes(error.status))throw error;
        missing||=error.status===404;
      }
      if(missing){
        const timeline=await readXTimeline(item,signal),recent=data.xTimeline(timeline,item);
        const user=timeline.results.slice(0,20).find(post=>typeof post?.author?.screen_name==='string'&&post.author.screen_name.toLowerCase()===item.id&&!post.author.protected)?.author;
        if(user)return {...xProfile({code:200,user},item),recentPosts:recent.posts,timeline:recent};
      }
      throw Error('X profile unavailable');
    }
    if(item.provider==='instagram')return data.instagram((await read(`https://www.instagram.com/${item.handle.toLowerCase()}/embed/`)).body,item);
    if(item.provider==='discord')return data.discord(JSON.parse((await read(`https://discord.com/api/v10/invites/${item.handle}?with_counts=true&with_expiration=true`)).body),item);
    if(item.provider==='tiktok'){
      try{
        return data.tiktokEmbed((await read(`https://www.tiktok.com/embed/@${item.handle.toLowerCase()}`)).body,item);
      }catch{signal.throwIfAborted();}
      const canonical=`https://www.tiktok.com/@${item.handle.toLowerCase()}`;
      try{
        const page=await read(canonical,'follow'),resolved=data.parse(page.url);if(resolved?.provider!=='tiktok'||resolved.handle.toLowerCase()!==item.handle.toLowerCase())throw Error('Profile unavailable');
        const value=media.tiktokPage(page.body,item);if(value)return {...value,posts:[],postsEmpty:value.stats?.videos===0,banner:''};
      }catch{signal.throwIfAborted();}
      const value=JSON.parse((await read(`https://www.tiktok.com/oembed?url=${encodeURIComponent(canonical)}`)).body);
      return {...media.oembed(value,item),avatar:media.image(value.thumbnail_url,'tiktok'),posts:[],banner:''};
    }
    if(item.provider==='youtube'){
      const result=data.youtube((await read(item.href+'/videos')).body,item);
      if(result.posts.length)return result;
      try{return data.youtube((await read(item.href+'/shorts')).body,item);}catch{signal.throwIfAborted();return result;}
    }
    return data.page((await read(item.href)).body,item);
  }
  async function readXTimeline(item,signal,feed='statuses'){
    const requestSignal=AbortSignal.any([signal,AbortSignal.timeout(4000)]);
    const routes=[`${item.handle}/${feed}?count=12`,`${item.handle}/${feed}`];
    if(item.handle!==item.id)routes.push(`${item.id}/${feed}`);
    for(const route of routes){
      const response=await fetch(`https://api.fxtwitter.com/2/profile/${route}`,{
        credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:requestSignal
      });
      if(response.ok)return JSON.parse(await KickRefined.readText(response,{maxBytes:524288,signal:requestSignal}));
      await response.body?.cancel();
      if(response.status!==404)break;
    }
    throw Error('Posts unavailable');
  }
  const jobs=KickRefinedPreviewQueue.create({api,timeout:20000,
    async run({item,feed},signal){
      try{
        if(!feed)return {ok:true,item:await profile(item,signal)};
        const timeline=data.xTimeline(await readXTimeline(item,signal,feed),item);
        return {ok:true,item:{...item,posts:timeline.posts,timeline}};
      }catch(error){
        if(item.provider==='discord'&&error.status===404)return {ok:false,reason:'invite-not-found'};
        if(item.provider==='x'&&error.status===401)return {ok:false,reason:'profile-restricted'};
        throw error;
      }
    },
    complete:(key,result)=>{cache.set(key,{result,until:Date.now()+(result.ok?600000:2000)});while(cache.size>50)cache.delete(cache.keys().next().value);}
  });
  api.runtime.onMessage.addListener((message,sender,reply)=>{
    const posts=message?.type==='immersion:x-profile-posts';
    if(!posts&&message?.type!=='immersion:social-profile')return;
    try{if(sender.id!==api.runtime.id||!sender.tab||!['https://kick.com','https://www.kick.com'].includes(new URL(sender.url).origin))return;}catch{return;}
    const item=data.parse(message.href);if(!item||(posts&&item.provider!=='x')){reply({ok:false});return;}
    const feed=posts?(message.view==='media'?'media':'statuses'):'';
    const key=feed?item.key+':'+feed:item.key;
    const hit=cache.get(key);if(hit?.until>Date.now()&&(hit.result.ok||message.retry!==true)){reply(hit.result);return;}
    jobs.request(key,{item,feed},sender,message.requestId).then(reply);return true;
  });
})();
