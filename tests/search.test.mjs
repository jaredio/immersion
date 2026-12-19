import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../extension/search.js',import.meta.url),'utf8');
const shared=await readFile(new URL('../extension/shared.js',import.meta.url),'utf8');
function setup(extra={}){const context=vm.createContext({URL,URLSearchParams,AbortController,AbortSignal,DOMException,TextDecoder,setTimeout,clearTimeout,location:{origin:'https://kick.com'},...extra});vm.runInContext(shared,context);vm.runInContext(source,context);return context.KickRefinedSearch;}
const api=setup(),id='clip_01M5VG3B8WEFY068DP0GCHKSGW';
const clip={id,title:'Road trip moment',duration:30,views:1200,created_at:'2026-10-20T10:00:00Z',privacy:'public',channel:{slug:'cobbruvs'},creator:{slug:'clipper'},category:{name:'IRL'},thumbnail_url:`https://clips.kick.com/${id}/thumbnail.webp`};

test('partial clip retries preserve successful pages and retry only failed channels at the same cursor',async()=>{
 const requests=[];let fail=true;
 const service=setup({fetch:async url=>{const channel=new URL(url).pathname.split('/')[4];requests.push(channel);if(channel==='bad'&&fail)throw Error('Temporary failure');return new Response(JSON.stringify({clips:[{...clip,id:channel==='bad'?'clip_01M5VG3B8WEFY068DP0GCHKSGX':id,channel:{slug:channel}}]}));}}).create();
 const q=api.parse('clips:good,bad');const first=await service.search(q);
 assert.equal(first.rows.length,1);assert.deepEqual(Array.from(first.failedChannels),['bad']);
 fail=false;const recovered=await service.search(q,{retryFailed:true});
 assert.equal(recovered.rows.length,2);assert.deepEqual(requests,['good','bad','bad']);assert.equal(recovered.failedChannels.length,0);
});

test('scoped channel search retries only failed scopes and retains successful rows',async()=>{
 const calls=[];let fail=true;
 const service=setup({fetch:async url=>{const slug=new URL(url).pathname.split('/').pop();calls.push(slug);if(slug==='bad'&&fail)throw Error('Temporary');return new Response(JSON.stringify({slug,user:{username:slug},livestream:null}));}}).create();
 const q=api.parse('channel:good,bad');const first=await service.search(q);assert.equal(first.rows.length,1);
 fail=false;const second=await service.search(q,{retryFailed:true});assert.equal(second.rows.length,2);assert.deepEqual(calls,['good','bad','bad']);
});

test('a failed later clip page retries its cursor without fetching successful scopes again',async()=>{
 const calls=[];let fail=true;
 const service=setup({fetch:async url=>{const parsed=new URL(url),slug=parsed.pathname.split('/')[4],cursor=parsed.searchParams.get('cursor')||'';calls.push([slug,cursor]);if(slug==='bad'&&cursor&&fail)throw Error('Temporary');const suffix=slug==='good'?(cursor?'Y':'W'):(cursor?'Z':'X');return new Response(JSON.stringify({clips:[{...clip,id:id.slice(0,-1)+suffix,channel:{slug}}],...(!cursor?{nextCursor:slug+'-next'}:{})}));}}).create();
 const q=api.parse('clips:good,bad');await service.search(q);const partial=await service.search(q,{append:true});assert.equal(partial.rows.length,3);
 fail=false;const retry=await service.search(q,{retryFailed:true});assert.equal(retry.rows.length,4);
 assert.deepEqual(calls,[['good',''],['bad',''],['good','good-next'],['bad','bad-next'],['bad','bad-next']]);
});
test('search parses multiple scopes, quoted phrases, exclusions and typed filters',()=>{
 const q=api.parse('clips:cobbruvs,xqc "road trip" -spoiler category:IRL sort:views after:2026-10-01 before:2026-10-28 creator:clipper views:>100 duration:<60');
 assert.equal(q.type,'clips');assert.deepEqual(Array.from(q.channels),['cobbruvs','xqc']);assert.deepEqual(Array.from(q.terms),['road trip']);assert.equal(q.views.op,'>');assert.equal(q.before,Date.parse('2026-10-28T23:59:59.999Z'));
 assert.equal(api.fits(api.normalize({clips:[clip]},'clips','cobbruvs')[0],q),true);assert.equal(api.parse('type:vods channel:xqc "late night"').type,'vods');assert.equal(api.parse('category:"Just Chatting" live:true').category,'just chatting');assert.equal(api.parse('https://kick.com/XQC').terms[0],'xqc');
 assert.equal(api.parse('clips:cobbruvs "title: chapter"').terms[0],'title: chapter','quoted text is literal rather than another operator');
});

