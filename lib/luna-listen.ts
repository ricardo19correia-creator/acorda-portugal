'use client'
import { getContext } from './luna-audio'

// Always encode a small, bounded 16 kHz mono PCM WAV for the speech service.
export function wavFrom(samples:Float32Array[], rate:number) {
  const count=samples.reduce((n,a)=>n+a.length,0), source=new Float32Array(count)
  let offset=0;for(const a of samples){source.set(a,offset);offset+=a.length}
  const length=Math.floor(count*16000/rate), buffer=new ArrayBuffer(44+length*2), dv=new DataView(buffer)
  const tag=(i:number,s:string)=>{for(let j=0;j<s.length;j++)dv.setUint8(i+j,s.charCodeAt(j))}
  tag(0,'RIFF');dv.setUint32(4,36+length*2,true);tag(8,'WAVE');tag(12,'fmt ');dv.setUint32(16,16,true)
  dv.setUint16(20,1,true);dv.setUint16(22,1,true);dv.setUint32(24,16000,true);dv.setUint32(28,32000,true)
  dv.setUint16(32,2,true);dv.setUint16(34,16,true);tag(36,'data');dv.setUint32(40,length*2,true)
  for(let i=0;i<length;i++){const value=Math.max(-1,Math.min(1,source[Math.floor(i*rate/16000)]||0));dv.setInt16(44+i*2,value<0?value*32768:value*32767,true)}
  const bytes=new Uint8Array(buffer);let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(binary)
}
export function voiceDetector(rate:number,onSpeech:(active:boolean)=>void,onAudio:(audio:string)=>void) {
  let pre:Float32Array[]=[], chunks:Float32Array[]=[], voiced=0,silent=0,total=0,active=false,noise=.006
  const reset=()=>{pre=[];chunks=[];voiced=0;silent=0;total=0;if(active){active=false;onSpeech(false)}}
  const feed=(source:Float32Array,enabled:boolean)=>{
    if(!enabled){reset();return}
    const frame=new Float32Array(source),seconds=frame.length/rate
    let rms=0;for(const sample of frame)rms+=sample*sample
    rms=Math.sqrt(rms/frame.length)
    const voice=rms>Math.max(.012,noise*2.7)
    if(!active){
      pre.push(frame);while(pre.length>1&&pre.reduce((n,a)=>n+a.length,0)/rate>.35)pre.shift()
      if(!voice)noise=Math.min(.025,noise*.98+rms*.02)
      voiced=voice?voiced+seconds:0
      if(voiced>=.13){active=true;onSpeech(true);chunks=pre;pre=[];total=chunks.reduce((n,a)=>n+a.length,0)/rate}
      return
    }
    chunks.push(frame);total+=seconds;silent=voice?0:silent+seconds
    // Faster endpoint for a normal phrase. Short utterances get slightly
    // longer to accommodate a restart; retain enough silence for recognition.
    const pause=total-silent<.5?.52:total-silent>3.5?.64:.42
    if(silent>=pause||total>=7.3){
      let trim=Math.floor(Math.max(0,silent-.12)*rate)
      while(trim>0&&chunks.length){const last=chunks[chunks.length-1];if(trim>=last.length){trim-=last.length;chunks.pop()}else{chunks[chunks.length-1]=last.subarray(0,last.length-trim);trim=0}}
      const utterance=total-silent>.24?wavFrom(chunks,rate):''
      reset();if(utterance)onAudio(utterance)
    }
  }
  return {feed,reset}
}
export async function beginLiveCapture(stream:MediaStream,canListen:()=>boolean,onSpeech:(active:boolean)=>void,onAudio:(audio:string)=>void) {
  const context=getContext()
  try{
    await context.resume()
    if(context.state!=='running')throw new Error('Microfone bloqueado')
    const source=context.createMediaStreamSource(stream), processor=context.createScriptProcessor(2048,1,1), silence=context.createGain()
    const detector=voiceDetector(context.sampleRate,onSpeech,onAudio)
    silence.gain.value=0
    processor.onaudioprocess=e=>detector.feed(e.inputBuffer.getChannelData(0),canListen())
    source.connect(processor);processor.connect(silence);silence.connect(context.destination)
    let stopped=false
    return ()=>{if(stopped)return;stopped=true;processor.onaudioprocess=null;detector.reset();source.disconnect();processor.disconnect();silence.disconnect()}
  }catch(e){throw e}
}
