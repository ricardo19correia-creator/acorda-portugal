/** Original game host. No private information or answer keys are sent to speech. */
export type PresenterMoment = 'question' | 'locked' | 'correct' | 'wrong' | 'timeout' | 'win' | 'loss' | 'draw' | 'finished'
const REACTIONS: Record<Exclude<PresenterMoment,'question'>,string[]> = {
  locked: ['Vamos descobrir…','Resposta registada.','Será?'],
  correct: ['Muito bem!','É isso mesmo!','Excelente!','Bela resposta!','Acertaste!'],
  wrong: ['Não foi desta.','Força, vamos à próxima.','Ainda há jogo.'],
  timeout: ['Tempo esgotado.','O tempo acabou.'],
  win: ['Parabéns! És o vencedor deste desafio.','Grande vitória! Portugal está de olhos em ti.'],
  loss: ['Boa partida. Volta mais forte!','Não desistas. Até ao próximo desafio!'],
  draw: ['Temos um empate!','Um duelo renhido, até ao fim.'],
  finished: ['Desafio concluído. Muito obrigado por jogares!','Foi um prazer receber-te neste palco!'],
}
export function presenterLine(moment:PresenterMoment, prompt:string, round:number):string {
  if(moment==='question')return prompt.trim()
  const lines=REACTIONS[moment]
  return lines[Math.abs(Math.trunc(round||0))%lines.length]
}
export const PRESENTER_PORTRAIT = '/assets/presenter/vasco-studio-v2.webp'
export const PRESENTER_SPEECH_POSE = '/assets/presenter/vasco-speech-v2.webp'
export const PRESENTER_RIG = '/assets/presenter/vasco-face-rig-v3.json'
export const PRESENTER_BUILD = 'vasco-v3'
export const PRESENTER_WELCOME = 'Olá! Vamos jogar.'
export const PRESENTER_SPEECH_VERSION = 'vasco-v3:'
export async function presenterSpeechUrl(line:string):Promise<string> {
  const data = new TextEncoder().encode(PRESENTER_SPEECH_VERSION + line.trim().normalize('NFC'))
  const digest = await crypto.subtle.digest('SHA-256', data)
  const key = Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,'0')).join('')
  return '/api/presenter/speech?key='+key
}
export const PRESENTER_MAX_SPEECH_MS = 30000
export function portugueseVoice<T extends {lang:string;name:string;localService?:boolean}>(voices:readonly T[]):T|undefined {
  const valid=voices.filter(v=>v.lang.toLowerCase().replace('_','-')==='pt-pt')
  return valid.find(v=>/duarte|joão|joao|cristiano|antonio|antónio|male/i.test(v.name)) || valid.find(v=>v.localService) || valid[0]
}