test('visible search controls round-trip advanced filters without changing their meaning',()=>{
 for(const value of ['clips:cobbruvs,xqc "road trip" -spoiler category:"Just Chatting" sort:views after:2026-10-01 before:2026-10-28 creator:clipper views:>100 duration:<60','remote live:true','vods:xqc time:week "title: chapter"']){
  const query=api.parse(value);assert.deepEqual(api.parse(api.serialize(query)),query);
 }
});

test('an unscoped media tab can prompt for a channel without inventing one',()=>{
 assert.throws(()=>api.parse('type:clips'),/Choose a channel/);
 const draft=api.parse('type:clips',{allowUnscoped:true});assert.equal(draft.type,'clips');assert.equal(draft.channels.length,0);
 assert.equal(api.serialize(draft),'type:clips');
});

test('channel relevance favors exact names, then prefixes, with stable ties and numeric viewer sorting',()=>{
 const rows=[{slug:'other',live:'live',views:10000},{slug:'remoteextra',views:12},{slug:'remote',views:4},{slug:'pinned',views:null}];
 assert.deepEqual(Array.from(api.rank(rows,api.parse('remote'),['pinned']),row=>row.slug),['remote','remoteextra','pinned','other']);
 assert.deepEqual(Array.from(api.rank(rows,api.parse('sort:views')),row=>row.slug),['other','remoteextra','remote','pinned']);
});
test('malformed and unsupported filters fail clearly before fetching',()=>{
 for(const query of ['clips:../../x','clips:cobbruvs vods:xqc','clips:cobbruvs,xqc,foo,bar','clips:cobbruvs after:2026-02-31','clips:cobbruvs after:2026-10-28 before:2026-10-01','duration:30','vods:xqc creator:foo','live:maybe','foo:bar','"unclosed','clips:cobbruvs views:>abc','clips:cobbruvs sort:bogus'])assert.throws(()=>api.parse(query),query);
});
test('search normalizes only public media and safe image/watch destinations',()=>{
 const result=api.normalize({clips:[clip,{...clip,privacy:'private'},{...clip,id:'javascript:alert(1)'},{...clip,channel:{slug:'someone_else'}}]},'clips','cobbruvs');assert.equal(result.length,1);assert.equal(result[0].href,`https://kick.com/cobbruvs/clips/${id}`);
 assert.equal(api.image('https://files.kick.com.evil.test/photo'),'');assert.equal(api.image('https://user:pass@files.kick.com/photo'),'');assert.equal(api.duration(7384),'2:03:04');assert.equal(api.duration(30),'0:30');
 const channels=api.normalize({channels:[{slug:'xqc',isLive:false,user:{username:'xQc',profilePic:'https://files.kick.com/x.webp'}},{slug:'../settings'},{slug:'bad',is_banned:true}]},'channels');assert.equal(channels.length,1);assert.equal(channels[0].live,'offline');assert.equal(channels[0].views,null);
});
test('clip search caches pages, safely encodes cursors and does not repeat a cursor',async()=>{
 const requests=[];const cursor='{"id":"next&value","view":1200}';const service=setup({fetch:async(url,options)=>{requests.push({url,options});return new Response(JSON.stringify(new URL(url).searchParams.has('cursor')?{clips:[{...clip,id:'clip_01M5VG3B8WEFY068DP0GCHKSGX'}],nextCursor:cursor}:{clips:[clip],nextCursor:cursor}));}}).create();const query=api.parse('clips:cobbruvs sort:views');
 assert.equal((await service.search(query)).more,true);const next=await service.search(query,{append:true});assert.equal(next.rows.length,2);assert.equal(next.more,false);assert.equal(new URL(requests[1].url).searchParams.get('cursor'),cursor);assert.equal(requests[0].options.credentials,'omit');await service.search(query);assert.equal(requests.length,2,'repeated searches reuse parsed public responses');service.destroy();
});
test('new searches abort old requests instead of returning stale results',async()=>{
 let cancelled=false;const service=setup({fetch:(url,options)=>url.includes('slow')?new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>{cancelled=true;reject(new DOMException('Cancelled','AbortError'));},{once:true})):Promise.resolve(new Response(JSON.stringify({channels:[{slug:'fast',isLive:true,user:{username:'Fast'}}]})))}).create();
 const old=service.search(api.parse('slow')).catch(error=>error.name);const current=await service.search(api.parse('fast'));assert.equal(await old,'AbortError');assert.equal(cancelled,true);assert.equal(current.rows[0].slug,'fast');service.destroy();
});

