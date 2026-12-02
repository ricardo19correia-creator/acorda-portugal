'use client'

import { Swords, Zap, Trophy, ChevronRight } from 'lucide-react'

const paths = [
  { title: 'Jogar', description: 'Escolhe o teu modo e conquista novos níveis.', route: '/jogar', icon: Swords, style: 'from-[#075638] to-[#09291e]', accent: 'text-emerald-200' },
  { title: 'Multiplayer', description: 'Desafia outro jogador em tempo real.', route: '/jogar/duelo', icon: Zap, style: 'from-[#7b1729] to-[#2b0d16]', accent: 'text-rose-200' },
  { title: 'Rankings', description: 'Representa o teu distrito e sobe ao topo.', route: '/rankings', icon: Trophy, style: 'from-[#61471b] to-[#241b0c]', accent: 'text-amber-200' },
]

export function ThreeChallengePaths({ onStartGame }: { onStartGame: (route: string) => void }) {
  return (
    <section aria-label="Escolhe o teu desafio" className="w-full max-w-5xl mx-auto py-6">
      <h2 className="mb-4 text-xs font-bold uppercase tracking-[.22em] text-amber-200">Escolhe o teu desafio</h2>
      <div className="grid gap-3 md:grid-cols-3">
        {paths.map(({ title, description, route, icon: Icon, style, accent }) => (
          <button key={route} type="button" onClick={() => onStartGame(route)} className={`relative flex min-h-28 w-full items-center gap-4 overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br ${style} p-4 text-left shadow-lg transition-transform active:scale-[.98] focus-visible:outline-2 focus-visible:outline-amber-200`}>
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/25 ${accent}`}><Icon aria-hidden="true" size={26} /></span>
            <span className="flex-1"><span className="block font-display text-xl font-black uppercase text-white">{title}</span><span className="mt-1 block text-sm text-white/80">{description}</span></span>
            <ChevronRight aria-hidden="true" className={accent} size={20} />
          </button>
        ))}
      </div>
    </section>
  )
}
