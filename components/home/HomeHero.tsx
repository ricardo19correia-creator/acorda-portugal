'use client'

interface HomeHeroProps {
  onStartGame: (route: string) => void
  isAuthenticated: boolean
}

export function HomeHero({ onStartGame, isAuthenticated }: HomeHeroProps) {
  return (
    <section aria-label="Menu principal" className="relative isolate w-full max-w-5xl mx-auto overflow-hidden rounded-[2rem] border border-amber-300/25 bg-gradient-to-br from-[#063b27] via-[#101510] to-[#510d1a] px-5 py-12 text-center shadow-2xl sm:py-20">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-300/20 motion-safe:animate-[spin_30s_linear_infinite]">
          <div className="absolute inset-5 rounded-full border border-dashed border-amber-300/30" />
          <div className="absolute inset-12 rounded-full border border-amber-300/20" />
          <div className="absolute inset-x-0 top-1/2 h-px bg-amber-300/20" />
          <div className="absolute inset-y-0 left-1/2 w-px bg-amber-300/20" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20" />
      </div>
      <p className="mb-6 text-[11px] font-bold uppercase tracking-[.28em] text-amber-200">O jogo nacional · Portugal</p>
      <h1 className="font-display text-[clamp(2.5rem,10vw,6rem)] font-black uppercase leading-[.9] tracking-tight text-white">
        <span className="block">Acorda</span>
        <span className="block bg-gradient-to-b from-[#fff4c4] via-[#e5ba60] to-[#a8792d] bg-clip-text text-transparent">Portugal</span>
        <span className="mt-4 block text-xs tracking-[.28em] text-amber-100 sm:text-base">Desafio Nacional</span>
      </h1>
      <p className="mt-6 text-lg font-semibold text-white">Portugal está em jogo.</p>
      <button type="button" onClick={() => onStartGame('/jogar')} className="mt-8 min-h-14 w-full max-w-xs rounded-xl border border-amber-200 bg-gradient-to-b from-[#ffe5a0] to-[#c59235] px-6 py-4 font-display text-lg font-black uppercase tracking-wider text-[#191306] shadow-lg shadow-black/40 transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-200">
        {isAuthenticated ? 'Entrar na arena' : 'Jogar agora'}
      </button>
      <p className="mt-4 text-xs text-white/75">Beta pública · Em desenvolvimento</p>
    </section>
  )
}
