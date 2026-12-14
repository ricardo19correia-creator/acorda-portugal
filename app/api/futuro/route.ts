import { NextResponse } from 'next/server'
import type { Firestore, Transaction, QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { verifyAdminRequest } from '@/lib/admin-auth'
import { FUTURO_ID, FUTURO_CATEGORIES, validProbability, futurePoints, canForecast } from '@/lib/futuro-scoring'
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
const headers = {'Cache-Control':'private, no-store'}
const reply = (data: unknown, status=200) => NextResponse.json(data,{status,headers})
const demo = [
  ['Economia','O salário mínimo mensal em Portugal continental atingirá 1.200 € até 2030?','Valor legal da remuneração mínima mensal garantida em vigor até 31/12/2030.','https://diariodarepublica.pt/','2030-12-31'],
  ['Futebol','Portugal vencerá o Mundial masculino de 2030?','Vencedor oficial da final do Mundial FIFA de 2030.','https://www.fifa.com/','2030-12-31'],
  ['Ciência','Uma missão tripulada chegará à superfície lunar antes de 2030?','Pelo menos uma pessoa pisará a superfície lunar entre a abertura e 31/12/2029.','https://www.nasa.gov/','2029-12-31'],
  ['Tecnologia','A União Europeia aprovará uma nova lei sobre robôs humanoides até 2030?','Regulamento ou diretiva publicada no Jornal Oficial especificamente sobre robôs humanoides.','https://eur-lex.europa.eu/','2030-12-31'],
  ['Sociedade','Portugal terá mais de 11 milhões de residentes em 2035?','Estimativa oficial do INE de população residente a 31/12/2035.','https://www.ine.pt/','2036-12-31'],
  ['Ambiente','2027 será mais quente globalmente do que 2026?','Comparação da média anual global segundo o relatório anual Copernicus ERA5.','https://climate.copernicus.eu/','2028-03-31'],
]
// Unscheduled editorial proposals, never eligible for live play or rewards.
const edition = {
  "id": "edition-001",
  "title": "O mundo em 2027",
  "status": "draft",
  "launchAt": null,
  "participationEnabled": false,
  "cadences": [
    {
      "label": "Semanal",
      "horizon": "7 dias",
      "questions": 15
    },
    {
      "label": "Mensal",
      "horizon": "30 dias",
      "questions": 50
    },
    {
      "label": "Anual",
      "horizon": "12 meses",
      "questions": 100
    },
    {
      "label": "Lendário",
      "horizon": "5 a 10 anos",
      "questions": 10
    }
  ],
  "questions": [
    {
      "id": "2027-01",
      "category": "Economia",
      "title": "Quanto crescerá o PIB real português em 2027?",
      "options": [
        "Menos de 1%",
        "1% a menos de 1,5%",
        "1,5% a menos de 2,5%",
        "2,5% ou mais"
      ],
      "criteria": "Variação anual do PIB em volume, primeira estimativa anual publicada pelo INE em 2028.",
      "source": "https://www.ine.pt/",
      "reviewBy": "2028-06-30",
      "hypothesis": 2
    },
    {
      "id": "2027-02",
      "category": "Economia",
      "title": "Qual será a inflação média anual harmonizada em Portugal em 2027?",
      "options": [
        "Menos de 1%",
        "1% a menos de 2%",
        "2% a menos de 4%",
        "4% ou mais"
      ],
      "criteria": "Variação média anual do IHPC de Portugal em 2027, Eurostat.",
      "source": "https://ec.europa.eu/eurostat/",
      "reviewBy": "2028-06-30",
      "hypothesis": 2
    },
    {
      "id": "2027-03",
      "category": "Futebol",
      "title": "De que país será o clube vencedor da Liga dos Campeões 2026/27?",
      "options": [
        "Espanha",
        "Inglaterra",
        "Alemanha",
        "Outro país"
      ],
      "criteria": "País da associação nacional do vencedor oficial da UEFA Champions League masculina 2026/27. Se cancelada, anular.",
      "source": "https://www.uefa.com/uefachampionsleague/",
      "reviewBy": "2027-07-31",
      "hypothesis": null
    },
    {
      "id": "2027-04",
      "category": "Ciência",
      "title": "Quando será lançada a missão tripulada Artemis III da NASA?",
      "options": [
        "Primeiro semestre de 2027",
        "Segundo semestre de 2027",
        "Durante 2028",
        "Depois de 2028 ou sem lançamento até 31/12/2028"
      ],
      "criteria": "Data UTC do lançamento tripulado designado Artemis III pela NASA; se não ocorrer até 31/12/2028, opção D.",
      "source": "https://www.nasa.gov/artemis/",
      "reviewBy": "2029-01-31",
      "hypothesis": null
    },
    {
      "id": "2027-05",
      "category": "Tecnologia",
      "title": "Qual será a quota mundial de carros elétricos nas vendas de carros novos em 2027?",
      "options": [
        "Menos de 20%",
        "20% a menos de 30%",
        "30% a menos de 40%",
        "40% ou mais"
      ],
      "criteria": "Quota mundial anual de vendas de carros elétricos (BEV e PHEV) no Global EV Outlook da AIE referente a 2027.",
      "source": "https://www.iea.org/topics/electric-vehicles",
      "reviewBy": "2028-12-31",
      "hypothesis": 2
    },
    {
      "id": "2027-06",
      "category": "Tecnologia",
      "title": "As regras europeias de IA de alto risco do Anexo III aplicar-se-ão até ao fim de 2027?",
      "options": [
        "Sim",
        "Não"
      ],
      "criteria": "Data de aplicação das obrigações de alto risco do Anexo III no texto legal consolidado e vinculativo em 31/12/2027.",
      "source": "https://eur-lex.europa.eu/",
      "reviewBy": "2028-01-31",
      "hypothesis": 0
    },
    {
      "id": "2027-07",
      "category": "Ambiente",
      "title": "A temperatura média global de 2027 ultrapassará 1,5 °C acima dos níveis pré-industriais?",
      "options": [
        "Sim",
        "Não"
      ],
      "criteria": "Anomalia anual global ERA5 do Copernicus relativamente a 1850–1900; estritamente superior a 1,5 °C.",
      "source": "https://climate.copernicus.eu/",
      "reviewBy": "2028-03-31",
      "hypothesis": null
    },
    {
      "id": "2027-08",
      "category": "Sociedade",
      "title": "Qual será o salário mínimo bruto mensal em Portugal continental em janeiro de 2028?",
      "options": [
        "Menos de 1.000 €",
        "1.000 € a menos de 1.020 €",
        "Exatamente 1.020 €",
        "Mais de 1.020 €"
      ],
      "criteria": "RMMG legal em vigor em Portugal continental em 1/1/2028, Diário da República.",
      "source": "https://diariodarepublica.pt/",
      "reviewBy": "2028-02-29",
      "hypothesis": 2
    }
  ]
} as const
function root(db: Firestore) { return db.collection('futurePrivatePreview').doc(FUTURO_ID) }
function clean(q: QueryDocumentSnapshot) {
  const d=q.data()
  return {id:q.id,category:d.category,title:d.title,criteria:d.criteria,source:d.source,closesAt:d.closesAt,resolvesBy:d.resolvesBy,outcome:d.outcome,evidence:d.evidence||null,aiProbability:d.aiProbability??null,aiRationale:d.aiRationale||null,aiSource:d.aiSource||null}
}
function validUrl(v: unknown): v is string {
  if(typeof v!=='string'||v.length>1000)return false
  try{return new URL(v).protocol==='https:'}catch{return false}
}
async function board(db: Firestore,uid:string) {
  const r=root(db)
  const [qs,ps,draftSnap]=await Promise.all([r.collection('questions').get(),r.collection('predictions').where('uid','==',uid).get(),r.collection('editionDrafts').doc(uid).get()])
  const predictions=ps.docs.map(p=>({questionId:p.data().questionId as string,probability:p.data().probability as number}))
  const questions=qs.docs.map(clean).sort((a,b)=>a.closesAt-b.closesAt)
  const scored=predictions.flatMap(p=>{const q=questions.find(x=>x.id===p.questionId);return q&&typeof q.outcome==='boolean'?[{...p,points:futurePoints(p.probability,q.outcome)}]:[]})
  const aiScores=questions.filter(q=>typeof q.outcome==='boolean'&&validProbability(q.aiProbability)).map(q=>futurePoints(q.aiProbability,q.outcome))
  const mean=(values:number[])=>values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length*100)/100:null
  return {state:'preview',edition:{...edition,choices:draftSnap.data()?.choices || {}},questions,predictions,scored,average:mean(scored.map(s=>s.points)),aiAverage:mean(aiScores),now:Date.now()}
}
export async function GET(req: Request) {
  if(!req.headers.get('authorization'))return reply({state:'coming_soon'})
  const auth=await verifyAdminRequest(req)
  if(!auth.authorized||!auth.verifiedUid)return reply({state:'coming_soon'})
  try{return reply(await board(getAdminFirestore(),auth.verifiedUid))}
  catch{return reply({error:'Pré-visualização temporariamente indisponível.'},503)}
}
export async function POST(req: Request) {
  const auth=await verifyAdminRequest(req)
  if(!auth.authorized||!auth.verifiedUid)return reply({error:'Evento em construção. Acesso reservado.'},403)
  try {
    const body=await req.json()
    const uid=auth.verifiedUid,db:Firestore=getAdminFirestore(),r=root(db)
    if(body.action==='draft_choice'){
      const q=edition.questions.find(q=>q.id===body.questionId)
      if(!q||!Number.isInteger(body.choice)||body.choice<0||body.choice>=q.options.length)return reply({error:'Escolha inválida.'},400)
      const ref=r.collection('editionDrafts').doc(uid)
      await db.runTransaction(async(tx:Transaction)=>{
        const snap=await tx.get(ref)
        tx.set(ref,{choices:{...(snap.data()?.choices||{}),[q.id]:body.choice},updatedAt:Date.now()},{merge:true})
      })
    } else if(body.action==='seed'){
      await db.runTransaction(async(tx:Transaction)=>{
        const refs=demo.map((_,i)=>r.collection('questions').doc('demo-'+(i+1)))
        const snaps=await Promise.all(refs.map(ref=>tx.get(ref)))
        demo.forEach(([category,title,criteria,source,date],i)=>{
          if(!snaps[i].exists)tx.create(refs[i],{category,title,criteria,source,closesAt:Date.now()+7*86400000,resolvesBy:Date.parse(date+'T23:59:59Z'),outcome:null,aiProbability:null})
        })
      })
    } else if(body.action==='create'){
      const {category,title,criteria,source,closesAt,resolvesBy}=body
      if(!FUTURO_CATEGORIES.some(c=>c===category)||typeof title!=='string'||title.trim().length<10||title.length>300||typeof criteria!=='string'||criteria.trim().length<10||criteria.length>2000||!validUrl(source)||!Number.isSafeInteger(closesAt)||!Number.isSafeInteger(resolvesBy)||closesAt<=Date.now()||resolvesBy<=closesAt)return reply({error:'Questão, fonte ou datas inválidas.'},400)
      await r.collection('questions').add({category,title:title.trim(),criteria:criteria.trim(),source,closesAt,resolvesBy,outcome:null,aiProbability:null,createdAt:Date.now()})
    } else {
      const id=body.questionId
      if(typeof id!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(id))return reply({error:'Questão inválida.'},400)
      const qref=r.collection('questions').doc(id)
      const pref=r.collection('predictions').doc(uid+'_'+id)
      await db.runTransaction(async(tx:Transaction)=>{
        const qs=await tx.get(qref)
        if(!qs.exists)throw new Error('Questão inexistente.')
        const q=qs.data()!
        if(body.action==='predict'){
          if(!validProbability(body.probability)||!canForecast(q.closesAt,q.outcome,Date.now()))throw new Error('Previsão inválida ou encerrada.')
          tx.set(pref,{uid,questionId:id,probability:body.probability,updatedAt:Date.now()})
        }else if(body.action==='baseline'){
          if(!canForecast(q.closesAt,q.outcome,Date.now())||!validProbability(body.probability)||typeof body.rationale!=='string'||body.rationale.trim().length<10||body.rationale.length>3000||!validUrl(body.source))throw new Error('Referência inválida ou encerrada.')
          tx.update(qref,{aiProbability:body.probability,aiRationale:body.rationale.trim(),aiSource:body.source,aiUpdatedAt:Date.now()})
        }else if(body.action==='resolve'){
          if(q.outcome!==null||Date.now()<q.closesAt||typeof body.outcome!=='boolean'||!validUrl(body.evidence))throw new Error('A resolução exige prazo terminado e fonte verificável.')
          tx.update(qref,{outcome:body.outcome,evidence:body.evidence,resolvedAt:Date.now(),resolvedBy:uid})
        }else if(body.action==='close_demo'){
          if(!id.startsWith('demo-')||q.outcome!==null)throw new Error('Só é possível encerrar uma simulação.')
          tx.update(qref,{closesAt:Math.min(q.closesAt,Date.now())})
        }else throw new Error('Ação inválida.')
      })
    }
    return reply(await board(db,uid))
  } catch(e) {
    return reply({error:e instanceof Error&&/^(Questão|Previsão|Referência|A resolução|Só é possível|Ação)/.test(e.message)?e.message:'Não foi possível concluir a operação.'},400)
  }
}
