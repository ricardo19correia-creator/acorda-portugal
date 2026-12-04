'use client'

import { ArrowRight } from 'lucide-react'

interface HomeHeroProps {
  onStartGame: (route: string) => void
  isAuthenticated: boolean
}

/** A compact, original four-answer quiz mark instead of another national shield. */
function QuizMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className="h-12 w-12 shrink-0 sm:h-14 sm:w-14">
      <rect x="3" y="3" width="26" height="26" rx="8" fill="#0E322B" stroke="#5EC7A2" strokeOpacity=".55" />
      <rect x="35" y="3" width="26" height="26" rx="8" fill="#EBC675" />
      <path d="m42 16 4 4 8-9" stroke="#17231F" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="3" y="35" width="26" height="26" rx="8" fill="#122A25" stroke="#5EC7A2" strokeOpacity=".35" />
      <rect x="35" y="35" width="26" height="26" rx="8" fill="#34212A" stroke="#E88089" strokeOpacity=".55" />
      <path d="M11 16h10M11 48h10m22 0h10" stroke="#E6F3E9" strokeOpacity=".55" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export function HomeHero({ onStartGame }: HomeHeroProps) {
  return (
    <section
      aria-label="Menu principal"
      className="relative isolate mx-auto w-full max-w-6xl overflow-hidden rounded-[24px] border border-white/10 bg-[#071410]/75 px-4 py-6 shadow-[0_12px_40px_#0005] backdrop-blur-md sm:px-8 sm:py-9 lg:px-11 lg:py-11"
    >
      {/* Restrained lighting uses the Portuguese palette without covering the arena. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-emerald-400/80 via-amber-200/50 to-red-500/80" />
        <div className="absolute -left-20 -top-32 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="absolute -bottom-36 -right-20 h-64 w-64 rounded-full bg-red-500/10 blur-3xl" />
      </div>

      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between md:gap-10">
        <div className="min-w-0 flex-1">
          <div className="mb-4 flex items-center gap-2.5">
            <span aria-hidden="true" className="flex h-1 w-8 shrink-0 overflow-hidden rounded-full">
              <span className="w-2/5 bg-emerald-400" />
              <span className="w-3/5 bg-red-500" />
            </span>
            <span className="text-[9px] font-bold uppercase tracking-[.18em] text-amber-100 sm:text-xs">O desafio de uma nação</span>
          </div>
          <h1 className="font-display text-[clamp(2.35rem,8.5vw,6.1rem)] font-black uppercase leading-[.88] tracking-[-.045em]">
            <span className="block text-white">ACORDA</span>
            <span className="block bg-gradient-to-b from-[#fff1c7] via-[#f2ce82] to-[#bc8a3c] bg-clip-text text-transparent">PORTUGAL</span>
          </h1>
          <p className="mt-3.5 text-[10px] font-bold uppercase tracking-[.23em] text-amber-100 sm:mt-5 sm:text-sm">Desafio Nacional</p>
          <p className="mt-3 max-w-lg text-sm font-medium leading-relaxed text-white/85 sm:text-base">O teu conhecimento. A tua terra. A tua conquista.</p>
          <p className="mt-3 text-[9px] font-medium uppercase tracking-[.14em] text-white/55 sm:text-[10px]">Beta pública · Em desenvolvimento</p>
        </div>

        <button
          type="button"
          onClick={() => onStartGame('/jogar')}
          className="group relative flex min-h-[82px] w-full shrink-0 items-center gap-3 overflow-hidden rounded-2xl border border-[#e7c47b]/40 bg-[#0b211c] px-3.5 py-3.5 text-left shadow-[0_8px_24px_#0004] transition-colors hover:border-amber-200 hover:bg-[#10362b] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-200 active:bg-[#143e32] sm:gap-4 sm:px-4 md:min-h-[110px] md:w-[42%] md:max-w-[350px] md:p-5"
        >
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-emerald-400/10 via-transparent to-amber-200/5" />
          <div className="relative rounded-xl bg-black/15 p-1.5 sm:p-2"><QuizMark /></div>
          <div className="relative min-w-0 flex-1">
            <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[.15em] text-emerald-200/80 sm:text-[10px]">Entra na arena</span>
            <span className="block font-display text-lg font-black uppercase leading-none tracking-tight text-[#f5d992] sm:text-xl">Jogar agora</span>
          </div>
          <ArrowRight aria-hidden="true" className="relative h-5 w-5 shrink-0 text-amber-200 transition-transform motion-safe:group-hover:translate-x-1" />
        </button>
      </div>
    </section>
  )
}
