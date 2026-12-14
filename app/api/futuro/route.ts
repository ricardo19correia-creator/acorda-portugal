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
  const [qs,ps]=await Promise.all([r.collection('questions').get(),r.collection('predictions').where('uid','==',uid).get()])
  const predictions=ps.docs.map(p=>({questionId:p.data().questionId as string,probability:p.data().probability as number}))
  const questions=qs.docs.map(clean).sort((a,b)=>a.closesAt-b.closesAt)
  const scored=predictions.flatMap(p=>{const q=questions.find(x=>x.id===p.questionId);return q&&typeof q.outcome==='boolean'?[{...p,points:futurePoints(p.probability,q.outcome)}]:[]})
  const aiScores=questions.filter(q=>typeof q.outcome==='boolean'&&validProbability(q.aiProbability)).map(q=>futurePoints(q.aiProbability,q.outcome))
  const mean=(values:number[])=>values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length*100)/100:null
  return {state:'preview',questions,predictions,scored,average:mean(scored.map(s=>s.points)),aiAverage:mean(aiScores),now:Date.now()}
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
    if(body.action==='seed'){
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
