import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
const context = vm.createContext({ URL });
vm.runInContext(await readFile(new URL('../extension/shared.js', import.meta.url), 'utf8'), context);
const { normalize, channelSlug } = context.KickRefined;

test('stored settings cannot create unsafe URLs or invalid layout values', () => {
  const settings = normalize({ enabled: 'false', fontSize: -100, chatWidth: 9000, accent: 'url(evil)', pinned: ['xQc', 'xqc', '../settings', '<img>', 'valid_name', 42] });
  assert.equal(settings.enabled, true);
  assert.equal(settings.fontSize, 12);
  assert.equal(settings.chatWidth, 440);
  assert.equal(settings.accent, 'mint');
  assert.deepEqual(Array.from(settings.pinned), ['xqc', 'valid_name']);
  assert.equal(normalize(null).chatWidth, 340);
  assert.equal(normalize().performance, false, 'Lean chat is off by default');
  assert.equal(normalize({performance: true}).performance, true, 'saved Lean chat preferences survive');
  assert.equal(normalize().fastChat,false,'the local experiment is opt-in');
  assert.equal(normalize({fastChat:true}).fastChat,true);
  assert.equal(normalize({fastChat:'true'}).fastChat,false,'only an explicit boolean enables the experiment');
});

test('channel navigation excludes external, account and non-channel URLs', () => {
  for (const href of ['https://evil.test/xqc', 'javascript:alert(1)', '/settings', '/browse', '/auth', '/xqc/videos', '/xqc?next=1', '/xqc#chat', '/legal']) assert.equal(channelSlug(href), null, href);
  assert.equal(channelSlug('/XQC/'), 'xqc');
  assert.equal(channelSlug('https://kick.com/valid_name'), 'valid_name');
});

test('scroll patch only changes animated native chat scrolling while enabled', async () => {
  const calls = [];
  class Element { scrollTo(...args) { calls.push(args); } scroll(...args) { calls.push(args); } }
  const root = { dataset: { krEnabled: 'true', krPerformance: 'true' } };
  const ctx = vm.createContext({ Element, document: { documentElement: root } });
  vm.runInContext(await readFile(new URL('../extension/scroll.js', import.meta.url), 'utf8'), ctx);
  const chat = new Element(); chat.id = 'chatroom-messages';
  const other = new Element(); other.id = 'other';
  const options = { top: 100, behavior: 'smooth' };
  chat.scrollTo(options); other.scrollTo(options); chat.scrollTo(1, 2);
  root.dataset.krPerformance = 'false'; chat.scroll(options);
  root.dataset.krPerformance = 'true'; root.dataset.krEnabled = 'false'; chat.scrollTo(options);
  assert.equal(calls[0][0].behavior, 'instant');
  assert.equal(options.behavior, 'smooth', 'does not mutate caller-owned options');
  assert.equal(calls[1][0].behavior, 'smooth');
  assert.deepEqual(calls[2], [1, 2]);
  assert.equal(calls[3][0].behavior, 'smooth');
  assert.equal(calls[4][0].behavior, 'smooth');
});

