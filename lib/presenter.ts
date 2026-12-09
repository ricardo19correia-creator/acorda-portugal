/** Original game host. No private information or answer keys are sent to speech. */
export type PresenterMoment = 'question' | 'locked' | 'correct' | 'wrong' | 'timeout' | 'win' | 'loss' | 'draw' | 'finished'
const REACTIONS: Record<Exclude<PresenterMoment,'question'>,string[]> = {
  locked: ['Vamos descobrir…','Resposta registada.','Será?','Vamos lá ver!'],
  correct: ['Ora aí está! Muito bem!','É isso mesmo!','Excelente, estás em forma!','Bela resposta!','Acertaste em cheio!','Uau, estiveste atento!','Isso é que é jogar!','Grande resposta!'],
  wrong: ['Ui, essa escapou-nos.','Força, vamos à próxima.','Não faz mal, ainda há jogo!','Quase! Cabeça erguida.','Eh pá, essa era difícil. Vamos a outra!'],
  timeout: ['Ui, o tempo voou!','O tempo acabou. Bora à próxima.'],
  win: ['Que grande partida! Parabéns, conquistaste este desafio!','Grande vitória! Portugal está de olhos em ti.'],
  loss: ['Boa partida. Volta mais forte!','Não desistas. Até ao próximo desafio!'],
  draw: ['Temos um empate!','Um duelo renhido, até ao fim.'],
  finished: ['E já está! Muito obrigado por jogares, até à próxima!','Foi um prazer receber-te neste palco!'],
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
export const PRESENTER_WELCOME = 'Ora viva! Preparado? Vamos jogar!'
const TRANSITIONS=['Vamos a esta!','Ora bem, atenção!','Bora lá!','Seguimos!','Vamos ver o que sabes.']
export function presenterIntro(round:number):string|undefined {
  if(round===0)return PRESENTER_WELCOME
  if(round>0&&round%2===1)return TRANSITIONS[Math.floor(round/2)%TRANSITIONS.length]
}
export const PRESENTER_SPEECH_VERSION = 'vasco-v4:'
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

/** Editorial casting for clearly labelled virtual tributes, using existing
 * in-game portraits. This does not imply participation or authentic voices. */
export type PresenterCast = { name:string; portrait:string; studio:string; offset:number }
const CAST:Record<string,PresenterCast>={
  national:{name:'Fernando Mendes',portrait:'fernando-mendes',studio:'ESTÚDIO NACIONAL',offset:0},
  comedy:{name:'Ricardo Araújo Pereira',portrait:'ricardo-araujo-pereira',studio:'ESTÚDIO DE HUMOR',offset:3},
  sport:{name:'João Baião',portrait:'joao-baiao',studio:'ESTÚDIO DESPORTIVO',offset:2},
  history:{name:'Manuel Luís Goucha',portrait:'manuel-luis-goucha',studio:'ESTÚDIO DE HISTÓRIA',offset:1},
  geography:{name:'Catarina Furtado',portrait:'catarina-furtado',studio:'PORTUGAL EM REVISTA',offset:2},
  culture:{name:'Herman José',portrait:'herman-jose',studio:'ESTÚDIO CULTURAL',offset:4},
  food:{name:'Fernando Mendes',portrait:'fernando-mendes',studio:'SABORES DE PORTUGAL',offset:1},
  visual:{name:'Luís de Matos',portrait:'luis-de-matos',studio:'ESTÚDIO VISUAL',offset:2},
  news:{name:'Ricardo Araújo Pereira',portrait:'ricardo-araujo-pereira',studio:'PORTUGAL EM DEBATE',offset:2},
  science:{name:'Nuno Markl',portrait:'nuno-markl',studio:'ESTÚDIO DESCOBERTA',offset:1},
  entertainment:{name:'Cristina Ferreira',portrait:'cristina-ferreira',studio:'ESTÚDIO DE ENTRETENIMENTO',offset:2},
}
export function presenterCast(categorySlug?:string):PresenterCast{
  const c=(categorySlug||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  if(/visual/.test(c))return CAST.visual
  if(/maluco|idiota|humor|caos/.test(c))return CAST.comedy
  if(/desporto|futebol|modalidade/.test(c))return CAST.sport
  if(/historia/.test(c))return CAST.history
  if(/geografia|territorio|distrito|cidade|mundo/.test(c))return CAST.geography
  if(/gastronomia|simbolo|comida/.test(c))return CAST.food
  if(/politic|atualidade|empresa/.test(c))return CAST.news
  if(/ciencia|tecnologia/.test(c))return CAST.science
  if(/cinema|televisao|personalidade|entretenimento/.test(c))return CAST.entertainment
  if(/cultura|tradicao|musica|fado/.test(c))return CAST.culture
  return CAST.national
}
