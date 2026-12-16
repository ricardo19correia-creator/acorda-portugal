'use client'

import { useOnlineAiRivals } from '@/hooks/use-online-ai-rivals'

export function OnlineAiRivals() {
  const roster=useOnlineAiRivals()
  if(!roster)return null
  return <section aria-labelledby="ai-online-title" className="mt-5 rounded-2xl border border-white/10 bg-slate-950/85 px-4 py-4 text-slate-100">
    <h2 id="ai-online-title" className="text-lg font-bold">Rivais IA online ({roster.length})</h2>
    <p className="mb-3 text-sm text-slate-400">Não contam para o total de jogadores humanos.</p>
    {roster.length===0 ? <p className="text-sm text-slate-300">Nenhum rival IA online neste momento.</p>
      : <ul className="grid gap-2 sm:grid-cols-2">{roster.map(r=><li key={r.name+'|'+r.district}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2">
        <span>{r.name} <span className="text-sm text-slate-400">· {r.district}</span></span>
        <span className={r.status==='playing'?'text-xs font-semibold text-amber-300':'text-xs font-semibold text-emerald-300'}>
          {r.status==='playing'?'Em duelo':'Disponível'}
        </span>
      </li>)}</ul>}
  </section>
}
