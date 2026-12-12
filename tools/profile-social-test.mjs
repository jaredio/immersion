import {chromium,firefox} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';

const engine=process.env.KR_ENGINE==='firefox'?firefox:chromium,browser=await engine.launch({headless:true});
try{
  const page=await browser.newPage({viewport:{width:1100,height:800}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://kick.com/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta charset="utf-8"><style>body{margin:24px;background:#09090b;color:#eee;font:14px system-ui}.surface{padding:20px;margin:20px 0;border:1px solid #ffffff18;border-radius:14px;overflow:clip}h2{font-size:15px}</style></head><body><h2>Channel profile</h2><div id="single" class="surface"></div><h2>Workspace profile</h2><div id="workspace" class="surface"></div></body></html>'}));
  await page.route(/^https:\/\/(?:pbs\.twimg\.com|scontent\.cdninstagram\.com|cdn\.discordapp\.com|p16\.tiktokcdn\.com|i\.ytimg\.com)\//,route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="380" height="160"><defs><linearGradient id="a"><stop stop-color="#387069"/><stop offset="1" stop-color="#8a4d74"/></linearGradient></defs><rect width="380" height="160" fill="url(#a)"/><circle cx="210" cy="95" r="65" fill="#ffffff20"/></svg>'}));
  await page.goto('https://kick.com/creator');
  await page.addStyleTag({path:'extension/ui.css'});
  await page.evaluate(()=>{
    window.profileRequests=[];window.timelineRequests=[];window.mediaRequests=[];
    window.KickRefined={api:{runtime:{sendMessage:async message=>{
      if(message.type==='immersion:x-profile-posts'){
        const item=KickRefinedSocialData.parse(message.href);
        if(message.view==='media'){
          mediaRequests.push(message.href);
          const timeline=KickRefinedSocialData.xTimeline({code:200,results:[{
            id:'788',author:{screen_name:item.handle},created_timestamp:1795445600,text:'A video uploaded earlier.',
            media:{videos:[{thumbnail_url:'https://pbs.twimg.com/media/earlier-video.jpg'}]}
          }]},item);
          return {ok:true,item:{...item,posts:timeline.posts,timeline}};
        }
        timelineRequests.push(message.href);
        const statuses=Array.from({length:4},(_,i)=>({
          id:String(100+i),author:{screen_name:item.handle},
          text:i?'Recent update '+i:'First stream from the new setup tonight. Come hang out!',
          created_timestamp:1795532000-i*86400,
          ...(i===0?{reposts:2,likes:0,views:'1200'}:i===1?{likes:12}:{}),
          media:i?{}:{photos:[{url:'https://pbs.twimg.com/media/post.jpg'}]}
        }));
        statuses.push({id:'900',author:{screen_name:'community',name:'Community Updates',avatar_url:'https://pbs.twimg.com/profile_images/community/avatar.jpg',verification:{verified:true,type:'government'}},reposted_by:{screen_name:item.handle},text:'A community post this creator shared.',created_timestamp:1795432000,likes:223});
        const timeline=KickRefinedSocialData.xTimeline({code:200,results:statuses},item);
        return {ok:true,item:{...item,posts:timeline.posts,timeline}};
      }
      if(message.type!=='immersion:social-profile')return {};
      profileRequests.push(message.href);
      const item=KickRefinedSocialData.parse(message.href);
      if(window.profileRefreshFails&&item.provider==='x')return {ok:false};
      if(window.profileRefreshFails&&item.provider==='discord')return {ok:false,reason:'invite-not-found'};
      if(item.provider==='instagram'){
        const user={username:item.handle,full_name:'Creator Photos',is_verified:true,profile_pic_url:'https://scontent.cdninstagram.com/avatar.jpg',biography:'Photos, streams and behind the scenes.',followers_count:250000,following_count:120,posts_count:85,graphql_media:Array.from({length:6},(_,i)=>({shortcode_media:{shortcode:`POST${i}`,display_url:`https://scontent.cdninstagram.com/post${i}.jpg`,owner:{username:item.handle},edge_media_to_caption:{edges:[{node:{text:`Recent photo ${i+1}`}}]}}}))};
        return {ok:true,item:KickRefinedSocialData.instagram(JSON.stringify({contextJSON:JSON.stringify({context:user})}),item)};
      }
      if(item.provider==='discord')return {ok:true,item:KickRefinedSocialData.discord({code:item.handle,guild:{id:'123456789',name:'Creator Community',description:'The creator’s real Discord community.',icon:'a_1234567890abcdef1234567890abcdef',banner:'1234567890abcdef1234567890abcdef',features:['VERIFIED']},approximate_member_count:45000,approximate_presence_count:1250},item)};
      if(item.provider==='tiktok')return {ok:true,item:KickRefinedSocialData.tiktokEmbed(`<script id="__FRONTITY_CONNECT_STATE__">${JSON.stringify({source:{data:{'/embed/@creator':{userInfo:{uniqueId:'creator',nickname:'Creator TikToks',avatarThumbUrl:'https://p16.tiktokcdn.com/avatar.jpg',followerCount:5000,followingCount:120,heartCount:25000,code:200},videoList:Array.from({length:4},(_,i)=>({id:'770141103419980521'+i,authorUniqueId:'creator',coverUrl:`https://p16.tiktokcdn.com/video${i}.jpg`,desc:`Recent TikTok ${i+1}`}))}}}})}</script>`,item)};
      if(item.provider==='youtube'&&!message.retry)return {ok:false};
      if(item.provider==='youtube')return {ok:true,item:KickRefinedSocialData.youtube(`<meta property="og:url" content="${item.href}"><meta property="og:title" content="Creator Music - YouTube"><script>var ytInitialData = ${JSON.stringify({contents:{items:['dQw4w9WgXcQ','abcdefghijk','12345678901','ZYXWVUTSRQP'].map((id,i)=>({videoRenderer:{videoId:id,title:{simpleText:`Recent upload ${i+1}`},lengthText:{simpleText:'3:21'},thumbnail:{thumbnails:[{url:`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}]}}}))}})};</script>`,item)};
      return {ok:true,item:{...item,author:'Creator Name',description:'Public creator biography. Music, streams and community.',verified:true,avatar:'https://pbs.twimg.com/profile_images/creator/avatar.jpg',banner:'https://pbs.twimg.com/profile_banners/creator/cover.jpg',stats:{followers:19800,following:123,posts:456}}};
    }}}};
  });
  for(const name of ['x-post-data','x-posts','media-data','social-profile-data','profile','profile-preview','channel-library'])await page.addScriptTag({path:`extension/${name}.js`});
  await page.evaluate(()=>{
    const links=[['Instagram','https://instagram.com/creator.name'],['X','https://x.com/creator'],['Discord','https://discord.gg/community'],['TikTok','https://www.tiktok.com/@creator'],['YouTube','https://www.youtube.com/@CreatorMusic'],['Open channel ↗','https://kick.com/creator']];
    for(const id of ['single','workspace']){
      const root=document.getElementById(id).attachShadow({mode:'open'}),style=document.createElement('link');style.rel='stylesheet';style.href='https://kick.com/ui.css';
      // Keep the fixture's local styles; no provider documents are embedded.
      const library=KickRefinedChannelLibrary.create();library.update({slug:'creator',tab:'about',integrated:true},[]);root.append(library.host);
      const socials=document.createElement('div');socials.className='profile-socials';
      for(const [label,href]of links){const anchor=document.createElement('a');anchor.href=href;anchor.textContent=label;anchor.target='_blank';anchor.rel='noopener noreferrer';socials.append(anchor);}
      root.append(socials);KickRefinedProfile.decorateSocials(socials);KickRefinedProfile.decorateSocials(socials);
    }
  });
  // Apply the actual social button CSS to both shadow roots.
  const css=await (await import('node:fs/promises')).readFile('extension/ui.css','utf8');
  await page.evaluate(css=>{for(const id of ['single','workspace']){const style=document.createElement('style');style.textContent=css;document.getElementById(id).shadowRoot.prepend(style);}},css);
  assert.equal(await page.evaluate(()=>profileRequests.length),0,'profile arrival never requests social previews');
  const popup=page.locator('#kr-social-preview');
  async function checkButtonSizes(surface){
    const layout=await surface.locator('.profile-socials > a').evaluateAll(nodes=>nodes.map(node=>{
      const {width,height,right}=node.getBoundingClientRect();
      return {width,height,right,shadow:getComputedStyle(node).boxShadow};
    }));
    assert.equal(layout.length,6);
    const viewportWidth=await page.evaluate(()=>innerWidth);
    for(const {width,height,right,shadow} of layout){
      assert.equal(width,144);
      assert.equal(height,44);
      assert.ok(right<=viewportWidth,'buttons stay within the viewport');
      assert.equal(shadow,'none');
    }
  }
  for(const id of ['single','workspace']){
    const surface=page.locator('#'+id);
    assert.deepEqual(await surface.locator('.nav a').allTextContents(),['About','Schedule','Overview','Videos','Clips']);
    const tabs=await surface.locator('.nav a').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().left));assert.ok(tabs[2]>tabs[1],'media tabs sit on the opposite side of About/Schedule');
    assert.deepEqual(await surface.locator('.profile-social-name').allTextContents(),['Instagram','X','Discord','TikTok','YouTube']);
    assert.deepEqual(await surface.locator('.profile-social-account').allTextContents(),['@creator.name','@creator','discord.gg/community','@creator','@CreatorMusic']);
    assert.equal(await surface.locator('.profile-social-link > svg').count(),5,'decorating twice never duplicates logos');
    assert.ok(await surface.locator('[data-social-platform="YouTube"] svg path').evaluate(path=>{
      const mark=path.getBoundingClientRect(),tile=path.ownerSVGElement.getBoundingClientRect();
      return Math.abs(mark.top+mark.height/2-tile.top-tile.height/2)<.15;
    }),'the YouTube artwork is vertically centered in its tile');
    assert.deepEqual(await surface.locator('[data-social-platform="TikTok"] svg path').evaluateAll(paths=>paths.map(path=>path.getAttribute('fill'))),['#25f4ee','#fe2c55',null]);
    await checkButtonSizes(surface);
    await surface.locator('[data-social-platform="X"]').hover();
    await popup.locator('.identity').getByText('Creator Name',{exact:true}).waitFor();
    assert.deepEqual(await popup.locator('.stat strong').allTextContents(),['19.8K','123','456']);
    assert.equal(await popup.locator('.avatar img').count(),1);assert.equal(await popup.locator('.cover img').count(),1);assert.equal(await popup.locator('.identity .verified').count(),1);
    assert.equal(await popup.locator('.identity .verified path').getAttribute('fill'),'#1d9bf0');
    assert.ok(Math.abs((await popup.locator('.cover').boundingBox()).height - 46) < 0.1,'the restored X banner stays slim');
    const profileLink=popup.getByRole('link',{name:'View full X profile'});
    assert.equal(await popup.locator('.identity .open svg').count(),1,'the X logo lives inside the profile link');
    assert.equal(await profileLink.textContent(),'View profile');
    const recent=popup.locator('.recent-posts');
    const postsTab=recent.getByRole('tab',{name:'Posts',exact:true});
    await postsTab.waitFor();
    assert.equal(await postsTab.getAttribute('aria-selected'),'true');
    assert.equal(await recent.getByRole('link').count(),3);
    const latest=recent.getByRole('link').first();
    assert.equal(await latest.getAttribute('href'),'https://x.com/creator/status/100');
    assert.equal(await latest.locator('.recent-thumbnail').count(),1);
    assert.equal(await latest.locator('.recent-avatar img').getAttribute('src'),'https://pbs.twimg.com/profile_images/creator/avatar.jpg');
    assert.equal(await latest.locator('.recent-author-name').textContent(),'Creator Name');
    assert.equal(await latest.locator('.recent-author .verified path').getAttribute('fill'),'#1d9bf0');
    assert.equal(await latest.locator('time').getAttribute('datetime'),new Date(1795532000000).toISOString());
    assert.deepEqual(await latest.locator('.recent-count').evaluateAll(nodes=>nodes.map(node=>node.title)),['2 reposts','0 likes','1,200 views']);
    assert.equal(await latest.locator('.recent-count svg').count(),3);
    assert.match(await latest.locator('[data-kind="views"]').textContent(),/^1\.2K/);
    assert.equal(await recent.getByRole('link').nth(1).locator('.recent-count').count(),1,'missing counts are omitted');
    const wordsBox=await popup.locator('.words').boundingBox(),profileLinkBox=await profileLink.boundingBox();
    assert.ok(Math.abs(wordsBox.y+wordsBox.height/2-profileLinkBox.y-profileLinkBox.height/2)<=2,'the profile link aligns with the account name and handle');
    assert.equal(await profileLink.getAttribute('href'),'https://x.com/creator');
    await recent.getByRole('tab',{name:'Media'}).click();
    const media=recent.getByRole('tabpanel',{name:'Media'});
    await media.getByRole('link',{name:'Video from X · A video uploaded earlier.'}).waitFor();
    assert.deepEqual(await media.getByRole('link').evaluateAll(nodes=>nodes.map(node=>node.href)),['https://x.com/creator/status/100','https://x.com/creator/status/788']);
    assert.equal(await media.locator('img').count(),2);
    assert.equal(await media.locator('.recent-excerpt,.recent-count').count(),0,'media shows thumbnails without post excerpts or counts');
    await page.keyboard.press('ArrowRight');
    const reposts=recent.getByRole('tabpanel',{name:'Reposts'});
    assert.equal(await reposts.getByRole('link').getAttribute('href'),'https://x.com/community/status/900');
    assert.equal(await reposts.locator('.recent-author-name').textContent(),'Community Updates');
    assert.equal(await reposts.locator('.recent-author-handle').textContent(),'@community');
    assert.equal(await reposts.locator('.recent-avatar img').getAttribute('src'),'https://pbs.twimg.com/profile_images/community/avatar.jpg');
    assert.equal(await reposts.locator('.recent-author .verified path').getAttribute('fill'),'#829aab');
    await postsTab.click();
    await popup.locator('.card').hover();assert.equal(await popup.isVisible(),true,'hover card remains usable when the pointer enters it');
    await surface.locator('[data-social-platform="X"]').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await latest.evaluate(node=>node.getRootNode().activeElement===node),true,'keyboard users can focus the first post');
    await page.keyboard.press('Escape');await popup.waitFor({state:'detached'});
    await page.mouse.move(1,1);
    const instagram=surface.locator('[data-social-platform="Instagram"]');await instagram.focus();await popup.getByText('Creator Photos',{exact:true}).waitFor();
    assert.equal(await popup.locator('.gallery a').count(),6,'Instagram shows the actual public post grid');assert.deepEqual(await popup.locator('.stat strong').allTextContents(),['250K','120','85']);
    assert.match(await popup.locator('.avatar').evaluate(node=>getComputedStyle(node).backgroundImage),/linear-gradient/);
    assert.equal(await popup.locator('.identity .open svg').count(),1,'Instagram puts its profile action in the header');
    assert.ok(await popup.locator('.cover').evaluate(node=>node.getBoundingClientRect().height<=42),'profiles without a banner have a compact heading');
    await page.keyboard.press('ArrowDown');assert.equal(await popup.getByRole('link',{name:'View full Instagram profile'}).evaluate(node=>node.getRootNode().activeElement===node),true,'keyboard users can enter the preview');
    await page.keyboard.press('Escape');await popup.waitFor({state:'detached'});
  }
  assert.equal(await page.evaluate(()=>profileRequests.length),2,'cached profile data is reused across workspace and channel hovers');
  assert.equal(await page.evaluate(()=>timelineRequests.length),1,'public posts are reused across workspace and channel hovers');
  assert.equal(await page.evaluate(()=>mediaRequests.length),1,'the media feed loads on demand and is cached across hovers');
  await page.mouse.move(1,1);await page.locator('#single [data-social-platform="Discord"]').hover();await popup.getByText('Creator Community',{exact:true}).waitFor();
  assert.deepEqual(await popup.locator('.stat small').allTextContents(),['members','online']);assert.equal(await popup.locator('.cover img').count(),1);
  await page.keyboard.press('Escape');await popup.waitFor({state:'detached'});
  await page.mouse.move(1,1);await page.locator('#single [data-social-platform="YouTube"]').hover();await popup.getByRole('button',{name:'Retry preview'}).waitFor();
  assert.ok((await popup.locator('.status').textContent()).includes('could not be loaded'));await popup.getByRole('button',{name:'Retry preview'}).click();await popup.getByText('Creator Music',{exact:true}).waitFor();
  assert.equal(await popup.locator('.gallery[data-format="landscape"] a').count(),2);assert.equal(await popup.locator('.post-title').first().textContent(),'Recent upload 1');
  const youtubeAction=popup.locator('.identity').getByRole('link',{name:'View full YouTube channel'});
  assert.equal(await youtubeAction.textContent(),'View channel');
  assert.equal(await youtubeAction.getAttribute('href'),'https://www.youtube.com/@CreatorMusic');
  await page.keyboard.press('Escape');await popup.waitFor({state:'detached'});
  await page.mouse.move(1,1);await page.locator('#single [data-social-platform="TikTok"]').hover();await popup.getByText('Creator TikToks',{exact:true}).waitFor();
  assert.equal(await popup.locator('.gallery[data-format="portrait"] a').count(),2);assert.equal(await popup.locator('.post-play').count(),2);
  assert.equal(await popup.locator('.platform svg path').count(),3);
  assert.equal(await popup.locator('.identity').evaluate(node=>getComputedStyle(node).justifyItems),'center');
  assert.equal(await popup.getByRole('link',{name:'View full TikTok profile ↗'}).getAttribute('href'),'https://www.tiktok.com/@creator');
  await page.keyboard.press('Escape');await popup.waitFor({state:'detached'});
  for(const width of [1100,390]){
    await page.setViewportSize({width,height:800});
    await page.mouse.move(1,1);
    await checkButtonSizes(page.locator('#single'));
    await mkdir('artifacts',{recursive:true});
    await page.locator('#single .profile-socials').screenshot({path:`artifacts/${engine.name()}-social-buttons-${width}.png`});
    await page.locator('#single [data-social-platform="X"]').hover();await popup.locator('.identity').getByText('Creator Name',{exact:true}).waitFor();
    assert.equal(await popup.locator('.card').evaluate(node=>{const r=node.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}),true,'hover window fits the viewport');
    await mkdir('artifacts',{recursive:true});await popup.locator('.card').screenshot({path:`artifacts/${engine.name()}-social-profile-${width}.png`});
    await page.keyboard.press('Escape');await popup.waitFor({state:'detached'});
    await page.mouse.move(1,1);await page.locator('#single [data-social-platform="Instagram"]').hover();await popup.getByText('Creator Photos',{exact:true}).waitFor();
    assert.equal(await popup.locator('.card').evaluate(node=>{const r=node.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}),true);
    await popup.locator('.card').screenshot({path:`artifacts/${engine.name()}-instagram-profile-${width}.png`});
    await page.keyboard.press('Escape');await popup.waitFor({state:'detached'});
    for(const [platform,name]of [['TikTok','Creator TikToks'],['YouTube','Creator Music']]){
      await page.mouse.move(1,1);await page.locator(`#single [data-social-platform="${platform}"]`).hover();await popup.getByText(name,{exact:true}).waitFor();
      assert.equal(await popup.locator('.card').evaluate(node=>{const r=node.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}),true);
      await page.screenshot({path:`artifacts/${engine.name()}-${platform.toLowerCase()}-profile-${width}.png`});await page.keyboard.press('Escape');await popup.waitFor({state:'detached'});
    }
  }
  await page.setViewportSize({width:1100,height:800});
  await page.locator('#single').evaluate(node=>node.style.marginTop='520px');await page.evaluate(()=>window.scrollTo(0,0));
  await page.mouse.move(1,1);const source=page.locator('#single [data-social-platform="X"]'),sourceBox=await source.boundingBox();
  await source.hover({position:{x:12,y:12}});await popup.locator('.identity').getByText('Creator Name',{exact:true}).waitFor();
  assert.equal(await popup.getAttribute('data-placement'),'above','profile tooltip prefers the space above the cursor');
  const tooltipBox=await popup.locator('.card').boundingBox();assert.ok(tooltipBox.y+tooltipBox.height<=sourceBox.y+12-8,'the tooltip sits above the pointer');assert.ok(tooltipBox.width<=320,'social hovers use compact terminal-style widths');
  await page.screenshot({path:`artifacts/${engine.name()}-profile-above-pointer.png`});
  await page.keyboard.press('Escape');await popup.waitFor({state:'detached'});await page.locator('#single').evaluate(node=>node.style.marginTop='');await page.evaluate(()=>window.scrollTo(0,0));
  await page.mouse.move(1,1);await page.locator('#workspace [data-social-platform="X"]').hover();await popup.waitFor();
  await page.locator('#workspace').evaluate(node=>node.remove());await popup.waitFor({state:'detached'});
  await page.evaluate(()=>{
    window.profileRefreshFails=true;
    const future=Date.now()+601000;
    Date.now=()=>future;
  });
  await page.mouse.move(1,1);await page.locator('#single [data-social-platform="X"]').hover();
  await popup.getByText('Showing the last loaded profile.',{exact:false}).waitFor();
  assert.equal(await popup.locator('.name').textContent(),'Creator Name');
  assert.equal(await popup.locator('.recent-posts a').count(),3);
  await page.keyboard.press('Escape');await popup.waitFor({state:'detached'});
  await page.mouse.move(1,1);await page.locator('#single [data-social-platform="Discord"]').hover();
  await popup.getByText('Discord couldn’t find this invite. The link may have expired.').waitFor();
  assert.equal(await popup.getByRole('button',{name:'Retry preview'}).count(),0);
  assert.equal(await popup.getByRole('link',{name:'View Discord invite'}).getAttribute('href'),'https://discord.gg/community');
  assert.deepEqual(errors,[]);
  console.log(`${engine.name()}: swapped profile tab groups, account handles, colored logos, cached public profile previews, keyboard access, responsive hover cards and cleanup passed`);
}finally{await browser.close();}