test('identical clip-page requests share one fetch and cache across independently canceled search controllers',async()=>{
 const requests=[];
 const search=setup({fetch:(url,{signal})=>new Promise((resolve,reject)=>{
   requests.push({url,signal,resolve});
   signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
 })});
 const q=search.parse('clips:cobbruvs sort:views'),palette=search.create(),profile=search.create();
 const canceled=assert.rejects(palette.search(q),{name:'AbortError'});
 const loading=profile.search(q);
 assert.equal(requests.length,1);
 palette.destroy();await canceled;
 assert.equal(requests[0].signal.aborted,false);
 requests[0].resolve(Response.json({clips:[clip],nextCursor:'older'}));
 assert.equal((await loading).rows[0].key,'clip:'+id);
 profile.destroy();
 const next=search.create();
 assert.equal((await next.search(q)).more,true);
 assert.equal(requests.length,1,'a later controller reuses the decoded first page');
 const page=assert.rejects(next.search(q,{append:true}),{name:'AbortError'});
 next.cancel();await page;
 assert.equal(requests[1].signal.aborted,true,'the request aborts once its last consumer cancels');
 const retry=next.search(q,{append:true});
 assert.equal(requests.length,3,'canceling a request does not cache a failure');
 assert.equal(requests[1].url,requests[2].url);
 requests[2].resolve(Response.json({clips:[],nextCursor:''}));
 assert.equal((await retry).more,false);
 next.destroy();
});

for(const filter of ['type','sort','time'])for(const value of ['constructor','__proto__','toString','hasOwnProperty']){
 test(`search rejects inherited object property ${filter}:${value}`,()=>{
  assert.throws(()=>api.parse(`channel:cobbruvs ${filter}:${value}`),/Use /);
 });
}

test('clip pagination detects cursor cycles of any length without replaying earlier pages',async()=>{
 const calls=[],cursors=['a','b','c','a'];
 const service=setup({fetch:async url=>{calls.push(new URL(url).searchParams.get('cursor')||'');return new Response(JSON.stringify({clips:[clip],nextCursor:cursors[calls.length-1]}));}}).create();
 const query=api.parse('clips:cobbruvs');let result;
 for(let i=0;i<4;i++)result=await service.search(query,{append:i>0});
 assert.equal(result.more,false);assert.deepEqual(calls,['','a','b','c']);assert.equal(result.rows.length,1);
 await service.search(query,{append:true});assert.equal(calls.length,4);service.destroy();
});

test('the profile clip pager follows the archive beyond search limits, retries and deduplicates',async()=>{
 const calls=[];let fail=true;
 const service=setup({fetch:async url=>{
  const params=new URL(url).searchParams,index=Number(params.get('cursor')||0);calls.push(index);
  assert.equal(params.get('sort'),'date');assert.equal(params.get('time'),'all');
  if(index===11&&fail){fail=false;return new Response('',{status:503});}
  const clips=Array.from({length:20},(_,i)=>({...clip,id:'clip_'+String(index*20+i).padStart(26,'0')}));
  if(index)clips.unshift({...clip,id:'clip_'+String(index*20-1).padStart(26,'0')});
  return Response.json({clips,nextCursor:index===13?'10':String(index+1)});
 }});
 const pager=service.clipPager('cobbruvs'),rows=[];
 const first=pager.next();
 assert.equal(pager.next(),first,'concurrent callers share the same page');
 rows.push(...(await first).rows);
 for(let index=1;index<=13;index++){
  if(index===11)await assert.rejects(pager.next(),/unavailable/);
  const page=await pager.next();
  rows.push(...page.rows);
  assert.equal(page.more,index<13);
 }
 assert.equal(rows.length,280);
 assert.equal(calls.filter(index=>index===11).length,2);
 assert.equal(calls.filter(index=>index===10).length,1,'a cursor cycle never replays the old page');
 assert.equal((await pager.next()).rows.length,0);
 pager.destroy();
});

