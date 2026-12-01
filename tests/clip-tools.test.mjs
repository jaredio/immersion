import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {BlobSource,Input,MP4} from '../node_modules/mediabunny/dist/bundles/mediabunny.min.mjs';
const context=vm.createContext({URL});
for(const file of ['chat-clips','clip-tools','clip-download'])vm.runInContext(await readFile(`extension/${file}.js`,'utf8'),context);
const tools=context.KickRefinedClipTools,id='clip_01M5VG3B8WEFY068DP0GCHKSGW',base=`https://clips.kick.com/clips/ab/${id}/playlist.m3u8`,clip={id,channel:'native'};
const parse=text=>context.KickRefinedClipDownload.playlist('#EXTM3U\n'+text,base,id);
for(const status of [404,410])test(`expired replay (${status}) is terminal and does not offer pointless retries`,()=>{
 const failure=tools.replayFailure({status});assert.equal(failure.retryable,false);assert.match(failure.message,/no longer has chat replay/);
});
for(const [label,error,pattern]of [['blocked',{status:403},/blocked/],['rate limited',{status:429},/limiting/],['timeout',{name:'TimeoutError'},/timed out/],['cross-origin failure',{name:'TypeError'},/Reload the updated extension/],['server failure',{status:503},/temporarily unavailable/]])test(`replay reports ${label} and allows recovery`,()=>{
 const failure=tools.replayFailure(error);assert.equal(failure.retryable,true);assert.match(failure.message,pattern);
});
test('channel identity comes from the broadcaster, with bounded names and trusted images',()=>{
 const data=tools.details({channel_id:3,started_at:'2026-11-15T04:29:20Z',channel:{slug:'NATIVE',username:'Native',profile_picture:'https://files.kick.com/avatar.webp'}},clip);
 assert.equal(data.channelName,'Native');assert.equal(data.channelImage,'https://files.kick.com/avatar.webp');assert.equal(data.replay.channelId,3);
 assert.equal(tools.details({channel:{slug:'clipper',username:'Wrong',profile_picture:'https://files.kick.com/other'}},clip).channelName,'native');
 for(const value of ['https://files.kick.com.evil.test/x','javascript:alert(1)','https://user@files.kick.com/x','http://files.kick.com/x'])assert.equal(tools.details({channel:{slug:'native',profile_picture:value}},clip).channelImage,'');
});
test('missing or malformed replay anchors cannot query another channel or date',()=>{
 for(const data of [{},{channel_id:-1,started_at:'2026-11-15T00:00:00Z'},{channel_id:1,started_at:'bad'},{channel_id:'1/other',started_at:'2026-11-15T00:00:00Z'}])assert.equal(tools.details(data,clip).replay,null);
});
test('HLS byte ranges retain implicit offsets only for the same resource',()=>{
 const data=parse('#EXT-X-BYTERANGE:10@20\n#EXTINF:1,\n1.ts\n#EXT-X-BYTERANGE:12\n#EXTINF:1,\n1.ts\n#EXT-X-ENDLIST');
 assert.equal(data.segments[0].range.start,20);assert.equal(data.segments[1].range.start,30);assert.equal(data.segments[1].range.end,41);
 assert.throws(()=>parse('#EXT-X-BYTERANGE:10\n#EXTINF:1,\n1.ts\n#EXT-X-ENDLIST'),/range/);
 assert.throws(()=>parse('#EXT-X-BYTERANGE:10@20\n#EXTINF:1,\n1.ts\n#EXT-X-BYTERANGE:12\n#EXTINF:1,\n2.ts\n#EXT-X-ENDLIST'),/range/);
});
test('MP4 initialization and master rendition selection preserve approved clip URLs',()=>{
 const media=parse('#EXT-X-MAP:URI="init.mp4",BYTERANGE="100@0"\n#EXTINF:1,\nsegment.m4s\n#EXT-X-ENDLIST');assert.equal(media.init.range.end,99);
 assert.equal(parse('#EXT-X-STREAM-INF:BANDWIDTH=500\nlow.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=2000\nhigh.m3u8').variant,new URL('high.m3u8',base).href);
});
for(const [name,text] of Object.entries({external:'#EXTINF:1,\nhttps://evil.test/segment.ts\n#EXT-X-ENDLIST',traversal:'#EXTINF:1,\n../../another/segment.ts\n#EXT-X-ENDLIST',encrypted:'#EXT-X-KEY:METHOD=AES-128,URI="key"\n#EXTINF:1,\n1.ts\n#EXT-X-ENDLIST',live:'#EXTINF:1,\n1.ts',duration:'#EXTINF:601,\n1.ts\n#EXT-X-ENDLIST',discontinuity:'#EXT-X-DISCONTINUITY\n#EXTINF:1,\n1.ts\n#EXT-X-ENDLIST',audio:'#EXT-X-MEDIA:TYPE=AUDIO,URI="audio.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=100\nvideo.m3u8',overflow:'#EXT-X-BYTERANGE:9007199254740992@0\n#EXTINF:1,\n1.ts\n#EXT-X-ENDLIST'}))test(`unsupported ${name} playlists fail without requesting media`,()=>assert.throws(()=>parse(text)));
test('download filenames strip path separators, control characters and invalid Windows filename characters',()=>{
 const filename=tools.filename(clip,'a/b\\c:<x>?\u0000');assert.match(filename,/^native-abcx-/);assert.ok(filename.endsWith('.mp4'));assert.ok(tools.filename(clip,'x'.repeat(1000)).length<180);
});
test('replay messages are bounded, ordered, deduplicated and restricted to the clip timeline',()=>{
 const replay={startedAt:Date.parse('2026-11-15T00:00:00Z')},message=(id,time,content='hi')=>({id,created_at:new Date(replay.startedAt+time*1000).toISOString(),content,sender:{username:'Viewer',identity:{color:'red;display:none'}}});
 const rows=tools.messages({data:{messages:[message('b',2),message('a',1,'<img onerror=alert(1)>'),message('a',1),message('before',-1),message('after',61)]}},replay,60);
 assert.equal(rows.length,2);assert.equal(rows[0].id,'a');assert.equal(rows[0].content,'<img onerror=alert(1)>');assert.equal(rows[0].color,'#b8b8c8');assert.throws(()=>tools.messages({},replay,60));
});

