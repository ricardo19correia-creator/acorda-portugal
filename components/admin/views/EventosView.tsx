'use client'
import React,{useEffect,useState,useCallback} from 'react'
import { Trophy,RefreshCw,ShieldCheck,CalendarDays,Pause,Play } from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { COROA_EVENT_ID } from '@/lib/events-service'

export function EventosView(){
  const {user}=useAuth()
  const [data,setData]=useState<any>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const load=useCallback(async()=>{try{const token=await user?.getIdToken();if(!token)throw new Error('Sessão expirada.');const res=await fetch('/api/admin/events?eventId='+COROA_EVENT_ID,{headers:{Authorization:'Bearer '+token},cache:'no-store'});const j=await res.json();if(!res.ok||!j.success)throw new Error(j.error||'Erro na consulta.');setData(j);setError('')}catch(e){setError(e instanceof Error?e.message:'Erro de comunicação.')}},[user])
  useEffect(()=>{void load();const t=setInterval(()=>{if(!document.hidden)void load()},15000);return()=>clearInterval(t)},[load])
  async function act(action:string,config?:any){if(!confirm(action==='update_config'?(config.registrationPaused?'Pausar novas participações?':'Retomar novas participações?'):'Sincronizar o evento sem apagar dados?'))return;setBusy(true);setError('');setNotice('')
    try{const t=await user?.getIdToken();if(!t)throw new Error('Sessão expirada.');const res=await fetch('/api/admin/events',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({action,eventId:COROA_EVENT_ID,config})});const j=await res.json();if(!res.ok||!j.success)throw new Error(j.error||'Erro na operação.');setNotice(j.message);await load()}catch(e){setError(e instanceof Error?e.message:'Erro de comunicação.')}finally{setBusy(false)}
  }
  const ev=data?.currentEvent,metrics=data?.closureMetrics
  return <section className="space-y-4">
    <div className="rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-950/60 to-slate-950 p-6">
      <div className="text-xs text-amber-300 font-black tracking-widest flex gap-2"><Trophy size={18}/> EVENTO OFICIAL</div>
      <h2 className="text-2xl font-black text-white mt-2">{ev?.title||'Coroa de Portugal'}</h2><p className="text-sm text-slate-300 mt-2">{ev?.subtitle||'Gestão do evento ativo'}</p>
      <div className="flex flex-wrap gap-2 mt-4">
        <button disabled={busy} onClick={()=>load()} className="rounded-xl border border-white/15 p-3 text-xs flex items-center gap-2"><RefreshCw size={16}/> Atualizar</button>
        {ev&&<button disabled={busy||metrics?.rewardsDistributed||data.status==='ended'} onClick={()=>act('update_config',{registrationPaused:ev.registrationPaused!==true})} className="rounded-xl bg-amber-400 text-slate-950 font-black p-3 text-xs flex items-center gap-2">{ev.registrationPaused===true?<Play size={16}/>:<Pause size={16}/>} {ev.registrationPaused===true?'Retomar partidas':'Pausar novas partidas'}</button>}
        <button disabled={busy} onClick={()=>act('seed_event')} className="rounded-xl border border-white/15 p-3 text-xs flex items-center gap-2"><ShieldCheck size={16}/> Sincronizar sem apagar</button>
      </div>
    </div>
    {error&&<p role="alert" className="text-red-300 bg-red-950 p-3 rounded-xl">{error}</p>}{notice&&<p role="status" className="text-emerald-300 bg-emerald-950 p-3 rounded-xl">{notice}</p>}
    {!ev?<p className="text-slate-400 text-sm">A consultar dados reais…</p>:<>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[['Estado',ev.registrationPaused===true?'Pausado':data.statusLabel],['Participantes',data.participantsCount],['Partidas registadas',metrics?.totalMatches],['Tentativas diárias',ev.dailyMatchLimit??ev.rules?.maxDailyMatches],['Prémios pagos',metrics?.awardedCount],['Acordas atribuídas',metrics?.totalAcordasAwarded]].map(([label,v])=><div key={label} className="rounded-2xl bg-slate-900 p-4 border border-white/10"><span className="text-xs text-slate-400">{label}</span><b className="block mt-2 text-lg text-amber-200">{v??'—'}</b></div>)}</div>
      <div className="rounded-xl bg-slate-900 p-4 border border-white/10 text-xs text-slate-300"><CalendarDays size={16} className="inline mr-2"/>{new Date(ev.startAt||ev.startDate).toLocaleString('pt-PT',{timeZone:'Europe/Lisbon'})} — {new Date(ev.endAt||ev.endDate).toLocaleString('pt-PT',{timeZone:'Europe/Lisbon'})}. Pausar impede novas partidas; não altera resultados, prémios nem a data de encerramento.</div>
      <div className="rounded-2xl bg-slate-900 border border-white/10 p-4"><h3 className="font-black text-white mb-3">Classificação ao vivo</h3>{data.ranking?.length?data.ranking.map((p:any,i:number)=><div key={p.userId||i} className="border-b border-white/10 py-3 flex justify-between gap-2 text-sm"><span>{i+1}. {p.displayName} · {p.district||p.distrito}</span><b className="text-amber-300">{Number(p.eventPoints||p.points||0).toLocaleString('pt-PT')} pts</b></div>):<p className="text-slate-400 text-sm">Nenhum participante registado.</p>}</div>
    </>}
  </section>
}
