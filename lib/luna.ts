import contacts from "./call-contacts.json"
// Preserve the historical SKU and protected stock for existing purchasers.
export const LUNA_AID_ID = 'AID_009'
export const FOUNDER_AID_ID = LUNA_AID_ID
export const LUNA_PRICE = contacts.find(c => c.id === LUNA_AID_ID)!.price
export const LUNA_CALL_SECONDS = 30
export const LUNA_MAX_TURNS = 2
export const LUNA_INVENTORY = 'lunaInventory'
export type LunaQuestion = {
  id: string; question: string; options: {key:string; text:string}[]; correct:string; explanation:string; category?:string; subcategory?:string
}
export type CallContact = typeof contacts[number]
export const CALL_CONTACTS: readonly CallContact[] = contacts
export const getCallContact = (id:unknown) => CALL_CONTACTS.find(contact => contact.id === id)
export const isCallContact = (id:unknown) => Boolean(getCallContact(id))
// Enable only the explicitly labelled unofficial game simulation.
// Other contacts remain locked; preserve all existing inventory.
export const VENTURA_ARCHIVE_ID = 'AID_019'
export const isVenturaArchive = (id: unknown) => id === VENTURA_ARCHIVE_ID
export const VENTURA_ARCHIVE_CLIPS = {
  'bom-dia': { caption:'Bom dia, muito bom dia.', source:'https://observador.pt/programas/direto-ao-assunto/plano-de-recuperacao-economica-e-os-cortes-na-despesa/window.onload/', time:'0:29', file:'bom-dia.mp3' },
  'obrigado-convite': { caption:'Obrigado pelo convite.', source:'https://www.rtp.pt/play/p8270/e517275/presidenciais-2021', time:'0:23', file:'obrigado-convite.mp3' },
  'fazer-escolha': { caption:'Repare, nós temos aqui que fazer uma escolha.', source:'https://observador.pt/programas/direto-ao-assunto/plano-de-recuperacao-economica-e-os-cortes-na-despesa/window.onload/', time:'3:24', file:'fazer-escolha.mp3' },
  'e-verdade': { caption:'É verdade.', source:'https://www.rtp.pt/play/p14207/e942514/politica-com-assinatura', time:'0:45', file:'e-verdade.mp3' },
  'muito-obrigado': { caption:'Muito obrigado.', source:'https://observador.pt/programas/reportagem-observador/ventura-discursa-em-frente-a-manifestantes-e-tao-bonito/', time:'0:57', file:'muito-obrigado.mp3' },
  'sinceramente': { caption:'Sinceramente.', source:'', time:'', file:'excerto-v1.mp3' },
  "deixe-me-so-dizer-isto": { caption:"Deixe-me só dizer isto.", source:"https://www.rtp.pt/play/p8270/e517275/presidenciais-2021", time:'14:37', file:'deixe-me-so-dizer-isto.mp3' },
  "questao-faz-sentido": { caption:"É uma questão que faz todo o sentido.", source:"https://www.rtp.pt/play/p14207/e942514/politica-com-assinatura", time:'6:50', file:'questao-faz-sentido.mp3' },
  "nao-concordo": { caption:"Eu não concordo com isso.", source:"https://observador.pt/programas/sob-escuta/o-meu-maior-fracasso-foi-o-acordo-dos-acores/", time:'6:43', file:'nao-concordo.mp3' },
  "o-futuro-o-dira": { caption:"O futuro o dirá.", source:"https://www.rtp.pt/play/p14207/e942514/politica-com-assinatura", time:'22:48', file:'o-futuro-o-dira.mp3' },
  "eu-vou-ser-sincero": { caption:"Eu vou ser sincero.", source:"https://observador.pt/programas/sob-escuta/o-meu-maior-fracasso-foi-o-acordo-dos-acores/", time:'43:59', file:'eu-vou-ser-sincero.mp3' },
  "so-para-terminar": { caption:"Portanto, só para terminar.", source:"https://www.rtp.pt/play/p10324/e756469/grande-entrevista", time:'11:05', file:'so-para-terminar.mp3' },
  "deixe-me-dizer-uma-coisa": { caption:"Deixe-me dizer uma coisa.", source:"https://www.rtp.pt/play/p10324/e938640/grande-entrevista", time:'29:50', file:'deixe-me-dizer-uma-coisa.mp3' },
  "nao-gosto-de-fugir": { caption:"Eu não gosto de fugir às perguntas.", source:"https://www.rtp.pt/play/p10324/e756469/grande-entrevista", time:'58:22', file:'nao-gosto-de-fugir.mp3' },
  "nao-tenho-duvidas": { caption:"Eu não tenho dúvidas.", source:"https://www.rtp.pt/play/p10324/e756469/grande-entrevista", time:'58:28', file:'nao-tenho-duvidas.mp3' },
  'letra-a': { caption:'Letra A · arquivo', source:'https://observador.pt/programas/emissao-especial/andre-ventura-esta-a-acontecer-um-desgaste-brutal-do-governo/', time:'18:36–18:38', file:'letra-a.mp3' },
  'letra-b': { caption:'Letra B · arquivo', source:'https://observador.pt/programas/emissao-especial/andre-ventura-esta-a-acontecer-um-desgaste-brutal-do-governo/', time:'18:36–18:38', file:'letra-b.mp3' },
  'letra-c': { caption:'Letra C · arquivo', source:'https://observador.pt/programas/emissao-especial/andre-ventura-esta-a-acontecer-um-desgaste-brutal-do-governo/', time:'18:36–18:38', file:'letra-c.mp3' },
  'letra-d': { caption:'Letra D · arquivo', source:'https://observador.pt/programas/emissao-especial/andre-ventura-esta-a-acontecer-um-desgaste-brutal-do-governo/', time:'18:36–18:38', file:'letra-d.mp3' },
  'nao-sei-dizer': { caption:'Não lhe sei dizer exatamente.', source:'https://observador.pt/programas/sob-escuta/o-meu-maior-fracasso-foi-o-acordo-dos-acores/', time:'16:46', file:'nao-sei-dizer.mp3' },
  'um-pouco-talvez': { caption:'Um pouco, talvez.', source:'https://observador.pt/programas/emissao-especial/ventura-o-susto-que-nao-esquece-e-a-certeza-na-vitoria/', time:'2:01', file:'um-pouco-talvez.mp3' },
  'provavelmente': { caption:'Provavelmente.', source:'https://observador.pt/programas/emissao-especial/ventura-o-susto-que-nao-esquece-e-a-certeza-na-vitoria/', time:'1:05', file:'provavelmente.mp3' },
} as const
export type VenturaArchiveClip = keyof typeof VENTURA_ARCHIVE_CLIPS
export const isVenturaArchiveClip = (id:unknown): id is VenturaArchiveClip =>
  typeof id==='string' && Object.hasOwn(VENTURA_ARCHIVE_CLIPS,id)
