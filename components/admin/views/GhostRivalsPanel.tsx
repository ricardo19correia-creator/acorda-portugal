'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { PORTUGUESE_DISTRICTS } from '@/lib/competition-core'

type State = 'active' | 'paused' | 'retired'
type Rival = { economy?: {xp:number;acordas:number;items:string[]}; identity: { uid: string; displayName: string; district: string }; state: State; skill: string; availability: 'available'|'offline'|'playing' }
const presenceLabel={available:'Disponível',offline:'Offline',playing:'Em duelo'} as const
const stateLabel: Record<State, string> = { active: 'Ativo', paused: 'Em pausa', retired: 'Retirado' }

export function GhostRivalsPanel({ getIdToken }: { getIdToken: () => Promise<string | null> }) {
  const [rivals, setRivals] = useState<Rival[] | null>(null)
  const [live,setLive] = useState(false)
  const [name, setName] = useState('')
  const [district, setDistrict] = useState('Vila Real')
  const [skill, setSkill] = useState('normal')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const read = useCallback(async (body?: Record<string, string>) => {
    const token = await getIdToken()
    if (!token) throw new Error('Sessão administrativa expirada.')
    const response = await fetch('/api/admin/ghost-rivals', {
      method: body ? 'POST' : 'GET', cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    if (response.status === 404 && !body) return null
    const data = await response.json()
    if (!response.ok || !Array.isArray(data.rivals)) throw new Error(data.error || 'Não foi possível consultar os rivais.')
    return { rivals:data.rivals as Rival[], live:data.live===true }
  }, [getIdToken])

  useEffect(() => {
    if(busy)return
    let mounted=true
    const refresh=async()=>{
      try{const result=await read();if(mounted){setRivals(result?.rivals??null);setLive(result?.live??false)}}
      catch{/* Keep the last confirmed state on a transient error. */}
    }
    void refresh()
    const timer=setInterval(()=>void refresh(),20_000)
    return ()=>{mounted=false;clearInterval(timer)}
  }, [read,busy])

  async function change(body: Record<string, string>) {
    setBusy(true); setError('')
    try {
      const result=await read(body);setRivals(result?.rivals??null);setLive(result?.live??false)
      if (body.action === 'create') setName('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro no piloto.')
    } finally { setBusy(false) }
  }
  function create(e: FormEvent) {
    e.preventDefault()
    if (!busy) void change({ action: 'create', name, district, skill })
  }
  if (!rivals) return null
  return (
    <section className="space-y-3 rounded-2xl border border-white/10 bg-slate-900 p-4 text-slate-100">
      <h2 className="text-lg font-bold">Jogadores fantasma <span className="text-sm text-amber-400">{live?'Controlos privados':'Piloto privado'}</span></h2>
      <p className="text-sm text-slate-400">Pausar trava novos duelos. Retirar também oculta o rival da Liga, sem apagar partidas ou prémios anteriores.</p>
      {live&&<div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={()=>void change({action:'setAll',state:'paused'})}>Pausar todos</button>
        <button type="button" disabled={busy} onClick={()=>void change({action:'setAll',state:'retired'})}>Retirar todos</button>
      </div>}
      {!live&&<form onSubmit={create} className="flex flex-wrap gap-2">
        <input aria-label="Nome do rival" minLength={3} maxLength={32} required value={name} onChange={e=>setName(e.target.value)}
          placeholder="Nome do rival" className="rounded border border-white/20 bg-slate-950 px-2 py-1"/>
        <select aria-label="Distrito" value={district} onChange={e=>setDistrict(e.target.value)} className="rounded bg-slate-950 px-2">
          {PORTUGUESE_DISTRICTS.map(d=><option key={d}>{d}</option>)}
        </select>
        <select aria-label="Dificuldade" value={skill} onChange={e=>setSkill(e.target.value)} className="rounded bg-slate-950 px-2">
          <option value="easy">Fácil</option><option value="normal">Normal</option><option value="hard">Difícil</option>
        </select>
        <button disabled={busy} className="rounded bg-emerald-500 px-3 py-1 text-slate-950">Criar em pausa</button>
      </form>}
      {!live&&rivals.length<12 && <button type="button" disabled={busy} onClick={()=>void change({action:'seedRoster'})}
        className="rounded border border-white/20 px-2 py-1">Completar grupo de 12 em pausa</button>}
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {rivals.length===0 && <p className="text-sm text-slate-400">Ainda não há rivais nesta versão.</p>}
      <ul className="space-y-2">
        {rivals.map(rival=><li key={rival.identity.uid} className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-2">
          <span className="mr-auto">{rival.identity.displayName} · {rival.identity.district} · {stateLabel[rival.state]} · {presenceLabel[rival.availability]}{rival.economy&&<small className="block text-slate-400">{rival.economy.xp} XP · {rival.economy.acordas} acordas · {rival.economy.items.length} itens</small>}</span>
          {([{state:'active',label:'Ativar'},{state:'paused',label:'Pausar'},{state:'retired',label:'Retirar'}] as const)
            .filter(next=>next.state!==rival.state).map(next=><button type="button" key={next.state} disabled={busy}
              aria-label={next.label+' '+rival.identity.displayName} className="rounded border border-white/20 px-2 py-1"
              onClick={()=>void change({action:'setState',uid:rival.identity.uid,state:next.state})}>{next.label}</button>)}
        </li>)}
      </ul>
    </section>
  )
}
