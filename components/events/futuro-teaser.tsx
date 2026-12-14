'use client'
import React from 'react'
import { useAuth } from '@/components/auth-provider'
import Link from 'next/link'

export function FuturoTeaser(){
  const {user}=useAuth()
  return <section aria-label="FUTURO, novo modo permanente em construção" className="relative isolate overflow-hidden rounded-3xl border border-cyan-400/30 bg-[#071322] p-5 sm:p-8 text-white shadow-[0_0_40px_rgba(34,211,238,.12)]">
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10" style={{background:'radial-gradient(ellipse at 85% 50%, #124b63 0%, transparent 53%), linear-gradient(120deg,#080d19,#111f36)'}}/>
    <div aria-hidden className="pointer-events-none absolute -right-10 -top-20 h-80 w-80 opacity-60 -z-10 rounded-full border border-cyan-300/30 shadow-[inset_0_0_60px_#0e7490,0_0_60px_#155e75]"><div className="absolute inset-8 rounded-full border border-cyan-300/40"/><div className="absolute inset-16 rounded-full border border-cyan-300/40"/><div className="absolute inset-24 rounded-full bg-cyan-300/20 blur-xl"/><div className="absolute left-1/2 top-1/2 w-1/2 h-px bg-cyan-300 origin-left animate-spin" style={{animationDuration:'8s'}}/></div>
    <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em]"><span className="rounded-full border border-cyan-300/40 bg-cyan-900/50 px-3 py-1 text-cyan-100">Em construção</span><span className="text-slate-400">Modo permanente · Em desenvolvimento</span></div>
    <p className="mt-5 text-xs tracking-[.35em] uppercase text-cyan-300">Acorda Portugal apresenta</p>
    <h2 className="mt-1 text-5xl sm:text-7xl font-black tracking-[.04em] text-white">FUTURO<span className="text-cyan-300">.</span></h2>
    <p className="mt-3 text-lg font-bold">O futuro ainda não foi escrito.</p>
    <p className="mt-2 max-w-lg text-sm text-slate-300">Economia, futebol, ciência e tecnologia. Competições recorrentes de previsão, inteligência humana contra inteligência artificial. Terás capacidade para antecipar o que ainda não aconteceu?</p>
    <div className="mt-5 flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-wider text-cyan-100">{['Desafios semanais e mensais','Previsões verificáveis','Humanidade vs IA'].map(x=><span key={x} className="rounded-full border border-cyan-400/20 px-3 py-2">{x}</span>)}</div>
    <div className="mt-6 border-t border-cyan-300/15 pt-4 flex flex-wrap items-center justify-between gap-3"><span className="text-xs font-bold tracking-widest uppercase text-cyan-200">Em desenvolvimento · Sem data de estreia</span><span className="text-xs text-slate-400">Participação ainda indisponível</span></div>
    {user?.email?.toLowerCase()==='ricardo19correia@gmail.com'&&<Link href="/eventos/futuro" className="mt-4 inline-block text-xs text-cyan-200 underline">Pré-visualização privada do fundador</Link>}
  </section>
}