test('cached recordings cannot return after their request has been superseded',async()=>{
 const recording={session_title:'Cached',duration:1000,video:{uuid:'12345678-1234-1234-1234-123456789abc'}};
 const service=setup({fetch:async()=>new Response(JSON.stringify([recording]))}).create();
 assert.equal((await service.recordings('alpha')).length,1);
 const old=service.recordings('alpha');const rejected=assert.rejects(old,error=>error.name==='AbortError');
 service.cancel();await rejected;service.destroy();
});

test('serialized queries round-trip quotes, backslashes, Unicode and operator-like literal terms',()=>{
 for(const term of ['hello world','title: chapter','a "quoted" phrase','path\\file','\u4e2d\ud83c\udfb5','line\nbreak']){
  const query=api.parse('clips:cobbruvs');query.terms=[term];assert.equal(JSON.stringify(api.parse(api.serialize(query))),JSON.stringify(query));
 }
});

test('retry refetches a structurally invalid clip page while keeping successful pages cached',async()=>{
 const calls=[];
 const service=setup({fetch:async url=>{
  const channel=new URL(url).pathname.split('/')[4];calls.push(channel);
  if(channel==='bad'&&calls.filter(value=>value==='bad').length===1)return Response.json({clips:null});
  return Response.json({clips:[{...clip,id:channel==='good'?id:id.slice(0,-1)+'X',channel:{slug:channel}}]});
 }}).create();
 const query=api.parse('clips:good,bad');
 assert.deepEqual(Array.from((await service.search(query)).failedChannels),['bad']);
 assert.equal((await service.search(query,{retryFailed:true})).rows.length,2);
 assert.deepEqual(calls,['good','bad','bad']);service.destroy();
});

test('an unrelated channel payload cannot replace a result and is fetched again on retry',async()=>{
 let calls=0;
 const service=setup({fetch:async()=>Response.json({slug:++calls===1?'unrelated':'alpha'})}).create();
 const query=api.parse('channel:alpha');
 await assert.rejects(service.search(query),/unavailable/);
 assert.equal((await service.search(query,{retryFailed:true})).rows[0].slug,'alpha');
 assert.equal(calls,2);service.destroy();
});

test('empty channel results are cached and invalid response shapes can recover immediately',async()=>{
 let calls=0;
 const service=setup({fetch:async()=>Response.json(++calls===1?{channels:null}:{channels:[]})}).create();
 const query=api.parse('alpha');
 await assert.rejects(service.search(query),/unavailable/);
 assert.equal((await service.search(query)).rows.length,0);
 assert.equal((await service.search(query)).rows.length,0);
 assert.equal(calls,2);service.destroy();
});

test('channel search accepts direct and wrapped results while retaining only the explicit scope',async()=>{
 const channel={slug:'alpha',user:{username:'Alpha'}};
 const service=setup({fetch:async url=>Response.json(new URL(url).pathname==='/api/search'?channel:{channels:[{slug:'beta'},channel]})}).create();
 assert.deepEqual(Array.from((await service.search(api.parse('alpha'))).rows,row=>row.slug),['alpha']);
 assert.deepEqual(Array.from((await service.search(api.parse('channel:alpha'))).rows,row=>row.slug),['alpha']);
 service.destroy();
});

test('malformed recording responses are never reused on retry',async()=>{
 let calls=0;
 const service=setup({fetch:async url=>new URL(url).pathname.endsWith('/videos')?Response.json(++calls===1?{}:[]):new Response('',{status:503})}).create();
 await assert.rejects(service.recordings('alpha'),/unavailable/);
 assert.equal((await service.recordings('alpha')).length,0);
 assert.equal((await service.recordings('alpha')).length,0);
 assert.equal(calls,2);service.destroy();
});

