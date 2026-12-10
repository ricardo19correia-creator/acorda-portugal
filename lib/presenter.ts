import contacts from './call-contacts.json'
import licensedAssets from './presenter-assets.json'
/** Original game host. No private information or answer keys are sent to speech. */
export type PresenterMoment = 'question' | 'locked' | 'correct' | 'wrong' | 'timeout' | 'win' | 'loss' | 'draw' | 'finished'
const REACTIONS: Record<Exclude<PresenterMoment,'question'>,string[]> = {
  locked: ['A decisão está tomada. Vamos descobrir!','Vamos descobrir…','Resposta registada.','Será?','Vamos lá ver!'],
  correct: ['Essa foi digna de um rei!','Muito bem! O reino está em boas mãos.','Ora aí está! Muito bem!','É isso mesmo!','Excelente, estás em forma!','Bela resposta!','Acertaste em cheio!','Uau, estiveste atento!','Isso é que é jogar!','Grande resposta!'],
  wrong: ['Ora essa! Ainda podes dar a volta.','Ui, essa escapou-nos.','Força, vamos à próxima.','Não faz mal, ainda há jogo!','Quase! Cabeça erguida.','Eh pá, essa era difícil. Vamos a outra!'],
  timeout: ['O tempo passou a voar. Vamos à próxima!','Ui, o tempo voou!','O tempo acabou. Bora à próxima.'],
  win: ['Que conquista! Hoje fizeste história.','Que grande partida! Parabéns, conquistaste este desafio!','Grande vitória! Portugal está de olhos em ti.'],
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
export const PRESENTER_NAME = 'Dom Afonso Sábio'
export const PRESENTER_BUILD = 'afonso-royal-3d-v1'
export const PRESENTER_WELCOME = 'Ora viva! O reino espera por ti.'
const TRANSITIONS=['Agora é contigo. Pensa bem.','Ora bem, atenção!','Bora lá!','Seguimos!','Vamos ver o que sabes.']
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
export type PresenterCast = { name:string; portrait:string; studio:string; offset:number; territory?:string; photoUrl?:string; photoSource?:string }
/** Telephone contacts and quiz hosts are independently managed. */
const identityKey=(name:string)=>name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
const callNames=new Set(contacts.map(c=>identityKey(c.name)))
const callPortraits=new Set(contacts.map(c=>identityKey(c.portrait.split('/').pop()?.replace(/\.[^.]+$/,'')||'')))
export function isCallPresenterIdentity(name:string,portrait=''){
  return callNames.has(identityKey(name))||Boolean(portrait&&callPortraits.has(identityKey(portrait)))
}
const ORIGINAL:PresenterCast={name:PRESENTER_NAME,portrait:'',studio:'ESTÚDIO NACIONAL',offset:0}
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
/** Every match uses the same original host; the territory only changes the studio label. */
export function presenterCast(categorySlug?:string,territory?:PresenterTerritory):PresenterCast{
  const c=normalizeCast(categorySlug||'')
  const local=/territorio|distrito|cidade|guerra-semanal|desafio-local/.test(c)
  const place=cleanTerritory(territory?.city)||cleanTerritory(territory?.district)
  if(local&&place&&normalizeCast(place)!=='portugal')return {...ORIGINAL,studio:'ESTÚDIO · '+place.toLocaleUpperCase('pt-PT')}
  return {...ORIGINAL}
}

/** Only checked-in, individually authorised performance assets may replace a reference portrait. */
export type PresenterAssets={rest:string;open:string;rig:string;permissionReference:string}
export function presenterAssets(identity:string):PresenterAssets|undefined{
  const entry=(licensedAssets as Record<string,PresenterAssets>)[identityKey(identity)]
  if(!entry?.permissionReference?.trim())return
  if(![entry.rest,entry.open,entry.rig].every(p=>typeof p==='string'&&/^\/assets\/presenter\/[a-zA-Z0-9_/-]+\.(webp|png|json)$/.test(p)&&!p.includes('..')))return
  return entry
}
/** Distinct synthetic delivery settings, not impersonations or cloned voices. */
export function presenterDelivery(_identity:string){
  return {rate:1,pitch:.94}
}