test('both packages contain only scoped permissions and local assets', async () => {
  for (const browser of ['chrome', 'firefox']) {
    const manifest = JSON.parse(await readFile(new URL(`../dist/${browser}/manifest.json`, import.meta.url)));
    assert.equal(manifest.name,'Immersion');
    assert.equal((manifest.action||manifest.browser_action).default_title,'Immersion');
    assert.equal(manifest.manifest_version,browser==='firefox'?2:3);
    const metadataHosts=['https://api.fxtwitter.com/*','https://www.tiktok.com/*','https://vt.tiktok.com/*','https://vm.tiktok.com/*','https://www.youtube.com/*','https://www.instagram.com/*','https://discord.com/api/v10/invites/*','https://www.twitch.tv/*','https://www.facebook.com/*'];
    assert.deepEqual(manifest.permissions, browser==='firefox'?['storage','declarativeNetRequest','webRequest','webRequestBlocking',...metadataHosts,'https://kick.com/*','https://www.kick.com/*','https://clips.kick.com/*','https://stream.kick.com/*','https://web.kick.com/*','https://kickbot.com/*','https://www.kickbot.com/*','https://streamelements.com/*','https://www.streamelements.com/*']:[ 'storage','declarativeNetRequest']);
    assert.ok(!manifest.externally_connectable);
    assert.deepEqual(manifest.host_permissions,browser==='firefox'?undefined:metadataHosts);
    assert.deepEqual(manifest.background,browser==='firefox'?{scripts:['shared.js','settings-store.js','settings-background.js','session-data.js','session-background.js','privacy-background.js','preview-queue.js','x-post-data.js','x-background.js','media-data.js','media-background.js','social-profile-data.js','social-profile-background.js','support-data.js','support-background.js'],persistent:false}:{service_worker:'background.js'});
    for (const script of manifest.content_scripts) {
      for (const match of script.matches) assert.ok(['https://kick.com/*', 'https://www.kick.com/*', 'https://kick.com/popout/*/chat', 'https://www.kick.com/popout/*/chat', 'https://player.kick.com/*','https://powerchat.live/*','https://www.powerchat.live/*','https://kickbot.com/tips/*','https://www.kickbot.com/tips/*','https://streamelements.com/*/tip*','https://www.streamelements.com/*/tip*'].includes(match), match);
      if(script.matches.some(match=>match.includes('powerchat.live')||match.includes('kickbot.com')))assert.deepEqual(script.js,['support-data.js','support-frame.js'],'provider pages only receive the gated form stylesheet bridge');
      for (const file of [...(script.js || []), ...(script.css || [])]) await readFile(new URL(`../dist/${browser}/${file}`, import.meta.url));
    }
    for(const [host,path] of [['kick.com','/aurora'],['kick.com','/popout/aurora/chat'],['www.kick.com','/aurora'],['player.kick.com','/aurora']]){
      const url=`https://${host}${path}`;
      const matches=pattern=>new RegExp('^'+pattern.replaceAll('.','\\.').replaceAll('*','.*')+'$').test(url);
      const scripts=manifest.content_scripts.filter(group=>group.matches.some(matches)&&!group.exclude_matches?.some(matches)).flatMap(group=>group.js||[]);
      for(const dependency of ['stream-clock.js','performance.js','player-controls.js'])
        assert.equal(scripts.filter(file=>file===dependency).length,1,`${dependency} loads once on ${url}`);
    }
    if (browser === 'firefox') {
      assert.deepEqual(manifest.browser_specific_settings.gecko.data_collection_permissions.required, ['none']);
      assert.equal(manifest.browser_specific_settings.gecko.id,'kick-refined@local.extension','retain the existing add-on identity and storage');
    }
  }
});

test('multiview sessions reject unsafe channels, deduplicate and limit decoder count', () => {
  const state = context.KickRefined.multiState({ channels: ['XQC', 'xqc', '../settings', 'bad?token=abc', 'javascript:alert(1)', 'a', 'b', 'c', 'd', 'e', 'f'], layout: '<script>', chat: 'evil', focus: 'unknown' });
  assert.deepEqual(Array.from(state.channels), ['xqc', 'a', 'b', 'c', 'd', 'e']);
  assert.equal(state.layout, 'grid'); assert.equal(state.chat, 'xqc'); assert.equal(state.focus, 'xqc');
});

test('shared multiview links carry only validated workspace settings on Kick', () => {
  const url = new URL(context.KickRefined.multiURL({ channels: ['xqc', 'synthwave', '../settings'], layout: 'focus', focus: 'synthwave', chat: 'xqc', chatVisible: false }));
  assert.equal(url.origin, 'https://kick.com');
  assert.equal(url.searchParams.get('refined-multi'), 'xqc,synthwave');
  assert.equal(url.searchParams.get('refined-focus'), 'synthwave');
  assert.equal(url.searchParams.get('refined-hide-chat'), '1');
});

