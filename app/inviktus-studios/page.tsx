import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, Gamepad2, Globe2, Newspaper } from 'lucide-react'

export const metadata: Metadata = {
  title: 'Inviktus Studios | Projetos',
  description: 'O Desafio Nacional e os próximos projetos da Inviktus Studios.',
  alternates: { canonical: 'https://acordaportugal.pt/inviktus-studios' },
}

const international = [
  { title: 'Desafio Brasil', country: 'Brasil', flag: '🇧🇷', description: 'Um quiz sobre as regiões, as histórias e a cultura do Brasil.' },
  { title: 'Desafio Espanha', country: 'Espanha', flag: '🇪🇸', description: 'Uma edição dedicada à diversidade, à história e à cultura de Espanha.' },
  { title: 'Desafio França', country: 'França', flag: '🇫🇷', description: 'Uma edição sobre a história, a gastronomia e as regiões de França.' },
] as const

export default function InviktusStudiosPage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#080b11] px-4 pb-20 pt-6 text-slate-100 sm:px-8 sm:pt-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-[radial-gradient(ellipse_at_top,rgba(234,179,8,.16),transparent_65%)]" />
      <div className="relative mx-auto max-w-6xl">
        <Link href="/" className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-200 hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-amber-300">
          <ArrowLeft size={17} aria-hidden="true" /> Voltar ao jogo
        </Link>
        <header className="max-w-3xl py-10 sm:py-14">
          <p className="mb-3 text-xs font-bold uppercase tracking-[.25em] text-amber-300">O estúdio por trás do jogo</p>
          <h1 className="text-4xl font-black uppercase tracking-tight text-white sm:text-6xl">Inviktus Studios</h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
            O que já podes jogar e o que estamos a preparar para chegar mais longe.
          </p>
        </header>

        <section aria-label="Projetos de Portugal" className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <article className="relative isolate overflow-hidden rounded-3xl border border-amber-200/30 bg-slate-950 p-6 sm:p-8">
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-cover bg-center opacity-25" style={{ backgroundImage: "url('/images/hero-portugal.jpg')" }} />
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950 via-slate-950/85 to-slate-950/45" />
            <span className="inline-flex rounded-full border border-emerald-300/30 bg-emerald-950 px-3 py-1 text-xs font-semibold text-emerald-200">Disponível no site</span>
            <Gamepad2 className="mb-3 mt-6 text-amber-300" size={27} aria-hidden="true" />
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Acorda Portugal — Desafio Nacional</h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-200">O quiz sobre Portugal com duelos, desafios e rankings por distrito.</p>
            <Link href="/jogar" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-300 px-4 font-bold text-slate-950 hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300">
              Jogar agora <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </article>
          <article className="rounded-3xl border border-sky-200/20 bg-slate-900 p-6 sm:p-8">
            <span className="inline-flex rounded-full border border-sky-300/30 bg-sky-950 px-3 py-1 text-xs font-semibold text-sky-200">Em desenvolvimento</span>
            <Newspaper className="mb-3 mt-6 text-sky-300" size={27} aria-hidden="true" />
            <h2 className="text-2xl font-bold tracking-tight text-white">Acorda Portugal — Notícias</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">Uma aplicação separada do jogo, dedicada a notícias e reportagens com participação dos cidadãos.</p>
          </article>
        </section>

        <section aria-labelledby="estudio-internacional" className="mt-12">
          <div className="mb-5 flex items-center gap-3">
            <Globe2 size={21} className="text-amber-300" aria-hidden="true" />
            <h2 id="estudio-internacional" className="text-xl font-bold text-white sm:text-2xl">Desafios internacionais</h2>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {international.map((project) => (
              <li key={project.title} className="rounded-2xl border border-white/15 bg-slate-900 p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-3xl" aria-label={project.country} role="img">{project.flag}</span>
                  <span className="rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-slate-200">Em desenvolvimento</span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-white">{project.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{project.description}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  )
}
