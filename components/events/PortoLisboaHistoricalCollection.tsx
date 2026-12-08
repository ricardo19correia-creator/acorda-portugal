'use client'
import React from 'react'
import Link from 'next/link'
import { Crown, ArrowRight } from 'lucide-react'

export function PortoLisboaHistoricalCollection({profile, className}: {profile?: any; className?: string}) {
  const prizes: any[] = Array.isArray(profile?.historical_conquests) ? profile.historical_conquests.filter((c:any)=>c?.rewardName && c.placement>=1 && c.placement<=3) : []
  for (const [id, reward] of Object.entries(profile?.event_rewards || {}) as [string, any][]) {
    const placement = reward.placement || reward.position
    if (placement >= 1 && placement <= 3 && !prizes.some(p => p.eventId === id || (reward.rewardId && p.rewardId === reward.rewardId))) {
      prizes.push({eventId:id, rewardId:reward.rewardId, placement, eventName:id.includes('coroa')?'Coroa de Portugal':'Evento histórico', rewardName:reward.trophyName || reward.title || 'Troféu oficial', title:reward.title, acordas:reward.amount || reward.acordas})
    }
  }
  return <section className={'rounded-3xl border border-amber-500/30 bg-slate-950/85 p-5 space-y-4 '+(className || '')}>
    <div><p className="text-xs font-black uppercase tracking-widest text-amber-300">Coleção histórica</p><h3 className="text-xl font-black text-white">Troféus conquistados</h3></div>
    {prizes.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{prizes.map((prize:any)=><article key={prize.rewardId || prize.eventId+':'+prize.placement} className="rounded-2xl border border-amber-400/25 bg-gradient-to-br from-amber-950/40 to-slate-900 p-4 text-center">
      <Crown size={48} className={'mx-auto mb-2 '+(prize.placement===1?'text-amber-300':prize.placement===2?'text-slate-300':'text-amber-700')}/>
      <p className="text-xs font-black text-amber-300">{prize.placement}.º lugar · {prize.eventName}</p><p className="font-bold text-white mt-2">{prize.rewardName}</p>
      <p className="text-xs text-slate-300 mt-1">{prize.title} · {Number(prize.acordas || 0).toLocaleString('pt-PT')} Acordas</p>
    </article>)}</div> : <p className="text-sm text-slate-300">Ainda não ganhaste um troféu oficial. Conquista o teu lugar no pódio da Coroa de Portugal.</p>}
    <Link href="/eventos" className="inline-flex items-center gap-2 rounded-xl bg-amber-400 text-slate-950 px-4 py-2 text-sm font-bold">Ver competição <ArrowRight size={16}/></Link>
  </section>
}