test('Immersion layout preferences migrate safely and share only bounded sizes', () => {
  const {multiState,multiURL}=context.KickRefined;
  assert.equal(multiState({channels:['a','b']}).focusSize,74);
  assert.equal(multiState({focusSize:Infinity}).focusSize,74);
  assert.equal(multiState({focusSize:900}).focusSize,80);
  assert.equal(multiState({focusSize:-900}).focusSize,45);
  const url=new URL(multiURL({channels:['a','b'],focusSize:72}));
  assert.equal(url.searchParams.get('immersion-size'),'72');
});

test('player audio bridge rejects unrelated frames and untrusted commands', async () => {
  const source = (await readFile('extension/player-dom.js','utf8')) + '\n' + await readFile(new URL('../extension/player-frame.js', import.meta.url), 'utf8');
  const sent=[],listeners = {}, parent = { postMessage(data) {sent.push(data);} }, video = { closest:()=>null,muted:true,volume:1,paused:true,addEventListener(){} };
  const document = { documentElement: {append(){},hasAttribute:()=>false}, createElement:()=>({}),querySelector:()=>null,addEventListener(){},querySelectorAll: () => [video] };
  const window = { name: 'kick-refined:xqc', parent, top: {}, addEventListener: (name, cb) => { listeners[name] = cb; } };
  class Observer { observe() {} }
  vm.runInNewContext(source, { window, document, MutationObserver: Observer, setTimeout });
  const command={type:'kick-refined:control',session:'test-session',revision:1,muted:false,volume:.37};
  const focusEvent={target:{closest:()=>null},preventDefault(){},stopImmediatePropagation(){}};
  listeners.dblclick(focusEvent);
  assert.equal(sent.filter(data=>data.type==='kick-refined:focus').length,0,'uninitialized embeds cannot request focus');
  listeners.message({ source: {}, origin: 'https://kick.com', data:command });
  assert.equal(video.muted, true);
  listeners.message({ source: parent, origin: 'https://evil.test', data:command });
  assert.equal(video.muted, true);
  listeners.message({ source: parent, origin: 'https://kick.com', data:command });
  assert.equal(video.muted, false);
  assert.equal(video.volume,.37);
  listeners.dblclick(focusEvent);
  assert.equal(sent.at(-1).type,'kick-refined:focus');assert.equal(sent.at(-1).session,'test-session');
  const focusCount=sent.length;listeners.dblclick({...focusEvent,target:{closest:()=>({})}});
  assert.equal(sent.length,focusCount,'double-clicks on player buttons and sliders do not change focus');
  listeners.message({source:parent,origin:'https://kick.com',data:{...command,revision:0,muted:true,volume:0}});
  assert.equal(video.muted,false,'stale control commands do not override newer intent');
  listeners.message({source:parent,origin:'https://kick.com',data:{...command,revision:2,volume:900}});
  assert.equal(video.volume,.37,'invalid media values are rejected');
  listeners.keydown({key:'c',code:'KeyC',composedPath:()=>[],preventDefault(){assert.fail('C should reach Kick');},stopImmediatePropagation(){assert.fail('C should keep propagating');}});
  assert.ok(sent.every(message=>message.type!=='kick-refined:clip'));
  const unowned = { ...window, name: 'ordinary-embed', addEventListener() { throw Error('must not install'); } };
  vm.runInNewContext(source, { window: unowned, document });
});

test('channel quick views accept public fields and reject unsafe social links',()=>{
  const {channelDetails}=context.KickRefined;
  const result=channelDetails({slug:'aurora',user:{username:'Aurora',bio:'Live music',twitter:'aurora_live',instagram:'https://evil.test/phish',youtube:'javascript:alert(1)',discord:'https://discord.gg/music'},livestream:{is_live:true,session_title:'Friday set',viewer_count:1428,categories:[{name:'Music'}]}},'aurora');
  assert.equal(result.streamTitle,'Friday set');assert.equal(result.viewers,'1,428');assert.equal(result.category,'Music');
  assert.deepEqual(Array.from(result.socials,s=>s.href),['https://x.com/aurora_live','https://discord.gg/music']);
  assert.equal(channelDetails({slug:'someone_else'},'aurora'),null);
  assert.equal(channelDetails({slug:'aurora',livestream:null},'aurora').live,'offline');
});