test('the current VOD feed preserves pin status and validates each recording thumbnail',async()=>{
 const ids=Array.from({length:5},(_,i)=>'12345678-1234-1234-1234-'+String(i).padStart(12,'0'));
 const thumbnail=id=>`https://web.kick.com/api/v1/videos/${id}/thumbnails/1200.jpeg`;
 const entries=ids.map((id,i)=>({id,is_pinned:i===1,is_live:i===3,status:i===4?'private':'public',channel:{slug:'alpha'},duration:120+i,viewer_count:100,start_time:'2026-11-01T12:00:00Z',title:`VOD ${i}`,thumbnail:{src:thumbnail(i===2?ids[0]:id)}}));
 const calls=[];
 const search=setup({fetch:async url=>{
  calls.push(url);
  return Response.json(new URL(url).hostname==='web.kick.com'?{data:entries}:{slug:'alpha',id:42});
 }});
 const service=search.create(),rows=await service.recordings('alpha');
 assert.deepEqual(Array.from(rows,row=>[row.title,row.pinned,row.image]),[
  ['VOD 0',false,thumbnail(ids[0])],['VOD 1',true,thumbnail(ids[1])],['VOD 2',false,'']
 ]);
 assert.equal(rows[1].duration,121);
 assert.equal((await search.create().search(search.parse('vods:alpha'))).rows.length,3);
 assert.deepEqual(calls,['https://kick.com/api/v2/channels/alpha','https://web.kick.com/api/v1/channels/42/videos']);
 service.destroy();
});

test('the legacy VOD fallback does not reuse Kick’s live thumbnail',async()=>{
 const uuid='12345678-1234-1234-1234-123456789abc';
 const search=setup({fetch:async url=>new URL(url).pathname.endsWith('/videos')
  ?Response.json([{session_title:'Archived',video:{uuid},thumbnail:{src:'https://web.kick.com/api/v1/channels/42/thumbnail.jpeg?height=720'}}])
  :new Response('',{status:503})});
 const service=search.create(),[row]=await service.recordings('alpha');
 assert.equal(row.image,'');
 service.destroy();
});

test('equal search ranking scores preserve input order and leave caller rows untouched',()=>{
 const rows=[{slug:'b',views:1},{slug:'a',views:1},{slug:'c',views:0},{slug:'d',views:null}];
 for(const query of ['','sort:views'])assert.deepEqual(Array.from(api.rank(rows,api.parse(query))),rows);
 assert.deepEqual(rows.map(row=>row.slug),['b','a','c','d']);
});

test('channel relevance matches the reference ranking over mixed 300-row catalogs',()=>{
 let seed=0x5eed;
 const next=limit=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed%limit;};
 for(const prefix of ['alpha','beta','gamma','delta']){
  const rows=Array.from({length:300},(_,index)=>({slug:next(4)===0?`${prefix}${index}`:`stream${index}`,live:next(3)===0?'live':'offline',views:next(5)===0?null:next(80)}));
  rows.push({slug:prefix,live:'offline',views:0});
  const pinned=rows.filter(()=>next(7)===0).slice(0,30).map(row=>row.slug);
  const score=row=>(row.slug===prefix?1000:row.slug.startsWith(prefix)?500:0)+(pinned.includes(row.slug)?100:0)+(row.live==='live'?10:0);
  const expected=[...rows].sort((a,b)=>score(b)-score(a));
  assert.deepEqual(Array.from(api.rank(rows,api.parse(prefix),pinned)),expected);
  assert.deepEqual(Array.from(api.rank(rows,api.parse('sort:views'),pinned)),[...rows].sort((a,b)=>(b.views??-1)-(a.views??-1)));
 }
});

test('unknown clip duration cannot satisfy numeric filters', () => {
  const query = api.parse('clips:cobbruvs duration:<10');
  for (const duration of [null, undefined, false, '']) {
    const [row] = api.normalize({clips: [{...clip, duration}]}, 'clips', 'cobbruvs');
    assert.equal(row.duration, null);
    assert.equal(api.fits(row, query), false);
  }
});