async function downloader(fetch){
 const ctx=vm.createContext({URL,Blob,Response,Uint8Array,AbortController,setTimeout,clearTimeout,fetch});
 ctx.KickRefined={readText:response=>response.text(),api:{runtime:{getURL:file=>new URL(file.startsWith('vendor/')?'../node_modules/mediabunny/dist/bundles/mediabunny.min.mjs':'../extension/'+file,import.meta.url).href}}};
 for(const file of ['chat-clips','clip-tools','clip-download']){
  vm.runInContext(await readFile(`extension/${file}.js`,'utf8'),ctx,{importModuleDynamically:vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER});
 }
 return ctx.KickRefinedClipDownload.download;
}
const media=async(name,folder='')=>readFile(new URL(`./clip-media/${folder}${name}`,import.meta.url));
async function verifyMP4(blob,codec){
 assert.equal(blob.type,'video/mp4');
 const bytes=Buffer.from(await blob.arrayBuffer()),boxes=[];
 for(let at=0;at<bytes.length;){
  const size=bytes.readUInt32BE(at);assert.ok(size>=8&&at+size<=bytes.length);
  boxes.push(bytes.toString('ascii',at+4,at+8));at+=size;
 }
 assert.ok(boxes.includes('moov'));assert.ok(!boxes.includes('moof'),'export uses a regular MP4 container');
 const input=new Input({formats:[MP4],source:new BlobSource(blob)});
 try{
  const video=await input.getPrimaryVideoTrack();
  assert.equal(await video.getCodec(),codec);
  assert.equal(await video.getFirstTimestamp(),0);
  assert.ok(Math.abs(await input.computeDuration()-4)<.1,'duration matches both media segments');
 }finally{input.dispose();}
}
for(const [name,folder,codec,requests] of [
 ['MPEG-TS','','avc',['playlist.m3u8','segment-0.ts','segment-1.ts']],
 ['fragmented MP4','vp9/','vp9',['playlist.m3u8','init.mp4','segment-0.m4s','segment-1.m4s']]
])test(`${name} is exported as a regular MP4 with a finite video timeline`,async()=>{
 const calls=[],download=await downloader(async url=>{
  const name=new URL(url).pathname.split('/').pop();calls.push(name);
  return new Response(await media(name,folder));
 });
 const states=[],blob=await download({src:base},clip,{
  signal:new AbortController().signal,onProgress:value=>states.push(value),onProcessing:()=>states.push('processing')
 });
 await verifyMP4(blob,codec);
 assert.deepEqual(states,[50,100,'processing']);assert.deepEqual(calls,requests);
});
test('range downloads send exact headers and handle servers returning the full object',async()=>{
 const ranges=[],init=await media('init.mp4','vp9/'),first=await media('segment-0.m4s','vp9/'),second=await media('segment-1.m4s','vp9/');
 const download=await downloader(async(url,options)=>{
  if(url.endsWith('.m3u8'))return new Response(`#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXT-X-BYTERANGE:${first.length}@2\n#EXTINF:2,\nclip.m4s\n#EXT-X-BYTERANGE:${second.length}\n#EXTINF:2,\nclip.m4s\n#EXT-X-ENDLIST`);
  if(url.endsWith('init.mp4'))return new Response(init);
  ranges.push(options.headers.Range);return new Response(Buffer.concat([Buffer.from('xx'),first,second]));
 });
 await verifyMP4(await download({src:base},clip,{signal:new AbortController().signal}),'vp9');
 assert.deepEqual(ranges,[`bytes=2-${first.length+1}`,`bytes=${first.length+2}-${first.length+second.length+1}`]);
});
test('direct MP4 exports report byte progress and reject an hours-long video timeline',async()=>{
 const parts=await Promise.all(['init.mp4','segment-0.m4s','segment-1.m4s'].map(name=>media(name,'vp9/')));
 const progress=[],direct=new URL('clip.mp4',base).href;
 const download=await downloader(async()=>{
  const stream=new ReadableStream({start(controller){for(const part of parts)controller.enqueue(part);controller.close();}});
  return new Response(stream,{headers:{'content-length':parts.reduce((size,part)=>size+part.length,0)}});
 });
 await verifyMP4(await download({src:direct,duration:4},clip,{signal:new AbortController().signal,onProgress:value=>progress.push(value)}),'vp9');
 assert.ok(progress.some(value=>value>0&&value<100));assert.equal(progress.at(-1),100);
 const end=parts[2],tfdt=end.indexOf('tfdt');
 assert.equal(end[tfdt+4],1);
 end.writeBigUInt64BE(8640000000n,tfdt+8);
 await assert.rejects(download({src:direct,duration:4},clip,{signal:new AbortController().signal}),/duration/);
});
test('incorrect partial-content responses fail instead of saving corrupt MP4 files',async()=>{
 const download=await downloader(async url=>new Response(url.endsWith('.m3u8')?'#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXT-X-BYTERANGE:3@2\n#EXTINF:1,\n1.m4s\n#EXT-X-ENDLIST':'bad',url.endsWith('.m4s')?{status:206,headers:{'content-range':'bytes 1-3/10'}}:{}));
 await assert.rejects(download({src:base},clip,{signal:new AbortController().signal}),/byte range/);
});
test('cancelled downloads stop before fetching another batch of fragments',async()=>{
 const abort=new AbortController(),calls=[],download=await downloader(async url=>{calls.push(url);return new Response(url.endsWith('.m3u8')?'#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n'+Array.from({length:8},(_,i)=>`#EXTINF:1,\n${i}.m4s\n`).join('')+'#EXT-X-ENDLIST':'data');});
 await assert.rejects(download({src:base},clip,{signal:abort.signal,onProgress:()=>abort.abort()}));assert.equal(calls.length,5);
});
test('an already cancelled download never starts a request',async()=>{
 const abort=new AbortController();abort.abort();let calls=0;const download=await downloader(async()=>{calls++;return new Response('data');});await assert.rejects(download({src:base},clip,{signal:abort.signal}));assert.equal(calls,0);
});

test('cancelling a pending media read rejects promptly even if source cancellation never settles',async()=>{
 const abort=new AbortController();let startRead,cancelled=false;
 const reading=new Promise(resolve=>{startRead=resolve;});
 const body=new ReadableStream({pull(){startRead();return new Promise(()=>{});},cancel(){cancelled=true;return new Promise(()=>{});}},{highWaterMark:0});
 const download=await downloader(async()=>new Response(body));
 const reason=Error('Closed the clip panel');
 const result=assert.rejects(download({src:new URL('clip.mp4',base).href},clip,{signal:abort.signal}),error=>error===reason);
 await reading;abort.abort(reason);await result;
 assert.equal(cancelled,true);assert.equal(body.locked,false);
});

for(const [name,response]of [['empty',()=>new Response('')],['missing',()=>new Response(null,{status:204})]])test(`${name} media cannot produce a successful download`,async()=>{
 const download=await downloader(async()=>response());
 await assert.rejects(download({src:new URL('clip.mp4',base).href},clip,{signal:new AbortController().signal}),/no media/);
});
