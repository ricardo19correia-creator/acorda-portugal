'use client'

import React, { Suspense } from 'react'
import { BackgroundFx } from '@/components/background-fx'
import { SiteHeader } from '@/components/site-header'

export default function EventosPage() {
  return (
    <div className="relative min-h-screen bg-transparent flex flex-col">
      <BackgroundFx variant="challenges" />

      <div className="relative z-20 flex-1 flex flex-col">
        <SiteHeader />

        <main className="flex-1 pb-16 sm:pb-24">
          <Suspense
            fallback={
              <div className="w-full max-w-5xl mx-auto px-4 py-16 text-center">
                <div className="h-8 w-8 mx-auto rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
                <p className="mt-4 text-xs text-slate-400 font-bold uppercase tracking-wider">A carregar eventos...</p>
              </div>
            }
          >
            <section className="mx-auto max-w-5xl space-y-5 px-4 py-8">
              <header><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Acorda Portugal</p><h1 className="mt-1 text-3xl font-black text-white">Eventos</h1></header>
              <p className="rounded-2xl border border-white/10 bg-slate-950/70 p-5 text-slate-300">Neste momento não há eventos ativos.</p>
            </section>
          </Suspense>
        </main>
      </div>
    </div>
  )
}
