const maxBytes=256*1024*1024,maxDuration=600;
export async function exportMP4(media,source,isMP4,expectedDuration,signal){
  const {BlobSource,Input,MP4,MPEG_TS,Conversion,Output,BufferTarget,Mp4OutputFormat}=media;
  signal.throwIfAborted();
  const input=new Input({source:new BlobSource(source),formats:[isMP4?MP4:MPEG_TS]});
  const target=new BufferTarget();
  // A regular MP4 carries a finite movie duration and complete sample tables for desktop players.
  const output=new Output({target,format:new Mp4OutputFormat({fastStart:false})});
  const copy={mode:'forced'};
  let conversion,verified;
  const cancel=()=>{void conversion?.cancel().catch(()=>{});};
  signal.addEventListener('abort',cancel,{once:true});
  try{
    conversion=await Conversion.init({input,output,video:{copy},audio:{copy}});
    signal.throwIfAborted();
    if(!conversion.isValid||!conversion.utilizedTracks.some(track=>track.type==='video'))throw Error('No playable video was found.');
    if(conversion.discardedTracks.some(({track})=>track.type==='audio'||track.type==='video'))throw Error('The clip’s video or audio could not be saved.');
    await conversion.execute();
    signal.throwIfAborted();
    if(!target.buffer||target.buffer.byteLength>maxBytes)throw Error('Clip download is too large.');
    const blob=new Blob([target.buffer],{type:'video/mp4'});
    verified=new Input({source:new BlobSource(blob),formats:[MP4]});
    const video=await verified.getPrimaryVideoTrack();
    const [duration,videoEnd,videoStart]=await Promise.all([
      verified.computeDuration(),video?.computeDuration(),video?.getFirstTimestamp()
    ]);
    signal.throwIfAborted();
    const tolerance=Math.max(2,expectedDuration*.05);
    if(!video||!(videoEnd>videoStart)||Math.abs(videoStart)>tolerance||!Number.isFinite(duration)||duration>maxDuration+2||
      (expectedDuration>0&&(Math.abs(duration-expectedDuration)>tolerance||videoEnd<expectedDuration-tolerance))){
      throw Error('The clip’s video duration could not be verified.');
    }
    return blob;
  }finally{
    signal.removeEventListener('abort',cancel);
    input.dispose();verified?.dispose();
  }
}
