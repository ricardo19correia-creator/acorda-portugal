'use client'
import React,{useState} from 'react'
import { AlertOctagon } from 'lucide-react'
export function EmergenciaView({getIdToken}:{getIdToken:()=>Promise<string|null>}){
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('')
  async function apply(action:string,label:string){if(!confirm('Confirmar: '+label+'?'))return;setBusy(true);setError('');setMessage('')
    try{const token=await getIdToken();if(!token)throw new Error('Sessão expirada.');const res=await fetch('/api/admin/settings',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({emergencyAction:action})});const j=await res.json();if(!res.ok||!j.success)throw new Error(j.error||'Falha na operação.');setMessage(j.message)}catch(e){setError(e instanceof Error?e.message:'Falha.')}finally{setBusy(false)}
  }
  return <section className="space-y-4"><div className="p-5 rounded-2xl border border-red-500/40 bg-red-950/40"><h2 className="text-lg font-black text-red-300 flex items-center gap-2"><AlertOctagon/> Sala de emergência</h2><p className="text-sm text-slate-300 mt-2">Interrompe a criação de novas partidas; não apaga contas nem resultados. Cada operação exige confirmação e fica auditada.</p></div>
  {error&&<p role="alert" className="text-red-300">{error}</p>}{message&&<p role="status" className="text-emerald-300">{message}</p>}
  <div className="grid sm:grid-cols-2 gap-3">{[['KILL_MULTIPLAYER','Pausar matchmaking'],['ENABLE_MAINTENANCE','Pausar novas partidas'],['DISABLE_MAINTENANCE','Retomar novas partidas'],['RESTORE_ALL','Restabelecer todos os serviços de jogo']].map(([key,label])=><button key={key} disabled={busy} onClick={()=>apply(key,label)} className="rounded-xl border border-white/15 bg-slate-900 p-5 text-left font-bold text-white hover:border-amber-400">{label}</button>)}</div></section>
}
