/* Anonymous, disposable live-player profile. No user browser or account session. */
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
const slugs=(process.env.KR_LIVE_CHANNELS||'iceposeidon,greatwhitemike').split(',').map(value=>value.trim().toLowerCase());
const mode=process.env.KR_LIVE_MODE||'full';
const sampleSeconds=Number(process.env.KR_LIVE_SECONDS||5);
if(!['full','embed'].includes(mode)||!Number.isFinite(sampleSeconds)||sampleSeconds<2||sampleSeconds>60)throw Error('Choose full or embed and a sample of 2 to 60 seconds.');
if(slugs.length<1||slugs.length>6||slugs.some(slug=>!/^[a-z0-9_]{1,40}$/.test(slug)))throw Error('Provide one to six public channels.');
const extension=path.join(process.cwd(),'dist/chrome');
const context=await chromium.launchPersistentContext(path.join(process.cwd(),`tmp/live-profile-${mode}-${Date.now()}`),{executablePath:chromium.executablePath(),headless:true,viewport:{width:1500,height:900},args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
const report={capturedAt:new Date().toISOString(),channels:slugs,mode,anonymous:true,sampleSeconds};
try{
  if(!context.serviceWorkers().length)await context.waitForEvent('serviceworker');
  const cdp=await context.browser().newBrowserCDPSession();
  const processes=async()=>(await cdp.send('SystemInfo.getProcessInfo')).processInfo;
  const memory=items=>{
    const ids=items.map(item=>Number(item.id)).filter(id=>Number.isSafeInteger(id)&&id>0);
    if(!ids.length)return null;
    if(['darwin','linux'].includes(process.platform)){
      try{
        return execFileSync('ps',['-o','rss=','-p',ids.join(',')],{encoding:'utf8'}).trim().split(/\s+/).reduce((sum,value)=>sum+Number(value)*1024,0);
      }catch{return null;}
    }
    if(process.platform!=='win32')return null;
    const output=execFileSync('powershell.exe',['-NoProfile','-Command',`Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Select-Object Id,WorkingSet64 | ConvertTo-Json -Compress`],{encoding:'utf8',windowsHide:true});
    const rows=output.trim()?JSON.parse(output):[];
    return [rows].flat().reduce((sum,item)=>sum+Number(item.WorkingSet64||0),0);
  };
  await context.route('https://kick.com/',route=>route.fulfill({contentType:'text/html',body:'<html><body><main style="display:flex"></main></body></html>'}));
  const page=await context.newPage(),origin=mode==='full'?'https://kick.com':'https://player.kick.com';
  let responseBytes=0,requests=0;
  page.on('requestfinished',request=>{if(request.url().startsWith('https:'))void request.sizes().then(({responseBodySize})=>{responseBytes+=responseBodySize;requests++;}).catch(()=>{});});
  await page.goto('https://kick.com/');
  const startedPlayback=performance.now();
  await page.evaluate(({slugs,mode,origin})=>{
    let revision=0;
    const send=frame=>frame.contentWindow.postMessage({type:'kick-refined:control',session:'live-resource-profile',revision:++revision,muted:true,volume:.1,focused:false,action:'play'},origin);
    window.addEventListener('message',event=>{const frame=[...document.querySelectorAll('iframe')].find(frame=>frame.contentWindow===event.source);if(frame&&event.origin===origin&&event.data?.type==='kick-refined:ready')send(frame);});
    for(const slug of slugs){const frame=document.createElement('iframe');frame.name=`kick-refined${mode==='full'?'-full':''}:${slug}`;frame.allow='autoplay; fullscreen';frame.style.cssText='width:700px;height:400px;border:0';frame.src=mode==='full'?`${origin}/${slug}?immersion-frame=full`:`${origin}/${slug}?autoplay=true&muted=true`;frame.onload=()=>send(frame);document.querySelector('main').append(frame);}
  },{slugs,mode,origin});
  const states=async()=>Promise.all(slugs.map(async slug=>{
    const frame=page.frames().find(frame=>frame.name()===`kick-refined${mode==='full'?'-full':''}:${slug}`);
    if(!frame?.url().startsWith(origin+'/'))return {slug,playbackProven:false,state:'unavailable'};
    return frame.evaluate(({slug,mode})=>{const video=document.querySelector(mode==='full'?'[data-kr-full-player-root] video':'video');return {slug,playbackProven:!!video&&video.videoWidth>0&&video.readyState>=2&&!video.paused,width:video?.videoWidth||0,height:video?.videoHeight||0};},{slug,mode}).catch(()=>({slug,playbackProven:false,state:'unavailable'}));
  }));
  for(let attempt=0;attempt<60;attempt++){
    report.playback=await states();
    if(report.playback.every(item=>item.playbackProven)){report.allPlayersReadyMs=Math.round(performance.now()-startedPlayback);break;}
    await page.waitForTimeout(500);
  }
  report.startupResponseBytes=responseBytes;
  const startupRequests=requests;
  const before=await processes(),beforeCPU=new Map(before.map(item=>[item.id,item.cpuTime]));
  const started=performance.now();await page.waitForTimeout(report.sampleSeconds*1000);
  const after=await processes(),elapsed=(performance.now()-started)/1000;
  report.playback=await states();report.livePlaybackProven=report.playback.every(item=>item.playbackProven);
  report.processes=after.map(item=>({pid:item.id,type:item.type,cpuSeconds:Math.max(0,item.cpuTime-(beforeCPU.get(item.id)||0))}));
  report.cpuSeconds=report.processes.reduce((sum,item)=>sum+item.cpuSeconds,0);
  report.cpuPercentOneCore=report.cpuSeconds/elapsed*100;report.elapsedSeconds=elapsed;
  report.sumWorkingSetBytes=memory(after);
  report.sampleResponseBytes=responseBytes-report.startupResponseBytes;
  report.sampleRequests=requests-startupRequests;
  report.note='Headless disposable browser with anonymous live playback. CPU covers browser-reported live processes, including renderer/GPU/utility work; exited processes are omitted. Summed resident memory can count shared pages more than once. Not an extension-only measurement or before/after comparison. If playback is unproven, these numbers are page-loading cost, not streaming performance.';
}catch(error){report.error=error.message;report.livePlaybackProven=false;}
finally{await context.close();await mkdir('artifacts',{recursive:true});await writeFile(`artifacts/live-resource-profile-${mode}-${slugs.length}.json`,JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify(report,null,2));
if(!report.livePlaybackProven)process.exitCode=2;
