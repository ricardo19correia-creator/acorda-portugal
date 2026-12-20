import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowDown, ArrowLeft, ArrowUpRight, Globe2, MapPin, Radio, ShieldCheck } from 'lucide-react'
import styles from './Studio.module.css'

export const metadata: Metadata = {
  title: 'Inviktus Studios | Jogos e projetos',
  description: 'Descobre o Acorda Portugal — Desafio Nacional, a futura aplicação de notícias e os jogos Acorda Brasil, Espanha e França.',
  alternates: { canonical: 'https://acordaportugal.pt/inviktus-studios' },
}

const international = [
  { id: 'br', country: 'Brasil', code: 'BR', title: 'Acorda Brasil', cover: 'acorda-brasil', color: '#91d89e', place: 'Da Amazónia ao Atlântico', alt: 'Troféu dourado sobre a baía do Rio de Janeiro', description: 'Um quiz sobre um país de muitas vozes: dos povos e paisagens da Amazónia à música, ao futebol e às tradições que mudam de região para região.', themes: ['Regiões', 'Cultura', 'Futebol'] },
  { id: 'es', country: 'Espanha', code: 'ES', title: 'Acorda Espanha', cover: 'acorda-espanha', color: '#f4a16e', place: 'Do sul à costa mediterrânica', alt: 'Troféu dourado entre a arquitetura de Granada e o horizonte espanhol', description: 'Perguntas sobre as comunidades autónomas, da arquitetura de Granada e Barcelona às tradições, à gastronomia e à história de Espanha.', themes: ['História', 'Gastronomia', 'Património'] },
  { id: 'fr', country: 'França', code: 'FR', title: 'Acorda França', cover: 'acorda-franca', color: '#a9bdff', place: 'Para lá de Paris', alt: 'Troféu iluminado junto ao Sena com Paris ao fundo', description: 'Descobrir França pelas suas regiões: Paris e os seus monumentos, a história do país, a gastronomia e os lugares que ficam longe dos roteiros habituais.', themes: ['Regiões', 'Arte', 'Gastronomia'] },
] as const

