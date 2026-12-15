'use client'
import React,{useEffect,useRef,useState} from 'react'
import {ShieldCheck,Search,RefreshCw,AlertTriangle} from 'lucide-react'
const labels:Record<string,string>={google:'Google',password:'Email e palavra-passe',both:'Google + email',federated:'Conta social Firebase',missing:'Sem conta Firebase',unsupported:'Registo não permitido',disabled:'Desativada'}
export function IdentityAuditView({getIdToken}:{getIdToken:()=>Promise<string|null>}){
 const [source,setSource]=useState('users'),[filter,setFilter]=useState('all'),[search,setSearch]=useState(''),[data,setData]=useState<any>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const gen=useRef(0)
 async function load(cursor?:string){
  const id=++gen.current;setBusy(true);setError('');if(!cursor)setData(null)
  try{
   const token=await getIdToken();if(!token)throw Error('Sessão expirada')
   const p=new URLSearchParams({source,status:filter,q:search});if(cursor)p.set('cursor',cursor)
   const r=await fetch('/api/admin/identities?'+p,{headers:{Authorization:'Bearer '+token},cache:'no-store'})
   const j=await r.json();if(!r.ok||!j.success)throw Error(j.error||'Falha na verificação')
   if(id!==gen.current)return
   setData((old:any)=>cursor&&old?{...j,rows:[...old.rows,...j.rows],scanned:old.scanned+j.scanned,counts:Object.fromEntries(Object.keys(j.counts).map(k=>[k,(old.counts[k]||0)+j.counts[k]]))}:j)
  }catch(e){if(id===gen.current)setError(e instanceof Error?e.message:'Erro de ligação')}
  finally{if(id===gen.current)setBusy(false)}
 }
 useEffect(()=>{void load();return()=>{gen.current++}},[source,filter])
 return <div className="space-y-4">
 <section className="rounded-3xl border border-amber-300/30 bg-gradient-to-br from-[#20463c] via-[#122630] to-[#101723] p-5 sm:p-8 shadow-xl"><div className="flex gap-2 items-center text-amber-300 text-xs tracking-widest font-black"><ShieldCheck size={22}/> PROTOCOLO DE IDENTIDADE</div><h2 className="text-2xl sm:text-4xl font-black mt-3 text-white">Registos & Integridade</h2><p className="text-sm text-slate-300 mt-2">Identidades confirmadas diretamente no Firebase. Os perfis não elegíveis são excluídos do ranking oficial sem serem apagados.</p></section>
 <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">{[['eligible','Elegíveis'],['google','Google'],['password','Email'],['both','Ambos'],['federated','Contas sociais'],['missing','Sem conta'],['unsupported','Não permitido'],['disabled','Desativados'],['scanned','Inspecionados']].map(([key,title])=><div key={key} className="rounded-xl p-3 border border-white/10 bg-[#10202b]"><p className="text-xs text-slate-300">{title}</p><b className="text-2xl text-amber-200 tabular-nums">{data?(key==='scanned'?data.scanned:data.counts[key]):'—'}</b></div>)}</div>
 <p className="text-xs text-slate-400">Contagens dos perfis inspecionados nesta consulta, não do universo total. Usa as duas origens para investigar perfis órfãos.</p>
 <form onSubmit={e=>{e.preventDefault();void load()}} className="rounded-2xl border border-white/10 bg-[#10202b] p-3 flex flex-wrap gap-2">
 <select aria-label="Origem" value={source} onChange={e=>setSource(e.target.value)} className="bg-[#07141d] rounded-lg border border-white/15 p-2 text-sm"><option value="users">Perfis de jogadores</option><option value="publicProfiles">Perfis públicos</option></select>
 <select aria-label="Tipo de registo" value={filter} onChange={e=>setFilter(e.target.value)} className="bg-[#07141d] rounded-lg border border-white/15 p-2 text-sm"><option value="all">Todos</option><option value="excluded">Excluídos do ranking</option>{Object.entries(labels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
 <input aria-label="Pesquisar" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nome, email ou UID" className="min-w-0 flex-1 basis-40 bg-[#07141d] rounded-lg border border-white/15 p-2 text-sm"/>
 <button disabled={busy} className="bg-amber-300 text-slate-950 rounded-lg font-bold px-3 py-2 flex gap-2 items-center"><Search size={16}/> Pesquisar</button></form>
 {error&&<p role="alert" className="rounded-xl border border-red-400/30 bg-red-950 p-3 text-red-200 flex gap-2"><AlertTriangle size={18}/>{error}</p>}
 {busy&&<p role="status" className="text-amber-200 text-sm flex gap-2"><RefreshCw className="animate-spin" size={16}/> A verificar registos…</p>}
 {data&&<div className="space-y-2">{data.rows.map((r:any)=><article key={r.uid} className="rounded-2xl border border-white/10 bg-[#10202b] p-4"><div className="flex justify-between gap-2 flex-wrap"><b className="text-white">{r.name}</b><span className={'text-xs font-bold '+(r.eligible?'text-emerald-300':'text-amber-300')}>{labels[r.account.status]} · {r.eligible?'Elegível':'Excluído'}</span></div><p className="text-xs text-slate-400 break-all mt-1">{r.uid} · {r.district||'Sem distrito'}</p><dl className="grid sm:grid-cols-2 gap-2 text-xs mt-3"><div><dt className="text-slate-400">Email Firebase</dt><dd className="break-all">{r.account.email||'Sem email'}</dd></div><div><dt className="text-slate-400">Email confirmado</dt><dd>{r.account.verified===true?'Sim':r.account.verified===false?'Não':'Não determinado'}</dd></div><div><dt className="text-slate-400">Registo</dt><dd>{r.account.createdAt?new Date(r.account.createdAt).toLocaleString('pt-PT'):'—'}</dd></div><div><dt className="text-slate-400">Último login</dt><dd>{r.account.lastSignIn?new Date(r.account.lastSignIn).toLocaleString('pt-PT'):'—'}</dd></div></dl><p className="text-xs text-slate-400 mt-2">{r.reason}</p></article>)}{!data.rows.length&&<p className="text-sm text-slate-400">Nenhum resultado nesta página.</p>}{data.nextCursor&&<button disabled={busy} onClick={()=>load(data.nextCursor)} className="w-full p-3 border border-amber-300/30 rounded-xl text-amber-200 font-bold">Inspecionar próximos 100 perfis</button>}</div>}
 </div>
}
