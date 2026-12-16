'use client'
import React,{useEffect,useState} from 'react'
type Profile={id:string;name:string;district:string;avatar:string;accuracy:number;active:boolean;matches:number;answers:number;correct:number;xp:number}
type Roster={enabled:boolean;profiles:Profile[]}
const districts=['Aveiro','Beja','Braga','Bragança','Castelo Branco','Coimbra','Évora','Faro','Guarda','Leiria','Lisboa','Portalegre','Porto','Santarém','Setúbal','Viana do Castelo','Vila Real','Viseu','Açores','Madeira']
const field='rounded-xl bg-slate-950 border border-white/15 p-2 text-xs text-white min-w-0 w-full'
function ProfileFields({p}:{p?:Profile}){
  return <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
    <label className="text-xs text-slate-400">Nome<input name="name" className={field} defaultValue={p?.name||''} required minLength={2} maxLength={40}/></label>
    <label className="text-xs text-slate-400">Distrito<select name="district" className={field} defaultValue={p?.district||'Lisboa'}>{districts.map(d=><option key={d}>{d}</option>)}</select></label>
    <label className="text-xs text-slate-400">Acerto (%)<input name="accuracy" className={field} type="number" min={10} max={95} defaultValue={p?.accuracy??60} required/></label>
    <label className="text-xs text-slate-400">Avatar<select name="avatar" className={field} defaultValue={p?.avatar||'/images/avatars/avatar_01.png'}>{Array.from({length:36},(_,i)=>'/images/avatars/avatar_'+String(i+1).padStart(2,'0')+'.png').map((a,i)=><option value={a} key={a}>Avatar {i+1}</option>)}</select></label>
    <label className="text-xs text-slate-300 flex items-center gap-2"><input name="active" type="checkbox" defaultChecked={p?.active??true}/> Disponível</label>
  </div>
}
export function VirtualOpponentsPanel({getIdToken}:{getIdToken:()=>Promise<string|null>}){
  const [roster,setRoster]=useState<Roster|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[adding,setAdding]=useState(false)
  const request=async(body?:Record<string,unknown>)=>{
    setBusy(true);setError('')
    try{
      const token=await getIdToken()
      if(!token)throw new Error('Sessão administrativa expirada.')
      const res=await fetch('/api/admin/seed-bots',{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},cache:'no-store',...(body?{body:JSON.stringify(body)}:{})})
      const data=await res.json()
      if(!res.ok||!data.success)throw new Error(data.error||'Falha na consulta.')
      setRoster({enabled:data.enabled,profiles:data.profiles})
      if(body?.action==='add')setAdding(false)
    }catch(e){setError(e instanceof Error?e.message:'Erro de comunicação.')}finally{setBusy(false)}
  }
  useEffect(()=>{void request()},[]) // Owner token is retrieved for each request.
  const submit=(e:React.FormEvent<HTMLFormElement>,id?:string)=>{
    e.preventDefault();const d=new FormData(e.currentTarget)
    void request({action:id?'update':'add',...(id?{id}:{}),name:d.get('name'),district:d.get('district'),avatar:d.get('avatar'),accuracy:Number(d.get('accuracy')),active:d.get('active')==='on'})
  }
  const button='rounded-xl border border-white/15 bg-white/5 p-2 text-xs font-bold disabled:opacity-50'
  return <section className="rounded-3xl border border-cyan-500/30 bg-slate-900 p-4 sm:p-6 space-y-4">
    <div className="flex flex-wrap justify-between gap-3"><div><h3 className="font-black text-cyan-300 uppercase">Adversários virtuais · gestão privada</h3><p className="text-xs text-slate-400">Só entram no modo livre após 15 s sem adversário humano. Sem impacto na liga, presença ou economia real.</p></div><div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={busy} onClick={()=>void request()}>Atualizar</button>{roster&&<><button type="button" className={button} disabled={busy} onClick={()=>void request({action:'toggle',enabled:!roster.enabled})}>{roster.enabled?'Desligar todos':'Ligar sistema'}</button><button type="button" className={button} disabled={busy} onClick={()=>setAdding(!adding)}>{adding?'Cancelar criação':'Criar perfil'}</button></>}</div></div>
    {error&&<p role="alert" className="text-red-300 text-xs">{error}</p>}
    {roster&&<p className="text-sm text-slate-300">{roster.enabled?'Sistema ativo':'Sistema desligado'} · {roster.profiles.filter(p=>p.active).length}/{roster.profiles.length} disponíveis · {roster.profiles.reduce((sum,p)=>sum+p.matches,0)} duelos iniciados</p>}
    {adding&&<form className="space-y-3" onSubmit={e=>submit(e)}><ProfileFields/><button disabled={busy} className={button}>Criar adversário</button></form>}
    <div className="grid gap-2 sm:grid-cols-2">{roster?.profiles.map(p=><details key={p.id} className="rounded-2xl bg-slate-950/60 p-3 border border-white/10"><summary className="cursor-pointer text-sm font-bold text-white">{p.name} · {p.district} · {p.active?'Ativo':'Inativo'}</summary><div className="text-xs text-slate-400 mt-2">{p.matches} duelos · {p.correct}/{p.answers} certas · {p.xp} XP virtual</div><form className="mt-3 space-y-3" onSubmit={e=>submit(e,p.id)}><ProfileFields p={p}/><div className="flex gap-2"><button className={button} disabled={busy}>Guardar</button><button type="button" className={button+' text-red-300'} disabled={busy} onClick={()=>{if(confirm('Eliminar este adversário virtual?'))void request({action:'remove',id:p.id})}}>Eliminar</button></div></form></details>)}</div>
  </section>
}