export default function InviktusStudiosPage() {
  return (
    <main className={styles.studio}>
      <section className={styles.hero} aria-labelledby="estudio-titulo">
        <Image src="/images/inviktus/studio-portal.webp" alt="" fill sizes="100vw" className={styles.heroImage} priority />
        <div className={styles.heroVeil} />
        <div className={styles.heroGrid} aria-hidden="true" />
        <div className={styles.shell}>
          <div className={styles.top}>
            <Link href="/" className={styles.back}><ArrowLeft size={17} aria-hidden="true" /> Voltar ao jogo</Link>
            <span className={styles.topLabel}>ESTÚDIO INDEPENDENTE <span>·</span> PORTUGAL</span>
          </div>
          <div className={styles.heroCopy}>
            <span className={styles.kicker}><i aria-hidden="true" /> O estúdio por trás do Desafio Nacional</span>
            <h1 id="estudio-titulo">INVIKTUS <span>STUDIOS</span></h1>
            <p>Jogos que dão vontade de conhecer melhor um país. E um projeto de notícias para ouvir quem lá vive.</p>
            <a href="#projetos" className={styles.primary}>Explorar projetos <ArrowDown size={17} aria-hidden="true" /></a>
          </div>
          <div className={styles.heroBottom} aria-hidden="true"><span>INVIKTUS / MONTRA DO ESTÚDIO</span><span>01 — 05</span></div>
        </div>
      </section>

      <div id="projetos" className={styles.shell}>
        <section className={styles.section} aria-labelledby="jogo-portugal">
          <div className={styles.sectionHeader}>
            <span className={styles.number}>01 / PORTUGAL</span>
            <h2 id="jogo-portugal">O jogo que já podes jogar.</h2>
          </div>
          <article className={styles.feature}>
            <div className={styles.featureArt}>
              <Image src="/images/hero-portugal.jpg" alt="Paisagem de Portugal que introduz o Desafio Nacional" fill sizes="(max-width: 760px) 100vw, 55vw" className={styles.asset} />
              <div className={styles.mediaCaption} aria-hidden="true">PORTUGAL <span>PT</span></div>
            </div>
            <div className={styles.featureCopy}>
              <span className={styles.statusLive}>Disponível no site</span>
              <h3>Acorda Portugal <small>Desafio Nacional</small></h3>
              <p>Um quiz para descobrires Portugal e pores à prova o que sabes sobre o país. Joga a solo ou desafia outro jogador num duelo. Escolhe categorias como história, geografia, cultura ou desporto e representa o teu distrito no ranking.</p>
              <ul className={styles.tags} aria-label="Modos e temas"><li>Quiz a solo</li><li>Duelos 1 contra 1</li><li>Rankings por distrito</li></ul>
              <Link href="/jogar" className={styles.primary}>Jogar agora <ArrowUpRight size={17} aria-hidden="true" /></Link>
            </div>
          </article>
        </section>

        <section className={styles.section} aria-labelledby="internacional">
          <div className={styles.sectionHeader}>
            <span className={styles.number}>02 / DESAFIO NACIONAL</span>
            <h2 id="internacional">O mesmo desafio. Três novos países.</h2>
            <p>Três jogos em desenvolvimento, cada um com perguntas, referências e uma identidade visual próprias. Ainda não estão disponíveis para jogar.</p>
          </div>
          <div className={styles.international}>
            {international.map((p) => (
              <article key={p.id} className={styles.edition} data-market={p.id}>
                <div className={styles.art}>
                  <Image src={'/images/inviktus/'+p.cover+'.webp'} alt={p.alt} fill sizes="(max-width: 620px) 100vw, (max-width: 1000px) 50vw, 33vw" className={styles.asset} />
                  <div className={styles.artShade} />
                  <div className={styles.artTop}><span>{p.code} / {p.country}</span><span className={styles.status}>Em desenvolvimento</span></div>
                  <div className={styles.coverTitle}><h3>{p.title}</h3><span>Desafio Nacional</span></div>
                </div>
                <div className={styles.editionCopy}>
                  <span className={styles.place} style={{color:p.color}}>{p.place}</span>
                  <p>{p.description}</p>
                  <ul className={styles.tags} aria-label={'Temas de '+p.title}>{p.themes.map(t=><li key={t}>{t}</li>)}</ul>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.section} aria-labelledby="noticias">
          <div className={styles.sectionHeader}>
            <span className={styles.number}>03 / UM PROJETO SEPARADO</span>
            <h2 id="noticias">Acorda Portugal — Notícias</h2>
          </div>
          <article className={styles.news}>
            <div className={styles.newsArt}><Image src="/images/inviktus/acorda-portugal-noticias.webp" alt="Microfone de reportagem com uma cidade portuguesa ao amanhecer" fill sizes="(max-width: 760px) 100vw, 48vw" className={styles.asset} /></div>
            <div className={styles.newsCopy}>
              <span className={styles.status}>Em desenvolvimento</span>
              <h3>Notícias de Portugal, com espaço para quem está no terreno.</h3>
              <p>Uma aplicação de notícias independente do quiz. A ideia é acompanhar a atualidade nacional e local, juntar reportagens de proximidade e abrir espaço para os cidadãos mostrarem o que se passa nas suas terras.</p>
              <ul className={styles.newsList}>
                <li><Radio aria-hidden="true" /><div><strong>Atualidade e reportagens</strong><span>Notícias nacionais e locais num só sítio, com contexto para perceber o que aconteceu.</span></div></li>
                <li><MapPin aria-hidden="true" /><div><strong>Participação dos cidadãos</strong><span>Enviar um relato ou assinalar um problema local, desde assuntos de bairro a temas de interesse público.</span></div></li>
                <li><ShieldCheck aria-hidden="true" /><div><strong>Verificação editorial</strong><span>Separar informação confirmada de relatos por verificar e identificar a origem das contribuições.</span></div></li>
              </ul>
            </div>
          </article>
        </section>

        <footer className={styles.end}><span>INVIKTUS STUDIOS</span><Link href="/"><Globe2 size={16} aria-hidden="true" /> Voltar ao Acorda Portugal</Link></footer>
      </div>
    </main>
  )
}
