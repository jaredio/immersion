import * as media from './vendor/mediabunny.mjs';
import {exportMP4} from './clip-remux.mjs';

self.addEventListener('message', async ({data:{source,isMP4,expectedDuration}})=>{
  try{
    const blob=await exportMP4(media,source,isMP4,expectedDuration,new AbortController().signal);
    self.postMessage({blob});
  }catch(error){
    self.postMessage({error:error?.message||'Could not save this clip.'});
  }
},{once:true});
self.postMessage({ready:true});
