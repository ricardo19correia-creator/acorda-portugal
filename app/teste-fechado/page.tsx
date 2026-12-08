import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, CalendarDays, Download, MailCheck, ShieldCheck, Smartphone } from 'lucide-react'
import { Signup } from './Signup'
import styles from './closed-test.module.css'

const title = 'Teste fechado Android — Acorda Portugal | Desafio Nacional'
const description = 'Faz parte da equipa que vai levar o Desafio Nacional à Google Play. Inscreve-te para testar o jogo no teu Android.'
export const metadata: Metadata = {
  title, description,
  alternates: { canonical: 'https://acordaportugal.pt/teste-fechado' },
  openGraph: { type: 'website', locale: 'pt_PT', url: 'https://acordaportugal.pt/teste-fechado', siteName: 'Acorda Portugal — Desafio Nacional', title, description, images: [{ url: '/images/lobby-arena-landscape.webp', alt: 'Arena oficial do Acorda Portugal — Desafio Nacional' }] },
  twitter: { card: 'summary_large_image', title, description, images: ['/images/lobby-arena-landscape.webp'] },
}

const steps = [
  { icon: MailCheck, number: '01', title: 'Inscreve-te', description: 'Regista o email da conta Google que usas no teu Android. O pedido fica na nossa lista privada.' },
  { icon: Download, number: '02', title: 'Aceita o convite', description: 'Quando receberes o link oficial, adere ao teste fechado e instala o jogo pela Google Play.' },
  { icon: CalendarDays, number: '03', title: 'Joga e dá feedback', description: 'Mantém-te inscrito no teste durante pelo menos 14 dias consecutivos, joga e ajuda-nos a melhorar.' },
]

export default function ClosedTestPage() {
  return (
    <main className={styles.page}>
      <div className={styles.heroBackdrop} aria-hidden="true" />
      <header className={styles.masthead}>
        <Link href="/" className={styles.brand} aria-label="Acorda Portugal — Página inicial">
          {/* Official transparent brand artwork, not a recreated logo. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/closed-test-logo.webp" alt="" width={54} height={54} />
          <span><strong>ACORDA PORTUGAL</strong><small>DESAFIO NACIONAL</small></span>
        </Link>
        <Link href="/" className={styles.back}><ArrowLeft size={16} aria-hidden="true" /> <span>Voltar ao jogo</span></Link>
      </header>
      <div className={styles.body}>
        <section className={styles.hero}>
          <div className={styles.story}>
            <div className={styles.campaign}><span className={styles.flagLine} /> <span>CHAMADA AOS PRIMEIROS JOGADORES</span></div>
            <div className={styles.arena} aria-hidden="true">
              <div className={styles.arenaShade} />
              <span className={styles.arenaLabel}><span /> ARENA OFICIAL <span className={styles.arenaDivider}>/</span> PORTUGAL</span>
              <div className={styles.cornerTL} /><div className={styles.cornerBR} />
            </div>
            <h1>O desafio<br />começa <em>contigo.</em></h1>
            <p className={styles.lead}>O jogo que celebra Portugal está a preparar a sua chegada à Google Play. Junta-te aos primeiros testadores e ajuda-nos a aperfeiçoar o Desafio Nacional.</p>
            <div className={styles.requirements}>
              <span><Smartphone size={18} /> Android</span><span><CalendarDays size={18} /> 14 dias</span><span><ShieldCheck size={18} /> Acesso gratuito</span>
            </div>
            <a href="#inscricao" className={styles.mobileCta}>Fazer a minha inscrição <ArrowUpRight size={18} /></a>
          </div>
          <Signup />
        </section>

        <section className={styles.process} aria-labelledby="how-title">
          <div className={styles.processHeading}><span className={styles.eyebrow}>DA INSCRIÇÃO À ARENA</span><h2 id="how-title">Três passos. Um desafio.</h2></div>
          <div className={styles.steps}>
            {steps.map(({ icon: Icon, number, title, description }) => (
              <article className={styles.step} key={number}>
                <div className={styles.stepTop}><Icon size={24} aria-hidden="true" /><span>{number}</span></div>
                <h3>{title}</h3><p>{description}</p>
              </article>
            ))}
          </div>
          <p className={styles.notice}><ShieldCheck size={19} aria-hidden="true" /> <span><strong>O teste fechado é gerido pela Google Play.</strong> Esta página recolhe inscrições. Só depois de aceitares o convite oficial é que passas a integrar o teste. A disponibilidade depende da aprovação do teste pela Google Play.</span></p>
        </section>
      </div>
      <footer className={styles.footer}><span>ACORDA PORTUGAL · DESAFIO NACIONAL</span><Link href="/privacidade">Privacidade</Link><Link href="/beta">Beta público <ArrowUpRight size={13} /></Link></footer>
    </main>
  )
}