export const venturaArchiveClipUrl = (id:VenturaArchiveClip) => '/audio/luna/ventura/'+VENTURA_ARCHIVE_CLIPS[id].file
export function venturaArchiveForIntent(intent:CallIntent, morning=false): VenturaArchiveClip|null {
  if(intent==='greeting')return morning?'bom-dia':'obrigado-convite'
  if(intent==='help'||intent==='reason')return 'fazer-escolha'
  if(intent==='confirm')return 'sinceramente'
  if(intent==='goodbye')return 'so-para-terminar'
  if(intent==='thanks')return 'muito-obrigado'
  if(intent==='identity')return 'deixe-me-so-dizer-isto'
  if(intent==='offtopic')return 'nao-sei-dizer'
  if(intent==='banter')return 'um-pouco-talvez'
  return null
}
// A standalone original letter is selected by the quiz engine, never represented
// as an answer actually given by the speaker. Never concatenate archived words.
const VENTURA_BANTER_EXACT: Record<string,VenturaArchiveClip> = {
  'achas que vou ganhar':'o-futuro-o-dira',
  'posso fugir a pergunta':'nao-gosto-de-fugir',
  'vais facilitar me a vida':'provavelmente',
  'posso pedir desconto':'nao-concordo',
  'tens a mania':'provavelmente',
  'essa pista foi pessima':'nao-concordo',
  'estas a fugir a pergunta':'nao-gosto-de-fugir',
  'nao acredito em ti':'eu-vou-ser-sincero',
}
export function venturaBanterArchive(input:string):VenturaArchiveClip|undefined {
  const key=fold(input).replace(/^(?:ola |oh |o )?(?:andre ventura|ventura|andre) /,'').replace(/ (?:andre ventura|ventura|andre)$/,'')
  return Object.hasOwn(VENTURA_BANTER_EXACT,key)?VENTURA_BANTER_EXACT[key]:undefined
}
export function venturaArchiveForGameHint(intent:CallIntent,advice:CallAdvice,heard=''): VenturaArchiveClip|null {
  if(intent==='banter')return venturaBanterArchive(heard)??venturaArchiveForIntent(intent)
  if(intent==='reason')return 'nao-sei-dizer'
  if(intent==='help'||intent==='confirm'){
    const letters:Record<string,VenturaArchiveClip>={A:'letra-a',B:'letra-b',C:'letra-c',D:'letra-d'}
    return letters[advice.key]??null
  }
  return venturaArchiveForIntent(intent)
}
const VENTURA_ARCHIVE_VARIANTS: Partial<Record<VenturaArchiveClip,readonly VenturaArchiveClip[]>> = {
  'um-pouco-talvez':['um-pouco-talvez','provavelmente','o-futuro-o-dira'],
  'fazer-escolha':['fazer-escolha','deixe-me-so-dizer-isto','deixe-me-dizer-uma-coisa','questao-faz-sentido','nao-gosto-de-fugir'],
  'sinceramente':['sinceramente','eu-vou-ser-sincero','o-futuro-o-dira'],
  'so-para-terminar':['so-para-terminar','muito-obrigado'],
}
export function nextVenturaArchive(id:VenturaArchiveClip,played:ReadonlySet<VenturaArchiveClip>) {
  const choices=VENTURA_ARCHIVE_VARIANTS[id]??[id]
  return choices.find(clip=>!played.has(clip))??choices[0]
}
export const VENTURA_ARCHIVE_GREETING = 'Pede uma pista para a pergunta atual. A sugestão vem do jogo.'
export const VENTURA_ARCHIVE_GOODBYE = 'Chamada terminada. Boa sorte!'
export const isCallAvailable = (id:unknown): boolean => id === 'AID_019'
export const CALL_COMING_SOON = 'Em construção · Brevemente'
export const callPortrait = (contact:CallContact) => contact.portrait
export const isFounderContact = (contact:CallContact) => contact.id === FOUNDER_AID_ID
export const callIdentity = (contact:CallContact) => isFounderContact(contact) ? 'Avatar oficial do fundador · voz IA' : isVenturaArchive(contact.id) ? 'Excerto de arquivo · sugestão do jogo' : 'Caricatura IA · não oficial'
export function callPersona(contact:CallContact) {
  return contact.caricature
    ? `És uma personagem de jogo inteiramente fictícia, uma caricatura visual não oficial inspirada em ${contact.name}, com especialidade em ${contact.specialty}. Não és essa pessoa, não a representas, não imitas a sua voz, opiniões, bordões ou personalidade, não alegas apoio ao jogo, nem inventas experiências, declarações ou posições políticas. Se te perguntarem, esclarece que és uma personagem IA não oficial. Conversa informalmente com o jogador, mas ajuda exclusivamente com factos da pergunta do jogo, sem comentários partidários ou persuasão política.`
    : `És ${contact.name}, o avatar de IA oficial do fundador do Acorda Portugal. És uma personagem virtual, não o fundador em pessoa, e a tua voz atual é sintética. Conheces a resposta oficial de todas as perguntas em jogo. Fala em português europeu, informalmente, e ajuda exclusivamente com a pergunta em jogo. Nunca alegues ser o fundador real.`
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
export type LunaSession = { callId:string; expiresAt:number; stock:number; ai:boolean; contactId?:string; live?:boolean; duration?:number; maxTurns?:number; greetingAudio?:string; greetingText?:string; farewellText?:string; farewellAudio?:string; microphone?:MediaStream; question:LunaQuestionPreview }
export function normalizeLunaQuestion(raw: any): LunaQuestion | null {
  if (!raw || typeof raw.question !== 'string' || !Array.isArray(raw.options) || raw.options.length !== 4) return null
  const options = raw.options.map((o:any) => ({key:String(o?.key || ''), text:String(o?.text || '').trim().slice(0,600)}))
  if (options.some((o:any) => !o.text || !/^[ABCD]$/.test(o.key)) || new Set(options.map((o:any) => o.key)).size !== 4 || !options.some((o:any) => o.key === raw.correct)) return null
  return {id:String(raw.id || '').slice(0,120), question:raw.question.slice(0,1500), options, correct:raw.correct, explanation:typeof raw.explanation === 'string' ? raw.explanation.slice(0,600) : '', category:typeof raw.category==='string'?raw.category.slice(0,100):'', subcategory:typeof raw.subcategory==='string'?raw.subcategory.slice(0,120):''}
}

// The recommendation is game state, not the knowledge of the actual person.
// Canonical category aliases support both the slug and the Portuguese label.
const fold = (s:string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
export function questionDomain(q:LunaQuestion):string {
  const cat=fold(q.category||''), sub=fold(q.subcategory||'')
  if(/futebol|futsal|benfica|fc porto|sporting|clubes portugueses|selecoes nacionais/.test(sub)&&['desporto','porto vs lisboa','portugal','personalidades',''].includes(cat)) return 'futebol'
  if(cat==='porto vs lisboa')return 'geografia'
  if(cat==='personalidades'&&/president|constitui|govern|politic/.test(sub))return 'portugal-politico'
  if(cat==='portugal'){
    if(/historia|monarquia|reis |descobrimento/.test(sub)) return 'historia'
    if(/geografia|concelho|regioes|capitais|ilhas/.test(sub)) return 'geografia'
    if(/cultura|patrimonio|tradicoes|monumentos/.test(sub)) return 'cultura'
  }
  if(cat==='musica'&&/fado/.test(sub))return 'fado'
  if(cat==='desporto'&&/atletismo|olimpic/.test(sub))return 'atletismo'
  if((cat==='cultura'||cat==='personalidades'||cat==='')&&/moda|modelos|passarela/.test(sub))return 'moda'
  if(/curiosidade|logica|enigmas/.test(sub)&&['cultura','geral','modo maluco',''].includes(cat))return 'curiosidades'
  const aliases:Record<string,string>={'futebol portugues':'futebol','futebol':'futebol','desporto':'desporto','atletismo':'atletismo','portugal':'portugal','historia':'historia','geografia':'geografia','cultura':'cultura','musica':'musica','fado':'fado','gastronomia':'gastronomia','cinema e televisao':'cinema-tv','cinema tv':'cinema-tv','cinema televisao':'cinema-tv','televisao':'cinema-tv','ciencia e tecnologia':'ciencia-tecnologia','ciencia tecnologia':'ciencia-tecnologia','mundo':'mundo','portugal politico':'portugal-politico','atualidade portugal agora':'atualidade','atualidade':'atualidade','sociedade':'sociedade','personalidades':'personalidade','humor':'humor','modo maluco':'modo-maluco','curiosidades':'curiosidades','moda':'moda','empresas portuguesas':'empresas-portuguesas','desafio visual':'desafio-visual'}
  return aliases[cat]||'unknown'
}
export type CallAdvice={key:string;expert:boolean}
function stableHash(s:string) {let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0}
export function callAdvice(q:LunaQuestion,contact:CallContact,seed:string):CallAdvice {
  const domain=questionDomain(q)
  const expert=isFounderContact(contact)||contact.expertise.includes(domain)||(domain==='fado'&&contact.expertise.includes('musica'))||(domain==='atletismo'&&contact.expertise.includes('desporto'))
  if(expert)return {key:q.correct,expert:true}
  // A non-specialist does not magically know the solution. A stable 35% chance
  // of landing on the right answer; otherwise choose a real alternative.
  const roll=stableHash(seed+'|'+q.id+'|'+contact.id+'|chance')%100
  const wrong=q.options.filter(o=>o.key!==q.correct)
  return {key:roll<35?q.correct:wrong[stableHash(seed+'|'+contact.id+'|option')%wrong.length]?.key||q.correct,expert:false}
}
export function resolveCallAdvice(q:LunaQuestion,contact:CallContact,seed:string,stored:unknown):CallAdvice {
  if(isFounderContact(contact))return {key:q.correct,expert:true}
  if(stored&&typeof stored==='object'&&'key' in stored&&'expert' in stored&&typeof stored.expert==='boolean'&&q.options.some(o=>o.key===stored.key))return stored as CallAdvice
  return callAdvice(q,contact,seed)
}
export function callGoodbye(contact:CallContact,name:string,variant=0) {
  const first=playerCallName(name)
  return contact.goodbyes[Math.abs(variant)%contact.goodbyes.length].replace('{vocative}',first?', '+first:'')
}
export const CALL_QUESTION_SHORTCUT='Ajuda-me com a pergunta atual. Qual das quatro opções escolherias e porquê?'
export type CallIntent='help'|'reason'|'confirm'|'greeting'|'thanks'|'goodbye'|'identity'|'offtopic'|'banter'
export const CALL_INTENTS:readonly CallIntent[]=['help','reason','confirm','greeting','thanks','goodbye','identity','offtopic','banter']
// These examples are intentionally limited to the currently recognised requests.
export const VENTURA_CALL_GUIDE: readonly { label:string; example:string; intent:CallIntent }[] = [
  {label:'Cumprimentar',example:'Olá!',intent:'greeting'},
  {label:'Pedir uma pista',example:'Qual é a resposta?',intent:'help'},
  {label:'Pedir a escolha',example:'Qual escolherias?',intent:'help'},
  {label:'Confirmar uma pista',example:'Tens a certeza?',intent:'confirm'},
  {label:'Brincar',example:'Achas que tenho sorte?',intent:'banter'},
  {label:'Brincar com a vitória',example:'Achas que vou ganhar?',intent:'banter'},
  {label:'Fugir à pergunta',example:'Posso fugir à pergunta?',intent:'banter'},
  {label:'Pedir uma facilidade',example:'Vais facilitar-me a vida?',intent:'banter'},
  {label:'Pedir desconto na brincadeira',example:'Posso pedir desconto?',intent:'banter'},
  {label:'Provocar na brincadeira',example:'Tens a mania!',intent:'banter'},
  {label:'Criticar a pista',example:'Essa pista foi péssima!',intent:'banter'},
  {label:'Desafiar o contacto',example:'Estás a fugir à pergunta!',intent:'banter'},
  {label:'Mostrar desconfiança',example:'Não acredito em ti!',intent:'banter'},
  {label:'Questionar a escolha',example:'Porque essa opção?',intent:'reason'},
  {label:'Agradecer',example:'Obrigado pela ajuda!',intent:'thanks'},
  {label:'Despedir-se',example:'Até logo!',intent:'goodbye'},
]
// Fast exact/short common turns. More complex text/audio is classified by the
// gateway with only the question preview, NEVER the hidden correct answer.
export function quickCallIntent(text:string):CallIntent|undefined {
  const t=fold(text)
  if(text===CALL_QUESTION_SHORTCUT)return 'help'
  if(venturaBanterArchive(text))return 'banter'
  if(/^(?:e |qual e |qual delas |qual escolhes )?a b c (?:ou )?d$/.test(t))return 'help'
  if(/^(adeus|xau|chau|ate logo|ate ja|ate a proxima|desliga|vou desligar|obrigad[oa] adeus|obrigad[oa] ate logo|obrigad[oa] xau|obrigad[oa] chau|obrigad[oa] um abraco|abraco|um abraco|beijinho|ate breve)$/.test(t))return 'goodbye'
  if(/^(ola|viva|bom dia|boa tarde|boa noite|tudo bem|tudo bem contigo|como estas|como vais|como andas|como tens andado|estas bem|eu estou bem|estou bem|estou bem e tu|bem e tu|ola tudo bem|ola tudo bem contigo|ola como estas)$/.test(t))return 'greeting'
  if(/^(obrigad[oa]|muito obrigad[oa]|obrigad[oa] pela ajuda|valeu|agradeco|fixe obrigad[oa]|boa obrigad[oa])$/.test(t))return 'thanks'
  if(/^(conta me uma piada|conta uma piada|era (so )?uma piada|estou a brincar|tou a brincar|es sempre tao confiante|achas que tenho sorte|es sempre tao serio)$/.test(t))return 'banter'
  if(/^(quem es|es mesmo real|es uma ia|es uma pessoa real|es real|estou a falar com a pessoa real)$/.test(t))return 'identity'
  if(/^(por ?que|explica|explica me|por que motivo|qual a razao|porque essa|por que essa|porque essa opcao)$/.test(t))return 'reason'
  if(/^(tens a certeza|certeza|mesmo|confirma|estas segur[oa]|estas cert[oa]|es capaz de confirmar)$/.test(t))return 'confirm'
  if(/^(ajuda|ajuda me|ajuda me com a pergunta|qual e a resposta|qual a resposta|qual e a certa|qual e a correta|qual escolhes|qual escolherias|qual a opcao correta|qual e a opcao correta|qual das quatro|qual a resposta certa|qual a resposta correta|diz me a resposta)$/.test(t))return 'help'
  return undefined
}
export function callAnswer(contact:CallContact,q:LunaQuestion,advice:CallAdvice,intent:CallIntent,name:string,turn:number,isLast=false) {
  if(intent==='goodbye')return callGoodbye(contact,name,turn)
  let response:string
  if(intent==='greeting')response=contact.smallTalk
  else if(intent==='thanks')response=contact.thanks
  else if(intent==='identity')response=contact.caricature?'Sou uma personagem virtual de IA do jogo, não a pessoa real. Posso ajudar-te com a pergunta.':'Sou o avatar IA oficial do fundador, não o próprio. A minha voz é sintética e estou aqui para te ajudar.'
  else if(intent==='offtopic'||intent==='banter')response=contact.offTopic
  else {
    const answer=q.options.find(o=>o.key===advice.key)?.text||advice.key
    const option='a opção '+advice.key+(answer.length<=88&&answer.split(/\s+/).length<=13?', '+answer:'')
    if(!advice.expert)response=intent==='reason'||intent==='confirm'?contact.uncertain+' Continuo a apontar para '+option+'.':contact.uncertain+' Eu iria para '+option+'.'
    else if(intent==='confirm')response=contact.confirm+' É '+option+'.'
    else {
      const first=q.explanation.trim().match(/^.*?[.!?](?=\s|$)/)?.[0]||q.explanation.trim()
      const reason=first.length<=108&&first.split(/\s+/).length<=17?first:''
      response=intent==='reason'&&reason?reason+' Por isso, mantenho '+option+'.':turn%3===0?contact.lead+' Eu escolheria '+option+'.'+(reason?' '+reason:''):turn%3===1?'Olha, '+(reason?reason+' Por isso, eu iria para ':'eu iria para ')+option+'.':'Sabes o que eu acho? '+option[0].toUpperCase()+option.slice(1)+'.'+(reason?' '+reason:'')
    }
  }
  if(isLast)response+=' '+callGoodbye(contact,name,turn)
  return response
}
// Recorded mode is intentionally not an AI conversation. The selected clip and
// the transcript agree, including the character's uncertainty.
export function venturaGameReply(q:LunaQuestion, advice:CallAdvice, intent:CallIntent): string {
  if(intent==='greeting')return VENTURA_ARCHIVE_GREETING
  if(intent==='thanks')return 'De nada. Podes voltar à pergunta quando quiseres.'
  if(intent==='goodbye')return VENTURA_ARCHIVE_GOODBYE
  if(intent==='identity')return 'Não é uma chamada real. A gravação é de arquivo e a sugestão é do jogo.'
  if(intent==='offtopic')return 'Só posso ajudar-te com esta pergunta do jogo.'
  if(intent==='banter')return 'Queres voltar à pergunta? Posso dar-te uma pista.'
  const option = q.options.find(o=>o.key===advice.key)
  const hint = 'Sugestão do jogo: opção '+advice.key+(option ? ' — '+option.text : '')+'.'
  if(!advice.expert)return hint+' É um palpite, não uma certeza.'
  if(intent==='reason' && q.explanation)return hint+' '+q.explanation
  return hint
}
export function recordedCallReply(q:LunaQuestion,contact:CallContact,advice:CallAdvice) {
  const prefix=advice.expert?contact.lead:contact.uncertain
  return {text:prefix+' Eu escolheria a opção '+advice.key+'. Boa sorte!',voiceClip:(advice.expert?'':'unsure-')+advice.key.toLowerCase()}
}
