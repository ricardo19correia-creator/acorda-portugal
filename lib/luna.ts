export const LUNA_AID_ID = 'AID_009'
export const LUNA_PRICE = 4000
export const LUNA_CALL_SECONDS = 30
export const LUNA_MAX_STOCK = 5
export const LUNA_DAILY_PURCHASE_LIMIT = 2
export const LUNA_MAX_TURNS = 2
export const LUNA_INVENTORY = 'lunaInventory'
export type LunaQuestion = {
  id: string; question: string; options: {key:string; text:string}[]; correct:string; explanation:string
}
export type LunaSession = { callId:string; expiresAt:number; stock:number; ai:boolean }
export function normalizeLunaQuestion(raw: any): LunaQuestion | null {
  if (!raw || typeof raw.question !== 'string' || !Array.isArray(raw.options) || raw.options.length !== 4) return null
  const options = raw.options.map((o:any) => ({key:String(o?.key || ''), text:String(o?.text || '').trim().slice(0,600)}))
  if (options.some((o:any) => !o.text || !/^[ABCD]$/.test(o.key)) || new Set(options.map((o:any) => o.key)).size !== 4 || !options.some((o:any) => o.key === raw.correct)) return null
  return {id:String(raw.id || '').slice(0,120), question:raw.question.slice(0,1500), options, correct:raw.correct, explanation:typeof raw.explanation === 'string' ? raw.explanation.slice(0,600) : ''}
}
export function localLunaReply(q:LunaQuestion, turn:number) {
  const answer = q.options.find(o => o.key === q.correct)?.text || q.correct
  if (turn > 1) return q.explanation ? `Repara: ${q.explanation} Eu escolheria a opção ${q.correct}.` : `Das quatro alternativas, a minha escolha continua a ser a opção ${q.correct}, ${answer}. Confia no teu instinto!`
  return `Ora deixa-me pensar… Eu escolheria a opção ${q.correct}: ${answer}. ${q.explanation || 'É a alternativa indicada para esta pergunta. Boa sorte!'}`
}
