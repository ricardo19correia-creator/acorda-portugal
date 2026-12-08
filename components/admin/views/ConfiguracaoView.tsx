'use client'
import React,{useEffect,useState} from 'react'
import { ShieldAlert,RefreshCw,Save } from 'lucide-react'
export function ConfiguracaoView({getIdToken}:{getIdToken:()=>Promise<string|null>}){
  const [settings,setSettings]=useState<any>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('')
  async function request(body?:any){setBusy(true);setError('');setMessage('')
    try{const t=await getIdToken();if(!t)throw new Error('Sessão expirada.');const res=await fetch('/api/admin/settings',{method:body?'POST':'GET',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},cache:'no-store',...(body?{body:JSON.stringify(body)}:{})});const j=await res.json();if(!res.ok||!j.success)throw new Error(j.error||'Erro de comunicação.');setSettings(j.settings);setMessage(j.message||'')}
    catch(e){setError(e instanceof Error?e.message:'Erro de comunicação.')}finally{setBusy(false)}
  }
  useEffect(()=>{void request()},[])
  return <section className="space-y-4"><div className="rounded-2xl border border-amber-500/30 bg-slate-900 p-5"><h2 className="text-xl font-black text-white flex items-center gap-2"><ShieldAlert className="text-amber-300"/> Controlo operacional</h2><p className="text-xs text-slate-400 mt-2">Controla o acesso a novas partidas e o matchmaking. Partidas em curso podem terminar. Bots artificiais continuam desativados permanentemente.</p></div>
  {error&&<p role="alert" className="p-3 bg-red-950 text-red-200 rounded-xl">{error}</p>}{message&&<p role="status" className="p-3 bg-emerald-950 text-emerald-200 rounded-xl">{message}</p>}
  {settings&&<div className="rounded-2xl border border-white/10 bg-slate-900 p-4 space-y-4">{[['maintenanceMode','Pausar novas partidas'],['multiplayerEnabled','Multiplayer ativo'],['duelsEnabled','Duelos ativos'],['matchmakingEnabled','Matchmaking ativo']].map(([key,label])=><label key={key} className="flex justify-between gap-2 text-sm text-white bg-white/5 p-3 rounded-xl"><span>{label}</span><input type="checkbox" checked={settings[key]} onChange={e=>setSettings({...settings,[key]:e.target.checked})}/></label>)}
  <label className="block text-xs text-slate-300">Mensagem pública durante a pausa<textarea value={settings.maintenanceMessage} onChange={e=>setSettings({...settings,maintenanceMessage:e.target.value})} maxLength={500} className="block w-full mt-2 p-3 rounded-xl bg-slate-950 border border-white/15 text-white"/></label>
  <button disabled={busy} onClick={()=>{if(confirm('Aplicar estas configurações aos novos jogos?'))void request({settings})}} className="bg-emerald-500 text-slate-950 rounded-xl p-3 font-black text-sm flex items-center gap-2"><Save size={16}/> Aplicar</button></div>}
  <button disabled={busy} onClick={()=>request()} className="p-3 rounded-xl border border-white/10 text-xs flex items-center gap-2"><RefreshCw size={16}/> Consultar estado atual</button></section>
}