test('tile widths and audio mixing migrate safely into saved and shared layouts',()=>{
  const {multiState,multiURL}=context.KickRefined;
  const state=multiState({channels:['a','b'],mixAudio:true,sizes:{a:900,b:-1,evil:6}});
  assert.equal(state.sizes.a,6);assert.equal(state.sizes.b,2);assert.equal(state.sizes.evil,undefined);
  assert.equal(multiState({mixAudio:'true'}).mixAudio,false);
  assert.equal(multiState().playerMode,'full');assert.equal(multiState({playerMode:'embed'}).playerMode,'embed');assert.equal(new URL(multiURL({channels:['a','b'],playerMode:'embed'})).searchParams.get('immersion-player'),'embed');assert.equal(multiState({playerMode:'full'}).playerMode,'full');assert.equal(multiState({playerMode:'invalid'}).playerMode,'full');assert.equal(new URL(multiURL({channels:['a','b'],playerMode:'full'})).searchParams.get('immersion-player'),'full');
  const url=new URL(multiURL(state));assert.equal(url.searchParams.get('immersion-mix'),'1');assert.deepEqual(JSON.parse(url.searchParams.get('immersion-tiles')),{a:6,b:2});
});

test('a delayed player obeys the latest pause and avoids repeated media setters', async () => {
  const source=(await readFile('extension/player-dom.js','utf8'))+'\n'+await readFile(new URL('../extension/player-frame.js',import.meta.url),'utf8');
  let present=false,hasControls=false,observer,muted=true,volume=1,mutations=0,plays=0,pauses=0,videoQueries=0,leafQueries=0;
  const timers=[],listeners={},mediaEvents={},sent=[],parent={postMessage:message=>sent.push(message)};
  const video={nodeType:1,matches:selector=>selector==='video',closest:()=>null,paused:false,addEventListener(type,callback){mediaEvents[type]=callback;},play(){plays++;this.paused=false;},pause(){pauses++;this.paused=true;},
    get muted(){return muted;},set muted(value){mutations++;muted=value;},
    get volume(){return volume;},set volume(value){mutations++;volume=value;}};
  const window={name:'kick-refined:test',parent,top:{},addEventListener:(name,cb)=>{listeners[name]=cb;}};
  const preview={id:'clip-creator-player',nodeType:1,muted:false,volume:.7,paused:false,closest:()=>({}),matches:selector=>selector==='video',querySelectorAll:()=>[],play(){throw Error('workspace must not play the clip preview');},pause(){throw Error('workspace must not pause the clip preview');}};
  const document={documentElement:{append(){},hasAttribute:()=>false},createElement:()=>({}),querySelector:()=>null,addEventListener(){},querySelectorAll:()=>{videoQueries++;return present?[preview,video]:[];}};
  class Observer{constructor(callback){observer=callback;}observe(){}}
  const KickRefinedPlayerControls={sync:()=>hasControls};
  vm.runInNewContext(source,{window,document,KickRefinedPlayerControls,MutationObserver:Observer,setTimeout:callback=>{timers.push(callback);return timers.length;}});
  const send=(revision,action)=>listeners.message({source:parent,origin:'https://kick.com',data:{type:'kick-refined:control',session:'race-test',revision,muted:true,volume:1,action}});
  send(1,'play');send(2,'pause');present=true;
  const subtree={nodeType:1,matches:()=>false,firstElementChild:video,querySelectorAll:()=>[preview,video]};
  observer([{target:{},addedNodes:[subtree],removedNodes:[]}]);
  while(timers.length)timers.shift()();
  assert.equal(plays,0,'a stale queued play must not run when the video arrives');
  assert.equal(pauses,1);
  const beforeCommands=videoQueries;
  send(3,'play');send(4,'pause');
  assert.equal(videoQueries-beforeCommands,2,'each command discovers the current video elements once');
  assert.equal(plays,1);assert.equal(pauses,2);
  assert.equal(mutations,0,'unchanged volume and mute values never invoke setters');
  assert.equal(preview.muted,false,'the observer and commands never mute clip previews');assert.equal(preview.volume,.7);
  while(timers.length)timers.shift()();
  const beforeEvents=videoQueries;
  for(const type of ['loadedmetadata','loadeddata','canplay','playing','waiting'])mediaEvents[type]();
  assert.equal(timers.length,1,'media events coalesce into one status report');
  while(timers.length)timers.shift()();
  assert.equal(videoQueries,beforeEvents,'media events and status reuse discovered videos');
  volume=.25;mediaEvents.volumechange();
  assert.equal(volume,1,'native volume changes without a gesture restore workspace audio');
  while(timers.length)timers.shift()();
  assert.equal(videoQueries,beforeEvents,'volume enforcement uses the changed video directly');
  const beforeNoise=videoQueries,leaf={nodeType:1,matches:()=>false,querySelectorAll:()=>{leafQueries++;return [];}};
  for(let batch=0;batch<20;batch++)observer([{target:{},addedNodes:Array.from({length:25},()=>leaf),removedNodes:[]}]);
  assert.equal(timers.length,0);assert.equal(videoQueries,beforeNoise);assert.equal(leafQueries,0);
  hasControls=true;
  const bar={closest:selector=>selector==='.z-controls.bottom-0'?bar:null};
  observer([{target:bar,addedNodes:[leaf],removedNodes:[]}]);
  while(timers.length)timers.shift()();
  assert.equal(videoQueries-beforeNoise,0,'controls hydration schedules a status report without a video scan');
  assert.equal(sent.at(-1).hasWorkspaceControls,true);
  present=false;observer([{target:{},addedNodes:[],removedNodes:[subtree]}]);
  while(timers.length)timers.shift()();
  assert.equal(sent.at(-1).hasVideo,false,'removing the video reports its absence');
});