test('multi-channel pagination stops when the visible results are full', async () => {
  const service = setup({fetch: async url => {
    const parsed = new URL(url);
    const slug = parsed.pathname.split('/')[4];
    const page = Number(parsed.searchParams.get('cursor'));
    const clips = Array.from({length: 40}, (_, i) => ({
      ...clip, id: 'clip_' + (slug + (page * 40 + i)).padStart(26, '0'), channel: {slug}
    }));
    return new Response(JSON.stringify({clips, nextCursor: String(page + 1)}));
  }}).create();
  const query = api.parse('clips:a,b,c');
  const first = await service.search(query);
  assert.equal(first.rows.length, 120);
  assert.equal(first.more, true);
  const next = await service.search(query, {append: true});
  assert.equal(next.rows.length, 200);
  assert.equal(next.more, false);
});

test('an exact display name ranks above pinned partial matches',()=>{const rows=[{slug:'pinned',title:'Remote Host Highlights',live:'live'},{slug:'remotehost',title:'Remote Host',live:'offline'}];assert.equal(api.rank(rows,api.parse('"Remote Host"'),['pinned'])[0].slug,'remotehost');});

test('short global queries wait for Kick minimum length without making a request',async()=>{let requests=0;const service=setup({fetch:async()=>{requests++;return Response.json({channels:[]});}}).create();for(const query of ['j','jj']){const result=await service.search(api.parse(query));assert.equal(result.rows.length,0);assert.equal(result.more,false);}assert.equal(requests,0);await service.search(api.parse('jjj'));assert.equal(requests,1);});

test('empty legacy date cursors switch to the current clip feed and preserve its cursor',async()=>{
 const urls=[],next='opaque-next==';const service=setup({fetch:async url=>{urls.push(url);const u=new URL(url);
  if(u.pathname==='/api/v2/channels/cobbruvs')return Response.json({id:42,slug:'cobbruvs'});
  if(u.hostname==='web.kick.com'){assert.equal(u.pathname,'/api/v1/channels/42/clips');return Response.json({data:{clips:[{...clip,views:undefined,views_count:321},{...clip,id:'clip_01M5VG3B8WEFY068DP0GCHKSGX',channel:{slug:'wrong'}}],cursor:u.searchParams.has('cursor')?'':next}});}
  return Response.json({clips:[],nextCursor:JSON.stringify({view:0,id})});
 }}).clipPager('cobbruvs');
 const first=await service.next();assert.equal(first.rows.length,1);assert.equal(first.rows[0].views,321);assert.equal(first.more,true);await service.next();assert.equal(new URL(urls.at(-1)).searchParams.get('cursor'),next);assert.equal(urls.filter(url=>new URL(url).pathname.endsWith('/cobbruvs/clips')).length,1);service.destroy();
});

test('quoted leading hyphens stay literal while exclusions survive serialization', () => {
  const query = api.parse('clips:cobbruvs "-intro" -"end credits" -spoiler');
  assert.deepEqual([...query.terms], ['-intro']);
  assert.deepEqual([...query.exclude], ['end credits', 'spoiler']);
  assert.deepEqual(api.parse(api.serialize(query)), query);
});

test('clip and recording IDs must be strings even when an array coerces to a valid ID', async () => {
  assert.equal(api.normalize({clips:[{...clip,id:[id]}]}, 'clips', 'cobbruvs').length, 0);
  const uuid = '12345678-1234-1234-1234-123456789abc';
  const service = setup({fetch:async url=>url.endsWith('/videos')
    ? Response.json([{video:{uuid:[uuid]}},{video:{uuid}}])
    : Response.json({slug:'alpha'})}).create();
  assert.equal((await service.recordings('alpha')).length, 1);
});

test('visible filters recognize all scope aliases and keep quoted phrases intact', () => {
  for(const alias of ['clip','vod','videos','channels','in']) {
    assert.equal(api.parseInput(alias+':alpha').explicit,true);
  }
  const {query,explicit}=api.parseInput('remote "type:clips" "-intro" -"last word"');
  assert.equal(explicit,false);
  const field=api.serialize(query,{termsOnly:true});
  assert.equal(field,'remote "type:clips" "-intro" -"last word"');
  assert.deepEqual(api.parse(field),query);
});
