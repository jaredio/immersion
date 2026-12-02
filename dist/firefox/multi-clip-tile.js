/* Clip view and media lease share a pane lifetime. Callbacks stop before release. */
(() => {
  function createSource({slug,channel,loadChannel,scope}){
    const link=document.createElement('a');link.className='multi-clip-source';
    link.href=`/${slug}?tab=overview`;link.target='_blank';link.rel='noopener noreferrer';
    const avatar=document.createElement('small');avatar.className='multi-clip-avatar';avatar.setAttribute('aria-hidden','true');
    const name=document.createElement('strong');link.append(avatar,name);
    let profile=channel,clipData=null,requested=false;
    function sync(){
      const broadcaster=clipData?.channelName;
      const label=broadcaster&&broadcaster!==slug?broadcaster:profile?.title||slug;
      const imageURL=clipData?.channelImage||KickRefinedProfile.url(profile?.image);
      if(name.textContent!==label){
        name.textContent=link.title=label;
        avatar.dataset.initial=Array.from(label)[0]?.toUpperCase()||'';
      }
      if(imageURL&&avatar.firstElementChild?.getAttribute('src')!==imageURL){
        const image=KickRefinedProfile.image(imageURL);
        if(image)avatar.replaceChildren(image);
      }
    }
    sync();
    return {link,update(data){
      if(!data.src)return;
      clipData=data;sync();
      if(requested||avatar.firstElementChild)return;
      requested=true;
      void loadChannel(slug).then(scope.guard(value=>{profile=value;sync();})).catch(()=>{});
    }};
  }
  function create({item,media,channel,loadChannel,scope,resize,decorate,isAudible,onAudio,onFocus,onRemove,onEnded,onPosition}){
    const kind=media.kind==='vod'?'vod':'clip';
    const fallbackTitle=kind==='vod'?'Kick recording':'Kick clip';
    const card=document.createElement('section');
    card.className='multi-tile multi-clip-tile';card.dataset.clip=item.id;card.dataset.kind=kind;
    const header=document.createElement('div');header.className='multi-tile-header';
    const identity=document.createElement('div');identity.className='multi-tile-identity';
    const title=document.createElement('a');
    title.href=item.href;title.target='_blank';title.rel='noopener noreferrer';title.textContent=item.title||fallbackTitle;
    const badge=document.createElement('small');badge.className='multi-clip-badge';badge.textContent=kind.toUpperCase();
    const source=kind==='clip'?createSource({slug:media.channel.toLowerCase(),channel,loadChannel,scope}):null;
    if(source)identity.append(source.link);
    identity.append(title,badge);
    const quick=document.createElement('div');quick.className='multi-quick-actions';
    const player=document.createElement('div');player.className='multi-clip-player';
    const footer=document.createElement('footer');footer.className='multi-clip-details';
    const details=document.createElement('div');details.className='media-details';
    const actions=document.createElement('div');actions.className='multi-quick-actions';
    footer.append(details,actions);
    const tile={slug:`clip:${item.id}`,card,player,item,scope};
    scope.defer(()=>{resize.unobserve(player);card.remove();item.release();});
    let download=null;
    if(kind==='clip'){
      const abort=new AbortController();
      scope.defer(()=>abort.abort());
      download=KickRefinedClipDownloadControl.create({clip:media,getTitle:()=>title.textContent,signal:abort.signal,compact:true});
      actions.append(download.button);footer.append(download.announcement);
    }
    const control=(label,symbol,action)=>{
      const button=document.createElement('button');button.type='button';
      button.setAttribute('aria-label',`${label} ${kind} ${item.id}`);
      decorate(button,symbol,`${label} ${kind}`);
      scope.listen(button,'click',action);
      quick.append(button);
      return button;
    };
    tile.listen=control('Listen to','sound',()=>onAudio(!isAudible()));
    control('Pop out','pop',()=>item.popout());
    if(kind==='vod')tile.focus=control('Focus','focus',onFocus);
    control('Remove','close',onRemove);
    scope.listen(header,'dblclick',event=>{if(event.target.closest('a,button,input'))return;event.preventDefault();onFocus();});
    header.append(identity,quick);card.append(header,player,footer);
    tile.mount=()=>{
      resize.observe(player);
      item.mount(player,{
        actions,focus:scope.guard(onFocus),remove:scope.guard(onRemove),audio:scope.guard(onAudio),ended:scope.guard(onEnded),
        info:scope.guard(data=>{
          title.textContent=data.title||item.title||fallbackTitle;
          source?.update(data);
          KickRefinedClips.renderDetails(details,data);
          download?.setData(data);
          if(kind==='vod')badge.textContent=data.duration?`VOD · ${KickRefinedSearch.duration(data.duration)}`:'VOD';
          onPosition();
        })
      });
    };
    return tile;
  }
  globalThis.KickRefinedMultiClipTile=Object.freeze({create});
})();