test('shared links round-trip full workspace options and tolerate invalid optional maps', () => {
  const {multiState, multiURL, parseMultiURL} = context.KickRefined;
  const state = multiState({
    channels: ['alpha', 'beta'], focus: 'beta', chatVisible: false, layout: 'focus',
    sizes: {alpha: 4}, playerMode: 'embed', playerModes: {beta: 'full'},
    mixAudio: true, suspendOffscreen: true
  });
  const url = new URL(multiURL(state));
  assert.deepEqual(parseMultiURL(url.href), state);
  url.searchParams.set('immersion-tiles', '{');
  assert.equal(Object.keys(parseMultiURL(url.href).sizes).length, 0);
  assert.equal(parseMultiURL('https://kick.com/'), null);
});

test('shared links retain custom splits, audio lock and pinned chat', () => {
  const {multiState, multiURL, parseMultiURL} = context.KickRefined;
  const state = multiState({
    channels: ['alpha', 'beta'],
    studio: {mode:'custom', tree:['x', 0.65, 'alpha', 'beta'], lockAudio:true, pinChat:true}
  });
  const url = new URL(multiURL(state));
  assert.deepEqual(parseMultiURL(url.href), state);
  url.searchParams.set('immersion-studio', '{"mode":"custom","tree":"other"}');
  assert.equal(parseMultiURL(url.href).studio.mode, 'auto');
  url.searchParams.set('immersion-studio', '{');
  assert.equal(parseMultiURL(url.href).studio, undefined);
});

test('missing links never become channels named null or undefined', () => {
  for (const value of [null, undefined, false, 123]) assert.equal(context.KickRefined.channelSlug(value), null);
});
