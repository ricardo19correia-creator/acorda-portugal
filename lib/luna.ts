import contacts from "./call-contacts.json"
export const LUNA_AID_ID = 'AID_009'
export const LUNA_PRICE = contacts.find(c => c.id === LUNA_AID_ID)!.price
export const LUNA_CALL_SECONDS = 30
export const LUNA_MAX_TURNS = 2
export const LUNA_INVENTORY = 'lunaInventory'
export type LunaQuestion = {
  id: string; question: string; options: {key:string; text:string}[]; correct:string; explanation:string
}
export type CallContact = typeof contacts[number]
export const CALL_CONTACTS: readonly CallContact[] = contacts
export const getCallContact = (id:unknown) => CALL_CONTACTS.find(contact => contact.id === id)
export const isCallContact = (id:unknown) => Boolean(getCallContact(id))
export const callPortrait = (contact:CallContact) => contact.portrait
export const callIdentity = (contact:CallContact) => contact.caricature ? 'Caricatura IA · não oficial' : 'Personagem original · IA'
export function callPersona(contact:CallContact) {
  return contact.caricature
    ? `És uma personagem de jogo inteiramente fictícia, uma caricatura visual não oficial inspirada em ${contact.name}, com especialidade em ${contact.specialty}. Não és essa pessoa, não a representas, não imitas a sua voz, opiniões, bordões ou personalidade, não alegas apoio ao jogo, nem inventas experiências, declarações ou posições políticas. Se te perguntarem, esclarece que és uma personagem IA não oficial. Conversa informalmente com o jogador, mas ajuda exclusivamente com factos da pergunta do jogo, sem comentários partidários ou persuasão política.`
    : `És Luna, personagem virtual original do Acorda Portugal, com especialidade em ${contact.specialty}. Nunca alegues ser uma pessoa real.`
}
// Use only a pronounceable first name from the verified profile. No email,
// complete name, IDs or arbitrary client-supplied greeting instructions.
export function playerCallName(...values:unknown[]) {
  for (const value of values) {
    if(typeof value!=='string'||value.includes('@'))continue
    const name=value.normalize('NFC').trim().split(/\s+/)[0]
    if(name&&/^[\p{L}][\p{L}\p{M}'’-]{0,28}$/u.test(name)&&!/^(jogador|utilizador|convidado|player|guest|anónimo|anonymous)$/iu.test(name))return name
  }
  return ''
}
export function callGreeting(contact:CallContact,name:string,variant:number) {
  const greetings=contact.greetings
  const first=playerCallName(name)
  return greetings[Math.abs(variant)%greetings.length].replace('{vocative}',first ? ', '+first : '')
}
export type CallStocks = Record<string,number>
// Keep the old Luna quantity at its original path; newer contacts live in the
// same protected document. Mirrors are for UI only, never inventory authority.
export function readCallStock(data:any,id:string) {
  const count=Number(id===LUNA_AID_ID ? data?.quantity : data?.contacts?.[id])
  return Number.isSafeInteger(count)&&count>0 ? count : 0
}
export function callStockUpdate(data:any,id:string,quantity:number) {
  return id===LUNA_AID_ID ? {quantity} : {contacts:{...(data?.contacts||{}),[id]:quantity}}
}
export function readCallStocks(data:any):CallStocks {
  return Object.fromEntries(CALL_CONTACTS.map(contact=>[contact.id,readCallStock(data,contact.id)]))
}
export type LunaQuestionPreview = Pick<LunaQuestion, 'id' | 'question' | 'options'>
export function previewLunaQuestion(q:LunaQuestion):LunaQuestionPreview {
  return {id:q.id,question:q.question,options:q.options.map(({key,text})=>({key,text}))}
}
export type LunaSession = { callId:string; expiresAt:number; stock:number; ai:boolean; contactId?:string; live?:boolean; duration?:number; maxTurns?:number; greetingAudio?:string; greetingText?:string; microphone?:MediaStream; question:LunaQuestionPreview }
export function normalizeLunaQuestion(raw: any): LunaQuestion | null {
  if (!raw || typeof raw.question !== 'string' || !Array.isArray(raw.options) || raw.options.length !== 4) return null
  const options = raw.options.map((o:any) => ({key:String(o?.key || ''), text:String(o?.text || '').trim().slice(0,600)}))
  if (options.some((o:any) => !o.text || !/^[ABCD]$/.test(o.key)) || new Set(options.map((o:any) => o.key)).size !== 4 || !options.some((o:any) => o.key === raw.correct)) return null
  return {id:String(raw.id || '').slice(0,120), question:raw.question.slice(0,1500), options, correct:raw.correct, explanation:typeof raw.explanation === 'string' ? raw.explanation.slice(0,600) : ''}
}
export function localLunaReply(q:LunaQuestion, turn:number, contactId=LUNA_AID_ID) {
  const answer = q.options.find(o => o.key === q.correct)?.text || q.correct
  if (turn > 1) return q.explanation ? `Repara: ${q.explanation} Eu escolheria a opção ${q.correct}.` : `Das quatro alternativas, a minha escolha continua a ser a opção ${q.correct}, ${answer}. Confia no teu instinto!`
  return `${contactId===LUNA_AID_ID ? "Ora deixa-me pensar…" : getCallContact(contactId)?.lead || "Vamos pensar."} Eu escolheria a opção ${q.correct}: ${answer}. ${q.explanation || 'É a alternativa indicada para esta pergunta. Boa sorte!'}`
}
