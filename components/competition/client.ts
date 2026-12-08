import { auth } from '@/lib/firebase'
import { getGamePreference } from '@/lib/game-preferences'
export async function competitionRequest<T=any>(body?:Record<string,unknown>):Promise<T>{
  const token=body?await auth.currentUser?.getIdToken():undefined
  if(body&&!token)throw new Error('Inicia sessão para continuar.')
  const r=await fetch('/api/competition',body?{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),credentials:'same-origin',cache:'no-store'}:{cache:'no-store'})
  const result=await r.json()
  if(!r.ok)throw new Error(result.error||'Não foi possível concluir.')
  return result
}
export function speakHost(text:string){
  if(typeof window==='undefined'||!getGamePreference('voices')||!('speechSynthesis' in window))return
  try{
    const utterance=new SpeechSynthesisUtterance(text);utterance.lang='pt-PT';utterance.rate=1;utterance.pitch=.88
    const voices=window.speechSynthesis.getVoices();const voice=voices.find(v=>v.lang.toLowerCase()==='pt-pt')
    if(!voice)return // do not silently substitute Brazilian Portuguese or another language
    utterance.voice=voice;window.speechSynthesis.cancel();window.speechSynthesis.speak(utterance)
  }catch{}
}
export async function shareText(message:string){
  if(navigator.share){try{await navigator.share({text:message});return}catch(e){if(e instanceof DOMException&&e.name==='AbortError')return}}
  await navigator.clipboard.writeText(message)
}
