'use client'
import React,{useEffect,useState} from 'react'
import {useAuth} from '@/components/auth-provider'
import {SiteHeader} from '@/components/site-header'
import Link from 'next/link'
import { FUTURE_CATEGORY } from '@/lib/future-entry'
import { FutureDailyGateway } from '@/components/future/FutureDailyGateway'
type Question={id:string;category:string;title:string;criteria:string;source:string;closesAt:number;resolvesBy:number;outcome:boolean|null;evidence:string|null;aiProbability:number|null;aiRationale:string|null}
type EditionQuestion={id:string;category:string;title:string;options:string[];criteria:string;source:string;reviewBy:string;hypothesis:number|null}
type Edition={id:string;title:string;status:'draft';launchAt:null;participationEnabled:false;cadences:{label:string;horizon:string;questions:number}[];questions:EditionQuestion[];choices:Record<string,number>}
type Board={edition?:Edition;state:string;questions:Question[];predictions:{questionId:string;probability:number}[];scored:{questionId:string;points:number}[];average:number|null;aiAverage:number|null;now:number}
export default function FuturoPreview(){
 const {user,authResolved}=useAuth()
 const [dailyOpen,setDailyOpen]=useState(false)
 const [playing,setPlaying]=useState(false)
 const [data,setData]=useState<Board|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[values,setValues]=useState<Record<string,number>>({})
 async function request(body?:Record<string,unknown>){
   if(!user)return
   setBusy(true);setError('')
   try{
     const token=await user.getIdToken()
     const res=await fetch('/api/futuro',{method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})})
     const result=await res.json()
     if(!res.ok)throw new Error(result.error||'Erro na ligação.')
     setData(result.state==='preview'?result:null)
   }catch(e){setError(e instanceof Error?e.message:'Erro na ligação.')}finally{setBusy(false)}
 }
 useEffect(()=>{setData(null);setValues({});if(user&&!dailyOpen&&new URLSearchParams(location.search).get('laboratorio')==='1')void request()},[user,dailyOpen])
 const button='rounded-xl border border-cyan-400/40 bg-cyan-950 px-4 py-2 text-sm font-bold text-cyan-100 disabled:opacity-40'
 const field='w-full rounded-lg border border-slate-600 bg-slate-950 p-2 text-sm text-white'
 return <div className={playing?'future-neon future-playing relative text-white':'future-neon relative min-h-screen text-white'}>{!playing&&<SiteHeader/>}<main className={playing?'future-playing-main':'future-lobby mx-auto max-w-4xl space-y-5 px-4 pb-28 pt-6'}>
 {!playing&&<>
 <Link href="/jogar?tab=categorias#categorias" className="text-sm text-cyan-300">← Categorias</Link>
 <header className="future-hero relative isolate overflow-hidden p-6 sm:p-9">
   <div aria-hidden="true" className="absolute inset-0 -z-10 bg-cover bg-center" style={{backgroundImage:`linear-gradient(90deg, #020617 13%, #020617cc 49%, #02061736), url(${FUTURE_CATEGORY.image})`}} />
   <div className="future-orb" aria-hidden="true"><i/><i/><i/><span/></div>
   <p className="relative text-xs font-bold tracking-widest text-cyan-300">PREVISÕES DIÁRIAS</p>
   <h1 className="future-title relative mt-2 text-3xl font-black sm:text-5xl">{FUTURE_CATEGORY.name}</h1>
   <p className="relative mt-3 max-w-md text-slate-200">Escolhe um tema e faz o teu palpite antes do fecho.</p>
   <span className="future-edition-chip relative mt-4 inline-block px-3 py-2 text-xs font-bold">{dailyOpen?'Edição disponível':'Em preparação · Participação fechada'}</span>
 </header></>}
 <FutureDailyGateway user={user} authResolved={authResolved} onAvailability={setDailyOpen} onPlayingChange={setPlaying}/>
 {!dailyOpen&&<>
 {error&&<p role="alert" className="rounded-lg bg-red-950 p-3 text-red-100">{error}</p>}
 {!data?<p className="rounded-xl bg-slate-900 p-5">{busy?'A verificar autorização…':'Previsões diárias em desenvolvimento.'}</p>:<>
 {data.edition&&<section className="space-y-4 rounded-3xl border border-cyan-400/30 bg-slate-950 p-5">
 <p className="text-xs font-black tracking-widest text-cyan-300">EDIÇÃO 001 · RASCUNHO PRIVADO</p>
 <h2 className="text-3xl font-black">{data.edition.title}</h2><p className="text-sm text-slate-300">O passado é conhecimento. O presente é informação. O futuro é o desafio.</p>
 <div className="grid grid-cols-2 gap-2">{[{label:'Novas previsões todos os dias',info:'Responde antes do fecho de cada pergunta.'},{label:'Ranking semanal',info:'Os pontos contam quando sair o resultado oficial.'}].map(c=><div key={c.label} className="rounded-xl border border-cyan-400/20 p-3"><strong>{c.label}</strong><p className="text-xs text-slate-400">{c.info}</p></div>)}</div>
 <div className="grid grid-cols-2 gap-2"><div className="rounded-xl bg-slate-900 p-3"><p className="text-xs text-slate-400">Arquivo de teste</p><strong>{data.edition.questions.filter(q=>Number.isInteger(data.edition!.choices[q.id])).length} / {data.edition.questions.length} escolhas</strong></div><div className="rounded-xl bg-slate-900 p-3"><p className="text-xs text-slate-400">Resultados reais</p><strong>Por validar</strong></div></div>
 <p className="text-xs text-slate-400">A escolha fica guardada apenas no laboratório. As hipóteses editoriais são provisórias, não probabilidades calibradas nem respostas certas. Os prazos abaixo referem-se à verificação de acontecimentos, nunca ao lançamento.</p>
 {data.edition.questions.map(q=><article key={q.id} className="space-y-3 rounded-2xl border border-slate-700 bg-slate-900 p-4">
 <p className="text-xs font-bold tracking-widest text-cyan-300">{q.id} · {q.category}</p><h3 className="text-lg font-bold">{q.title}</h3>
 <div className="grid gap-2">{q.options.map((o,i)=><button type="button" aria-pressed={data.edition?.choices[q.id]===i} key={i} disabled={busy} onClick={()=>void request({action:'draft_choice',questionId:q.id,choice:i})} className={'rounded-xl border p-3 text-left text-sm disabled:opacity-50 '+(data.edition?.choices[q.id]===i?'border-cyan-300 bg-cyan-950':'border-slate-600 bg-slate-950')}><strong>{String.fromCharCode(65+i)}.</strong> {o}</button>)}</div>
 <details><summary className="cursor-pointer text-xs text-cyan-300">Critérios e hipótese preliminar</summary><p className="mt-2 text-sm text-slate-300">{q.criteria}</p><p className="mt-2 text-xs">Hipótese editorial: {q.hypothesis===null?'A fundamentar':q.options[q.hypothesis]} · previsão documentada por validar.</p><a className="text-xs text-cyan-300 underline" href={q.source} target="_blank" rel="noreferrer">Fonte de resolução</a><p className="text-xs text-slate-400">Revisão prevista até {q.reviewBy.split('-').reverse().join('/')}</p></details>
 </article>)}
 </section>}
 <h2 className="text-lg font-bold">Laboratório de probabilidades Sim/Não</h2>
 <div className="grid grid-cols-2 gap-3">{[['Precisão pessoal',data.average],['Referência IA',data.aiAverage]].map(([label,v])=><div key={String(label)} className="rounded-xl border border-slate-700 bg-slate-900 p-4"><p className="text-xs text-slate-400">{label}</p><strong className="text-2xl">{v===null?'—':String(v)+' / 100'}</strong></div>)}</div>
 <div className="flex flex-wrap gap-2"><button disabled={busy} className={button} onClick={()=>void request({action:'seed'})}>Criar exemplos de teste</button><button disabled={busy} className={button} onClick={()=>void request()}>Atualizar</button></div>
 <details className="rounded-xl border border-slate-700 bg-slate-900 p-4"><summary className="cursor-pointer font-bold">Criar questão</summary><form className="mt-4 space-y-3" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void request({action:'create',category:f.get('category'),title:f.get('title'),criteria:f.get('criteria'),source:f.get('source'),closesAt:Date.parse(String(f.get('closesAt'))),resolvesBy:Date.parse(String(f.get('resolvesBy')))})}}>
 <select name="category" className={field}>{['Economia','Futebol','Ciência','Tecnologia','Sociedade','Ambiente'].map(c=><option key={c}>{c}</option>)}</select>
 <input name="title" required placeholder="Pergunta com resposta Sim/Não" className={field}/><textarea name="criteria" required placeholder="Critério objetivo de resolução" className={field}/><input name="source" required type="url" placeholder="Fonte oficial HTTPS" className={field}/>
 <label className="block text-xs">Fecho das previsões<input name="closesAt" required type="datetime-local" className={field}/></label><label className="block text-xs">Prazo de resolução<input name="resolvesBy" required type="datetime-local" className={field}/></label><button className={button} disabled={busy}>Criar</button></form></details>
 {data.questions.map(q=>{const previous=data.predictions.find(p=>p.questionId===q.id);const probability=values[q.id]??previous?.probability??50;const points=data.scored.find(p=>p.questionId===q.id)?.points;const open=q.outcome===null&&data.now<q.closesAt;return <article key={q.id} className="rounded-2xl border border-cyan-400/20 bg-slate-950 p-5 space-y-3">
 <p className="text-xs font-bold tracking-widest text-cyan-300">{q.category} · {q.id.startsWith('demo-')?'SIMULAÇÃO · ':''}{open?'ABERTO':q.outcome===null?'FECHADO':'RESOLVIDO'}</p><h2 className="text-xl font-bold">{q.title}</h2><p className="text-sm text-slate-300">{q.criteria}</p><a href={q.source} target="_blank" rel="noreferrer" className="text-xs text-cyan-300 underline">Fonte de referência</a><p className="text-xs text-slate-400">Fecho: {new Date(q.closesAt).toLocaleString('pt-PT')} · Resolução até: {new Date(q.resolvesBy).toLocaleDateString('pt-PT')}</p>
 {open&&<><div className="flex justify-between font-bold"><span>Sim {probability}%</span><span>Não {100-probability}%</span></div><input aria-label="Probabilidade de Sim" type="range" min="0" max="100" step="1" value={probability} onChange={e=>setValues(v=>({...v,[q.id]:Number(e.target.value)}))} className="w-full accent-cyan-400"/><button className={button} disabled={busy} onClick={()=>void request({action:'predict',questionId:q.id,probability})}>Guardar previsão</button>{previous&&<p className="text-xs text-emerald-300">Guardada: {previous.probability}%</p>}</>}
 <p className="text-sm">Referência IA: {q.aiProbability===null?'Ainda não registada':q.aiProbability+'%'}{q.aiRationale?' · '+q.aiRationale:''}</p>
 {open&&<details><summary className="cursor-pointer text-xs text-cyan-300">Registar referência IA documentada (manual)</summary><form className="space-y-2 mt-2" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void request({action:'baseline',questionId:q.id,probability:Number(f.get('probability')),rationale:f.get('rationale'),source:f.get('source')})}}><input name="probability" type="number" min="0" max="100" required placeholder="Probabilidade" className={field}/><textarea name="rationale" required placeholder="Justificação" className={field}/><input type="url" name="source" required placeholder="Fonte HTTPS" className={field}/><button className={button} disabled={busy}>Guardar referência</button></form></details>}
 {open&&q.id.startsWith('demo-')&&<button className={button} disabled={busy} onClick={()=>void request({action:'close_demo',questionId:q.id})}>Encerrar simulação</button>}
 {!open&&q.outcome===null&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void request({action:'resolve',questionId:q.id,outcome:f.get('outcome')==='yes',evidence:f.get('evidence')})}}><select name="outcome" className={field}><option value="yes">Sim</option><option value="no">Não</option></select><input name="evidence" required type="url" className={field} placeholder="Fonte HTTPS do resultado"/><button className={button} disabled={busy}>Validar resultado</button></form>}
 {q.outcome!==null&&<p className="text-emerald-300">Resultado: {q.outcome?'Sim':'Não'} · Pontuação: {points??'—'}{q.evidence&&<a href={q.evidence} target="_blank" rel="noreferrer" className="ml-2 underline">Evidência</a>}</p>}
 </article>})}
 </>}
 </>}
 </main></div>
}
