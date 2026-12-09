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

/** Existing editorial portraits are explicitly virtual, not endorsements.
 * A local studio uses the original digital host until an authorised guest
 * has agreed to provide voice, likeness and performance assets. */
export type PresenterCast = { name:string; portrait:string; studio:string; offset:number; territory?:string }
const CAST:Record<string,PresenterCast>={
  national:{name:'Fernando Mendes',portrait:'fernando-mendes',studio:'ESTÚDIO NACIONAL',offset:0},
  comedy:{name:'Joana Marques',portrait:'joana-marques',studio:'ESTÚDIO DE HUMOR',offset:3},
  chaos:{name:'António Raminhos',portrait:'antonio-raminhos',studio:'ESTÚDIO DO CAOS',offset:5},
  football:{name:'Fernando Santos',portrait:'fernando-santos',studio:'ARENA DE FUTEBOL',offset:2},
  sport:{name:'Rosa Mota',portrait:'rosa-mota',studio:'ARENA DESPORTIVA',offset:4},
  history:{name:'Manuel Luís Goucha',portrait:'manuel-luis-goucha',studio:'ESTÚDIO DE HISTÓRIA',offset:1},
  geography:{name:'Catarina Furtado',portrait:'catarina-furtado',studio:'PORTUGAL EM REVISTA',offset:2},
  culture:{name:'Herman José',portrait:'herman-jose',studio:'ESTÚDIO CULTURAL',offset:4},
  food:{name:'Miguel Rocha Vieira',portrait:'miguel-rocha-vieira',studio:'SABORES DE PORTUGAL',offset:1},
  visual:{name:'Luís de Matos',portrait:'luis-de-matos',studio:'ESTÚDIO VISUAL',offset:2},
  news:{name:'Ricardo Araújo Pereira',portrait:'ricardo-araujo-pereira',studio:'PORTUGAL EM DEBATE',offset:2},
  politics:{name:'Ricardo Araújo Pereira',portrait:'ricardo-araujo-pereira',studio:'PORTUGAL POLÍTICO',offset:4},
  science:{name:'Nuno Markl',portrait:'nuno-markl',studio:'ESTÚDIO DESCOBERTA',offset:1},
  cinema:{name:'Daniela Ruah',portrait:'daniela-ruah',studio:'CINEMA E TELEVISÃO',offset:2},
  entertainment:{name:'Cristina Ferreira',portrait:'cristina-ferreira',studio:'ESTÚDIO DE PERSONALIDADES',offset:3},
  music:{name:'Mariza',portrait:'mariza',studio:'PALCO DA MÚSICA',offset:5},
  world:{name:'João Baião',portrait:'joao-baiao',studio:'PORTUGAL E O MUNDO',offset:6},
  business:{name:'Cristina Ferreira',portrait:'cristina-ferreira',studio:'EMPRESAS PORTUGUESAS',offset:1},
}
export type PresenterTerritory = {city?:string|null;district?:string|null}
const cleanTerritory=(value?:string|null)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,60):''
const normalizeCast=(value:string)=>value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
/** Prefer the player's registered municipality in their own district.
 * Never infer a municipality from a district name or GPS location. Explicit
 * city challenges take precedence; other districts have no known municipality. */
export function resolvePresenterTerritory(categorySlug:string,selected:PresenterTerritory,registered:PresenterTerritory):PresenterTerritory{
  const c=normalizeCast(categorySlug)
  const city=cleanTerritory(selected.city)
  const district=cleanTerritory(selected.district)
  const homeCity=cleanTerritory(registered.city)
  const homeDistrict=cleanTerritory(registered.district)
  const local=/territorio|distrito|cidade|guerra-semanal|desafio-local/.test(c)
  if(!local)return {}
  if(city)return {city,district:district||undefined}
  if(!district||(homeDistrict&&normalizeCast(homeDistrict)===normalizeCast(district))){
    return {city:homeCity||undefined,district:district||homeDistrict||undefined}
  }
  return {district}
}
export function presenterCast(categorySlug?:string,territory?:PresenterTerritory):PresenterCast{
  const c=normalizeCast(categorySlug||'')
  const local=/territorio|distrito|cidade|guerra-semanal|desafio-local/.test(c)
  const place=cleanTerritory(territory?.city)||cleanTerritory(territory?.district)
  if(local){
    const region=place&&normalizeCast(place)!=='portugal'?place:''
    const offset=Array.from(normalizeCast(region)).reduce((n,ch)=>(n+ch.charCodeAt(0))%8,0)
    return {name:'Presidência municipal',portrait:'',studio:region?'ESTÚDIO · '+region.toLocaleUpperCase('pt-PT'):'ESTÚDIO TERRITORIAL',offset,territory:region||'Portugal'}
  }
  if(/visual/.test(c))return CAST.visual
  if(/maluco|idiota|caos/.test(c))return CAST.chaos
  if(/humor/.test(c))return CAST.comedy
  if(/futebol/.test(c))return CAST.football
  if(/desporto|modalidade/.test(c))return CAST.sport
  if(/historia/.test(c))return CAST.history
  if(/geografia/.test(c))return CAST.geography
  if(/mundo/.test(c))return CAST.world
  if(/gastronomia|comida/.test(c))return CAST.food
  if(/politic/.test(c))return CAST.politics
  if(/empresa/.test(c))return CAST.business
  if(/atualidade/.test(c))return CAST.news
  if(/ciencia|tecnologia/.test(c))return CAST.science
  if(/cinema|televisao|cinema-tv/.test(c))return CAST.cinema
  if(/personalidade|entretenimento/.test(c))return CAST.entertainment
  if(/musica|fado/.test(c))return CAST.music
  if(/cultura|tradicao|simbolo/.test(c))return CAST.culture
  return CAST.national
}
