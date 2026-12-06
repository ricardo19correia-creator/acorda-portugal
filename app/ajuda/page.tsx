'use client'

import React, { useState, useEffect, useMemo, useRef } from 'react'
import Link from 'next/link'
import {
  Search, X, HelpCircle, Gamepad2, Trophy, Coins, User, ShoppingBag,
  Wrench, ChevronRight, Plus, Minus, MessageSquare, AlertCircle,
  CheckCircle2, Send, Loader2, Mail, Laptop, ShieldCheck, ArrowUpRight,
} from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { SiteHeader } from '@/components/site-header'
import { UserAvatar } from '@/components/user-avatar'
import { DEFAULT_AVATAR } from '@/lib/avatars'
import { MusicControl } from '@/context/AudioContext'
import styles from './Ajuda.module.css'

export type HelpCategoryKey =
  | 'todos'
  | 'jogar'
  | 'rankings'
  | 'moedas'
  | 'conta'
  | 'loja'
  | 'suporte'

interface HelpCategory {
  key: HelpCategoryKey
  name: string
  description: string
  icon: React.ComponentType<{ className?: string }>
  tone: string
}

const HELP_CATEGORIES: HelpCategory[] = [
  {
    key: 'jogar',
    name: 'Jogar',
    description: 'Partidas e ajudas',
    icon: Gamepad2,
    tone: 'emerald',
  },
  {
    key: 'rankings',
    name: 'Competição',
    description: 'Duelos e rankings',
    icon: Trophy,
    tone: 'amber',
  },
  {
    key: 'moedas',
    name: 'Recompensas',
    description: 'Moedas, XP e prémios',
    icon: Coins,
    tone: 'yellow',
  },
  {
    key: 'conta',
    name: 'Conta e perfil',
    description: 'Acesso e progresso',
    icon: User,
    tone: 'cyan',
  },
  {
    key: 'loja',
    name: 'Loja e itens',
    description: 'Inventário e cosméticos',
    icon: ShoppingBag,
    tone: 'purple',
  },
  {
    key: 'suporte',
    name: 'Suporte técnico',
    description: 'Ligação e erros',
    icon: Wrench,
    tone: 'rose',
  },
]

interface FAQQuestion {
  id: string
  category: HelpCategoryKey
  categoryLabel: string
  question: string
  answer: string
  isPopular?: boolean
}

const FAQ_DATABASE: FAQQuestion[] = [
  // 1. JOGAR
  {
    id: 'faq-conceito',
    category: 'jogar',
    categoryLabel: 'Jogar',
    isPopular: true,
    question: 'O que é o Acorda Portugal?',
    answer:
      'O Acorda Portugal é um jogo português de perguntas e respostas. Podes testar os teus conhecimentos sobre cultura geral, história, geografia, desporto, gastronomia e tradições de Portugal, representando o teu distrito natal ou de residência para levar a tua região ao topo da classificação nacional.',
  },
  {
    id: 'faq-ajudas',
    category: 'jogar',
    categoryLabel: 'Jogar',
    question: 'Como funcionam as Ajudas (50/50 e Congelar Tempo)?',
    answer:
      'Durante as partidas do quiz podes utilizar ajudas consumíveis em tempo real: o "50/50" elimina de imediato duas opções incorretas, facilitando a escolha; o "Congelar Tempo" acrescenta +15 segundos adicionais ao cronómetro da pergunta para pensares com calma. Podes adquirir mais ajudas na Loja com o teu saldo € Acorda.',
  },
  {
    id: 'faq-modo-maluco',
    category: 'jogar',
    categoryLabel: 'Jogar',
    question: 'O que é o "Modo Maluco"?',
    answer:
      'É o nosso modo especial focado no humor, trocadilhos e rasteiras tipicamente portuguesas: raciocínio absurdo, piadas da cultura popular e perguntas sem filtros para testar a tua rapidez mental fora da caixa.',
  },
  {
    id: 'faq-desafio-diario',
    category: 'jogar',
    categoryLabel: 'Jogar',
    question: 'Como funciona o Desafio do Dia / Diário?',
    answer:
      'Todos os dias é gerado um conjunto de perguntas temáticas especiais disponível para todos os jogadores do país. Completar o Desafio Diário garante bónus de experiência (XP), moedas € Acorda e mantém a tua sequência diária (streak) ativa.',
  },

  // 2. RANKINGS & COMPETIÇÃO
  {
    id: 'faq-duelos-1v1',
    category: 'rankings',
    categoryLabel: 'Rankings & Competição',
    isPopular: true,
    question: 'Como funcionam os Duelos 1v1 em Direto?',
    answer:
      'No modo 1v1 enfrentas outro jogador real em simultâneo através de 10 perguntas com tempo limite de 60 segundos por questão. Quem acertar mais respostas no menor tempo acumulado vence a partida e conquista o prémio de XP e moedas € Acorda.',
  },
  {
    id: 'faq-pontuacao-distritos',
    category: 'rankings',
    categoryLabel: 'Rankings & Competição',
    isPopular: true,
    question: 'Como funciona a pontuação distrital e o Ranking?',
    answer:
      'Cada pergunta acertada nos modos a solo ou em duelos concede pontos de experiência (XP). Os pontos de todos os jogadores associados a um mesmo distrito somam para a classificação territorial, determinando o ranking em tempo real dos 18 distritos e das 2 regiões autónomas (Açores e Madeira).',
  },
  {
    id: 'faq-desempate',
    category: 'rankings',
    categoryLabel: 'Rankings & Competição',
    question: 'Como são desempatados os Duelos e os Rankings?',
    answer:
      'Em caso de igualdade no número de respostas certas, o desempate é feito com base no tempo de resposta acumulado em milissegundos. Quem respondeu com maior rapidez e precisão fica em posição superior.',
  },

  // 3. MOEDAS & RECOMPENSAS
  {
    id: 'faq-moedas-acorda',
    category: 'moedas',
    categoryLabel: 'Moedas & Recompensas',
    isPopular: true,
    question: 'O que são e para que servem as moedas "€ Acorda"?',
    answer:
      'O saldo "€ Acorda" é a moeda virtual oficial ganha através de vitórias em Duelos 1v1, desafios diários, subida de nível e conquistas. Pode ser usada na Loja para adquirir packs de ajudas, avatares lendários, títulos honoríficos e arenas visuais animadas.',
  },
  {
    id: 'faq-ganhar-xp',
    category: 'moedas',
    categoryLabel: 'Moedas & Recompensas',
    question: 'Como ganho pontos de experiência (XP) e subo de nível?',
    answer:
      'Ganhas XP ao responder corretamente às perguntas do quiz. Respostas rápidas garantem bónus de tempo adicionais, e manter uma sequência de acertos consecutivos (streak) ativa multiplicadores de pontuação. O XP acumulado faz-te progredir nos níveis do teu perfil.',
  },
  {
    id: 'faq-conquistas',
    category: 'moedas',
    categoryLabel: 'Moedas & Recompensas',
    question: 'O que são as Conquistas e como as desbloqueio?',
    answer:
      'As Conquistas são marcos de desempenho (ex.: vencer o primeiro duelo, atingir uma sequência de 10 acertos, dominar uma categoria específica). Ao completá-las, recebes distintivos exclusivos no teu perfil e recompensas em moedas € Acorda.',
  },

  // 4. CONTA & PERFIL
  {
    id: 'faq-gratuito',
    category: 'conta',
    categoryLabel: 'Conta & Perfil',
    question: 'Preciso de pagar para jogar?',
    answer:
      'Não. O Acorda Portugal é 100% gratuito. Podes criar a tua conta de jogador diretamente ou autenticar-te com a tua conta Google para jogar no navegador (PC ou telemóvel) sem custos.',
  },
  {
    id: 'faq-mudar-distrito',
    category: 'conta',
    categoryLabel: 'Conta & Perfil',
    question: 'Posso mudar o meu distrito ou nome de jogador?',
    answer:
      'Podes alterar o teu nome de jogador no Perfil. O distrito que escolheste é permanente e não pode ser alterado livremente. Se tiveres um problema com essa escolha, contacta o suporte.',
  },
  {
    id: 'faq-guardar-progresso',
    category: 'conta',
    categoryLabel: 'Conta & Perfil',
    question: 'O meu progresso e compras ficam gravados na nuvem?',
    answer:
      'Sim. Quando jogas com sessão iniciada, todos os teus níveis, XP, vitórias, itens equipados e saldo € Acorda são sincronizados em tempo real na base de dados segura do Firestore.',
  },

  // 5. LOJA & COSMÉTICOS
  {
    id: 'faq-equipar-itens',
    category: 'loja',
    categoryLabel: 'Loja & Cosméticos',
    question: 'Como posso equipar avatares, títulos e cenários de arena?',
    answer:
      'Na página da Loja ou no teu Perfil (separador "O Meu Inventário"), basta clicares no item desbloqueado e selecionar "Equipar". O item fica imediatamente ativo em todos os teus jogos, rankings e cartão de jogador.',
  },
  {
    id: 'faq-passe-fundador',
    category: 'loja',
    categoryLabel: 'Loja & Cosméticos',
    question: 'O que é o Passe Fundador da Nação?',
    answer:
      'O Passe Fundador é uma vantagem VIP exclusiva para os primeiros apoiantes da plataforma. Inclui o selo de Membro Fundador no perfil, bónus vitalício de +25% XP em todas as partidas e acesso antecipado a itens lendários.',
  },

  // 6. PROBLEMAS & SUPORTE
  {
    id: 'faq-falha-ligacao',
    category: 'suporte',
    categoryLabel: 'Problemas & Suporte',
    question: 'O que acontece se a minha ligação à internet cair durante uma partida?',
    answer:
      'Nos modos a solo, o sistema guarda o teu progresso na nuvem até à pergunta atual. Em Duelos 1v1, caso percas a ligação temporariamente, podes regressar à partida se esta ainda estiver dentro do tempo limite de resposta.',
  },
  {
    id: 'faq-audio-som',
    category: 'suporte',
    categoryLabel: 'Problemas & Suporte',
    question: 'O áudio ou os efeitos sonoros não estão a tocar no meu navegador?',
    answer:
      'Verifica os controlos de música e som nas Definições ou no controlo de áudio do jogo. Além disso, alguns navegadores bloqueiam som automático até que o utilizador interaja pela primeira vez com a página (clicando num botão).',
  },
]

export default function AjudaPage() {
  const { user, profile } = useAuth()
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<HelpCategoryKey>('todos')
  const [openQuestionIds, setOpenQuestionIds] = useState<Record<string, boolean>>({})

  // Report Problem Modal State
  const [reportTitle, setReportTitle] = useState('')
  const [reportCategory, setReportCategory] = useState('pergunta')
  const [reportDescription, setReportDescription] = useState('')
  const [reportSteps, setReportSteps] = useState('')
  const [reportPageUrl, setReportPageUrl] = useState('')
  const [reportPlatform, setReportPlatform] = useState('Web Desktop')
  const [contactName, setContactName] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [reportSubmitting, setReportSubmitting] = useState(false)
  const [reportStatus, setReportStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [reportErrorMsg, setReportErrorMsg] = useState('')

  const faqListRef = useRef<HTMLElement | null>(null)
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)

  // Deteção automática da plataforma e URL da página
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setReportPageUrl(window.location.href)

      const ua = navigator.userAgent
      let os = 'Desktop'
      if (/android/i.test(ua)) os = 'Android'
      else if (/iPad|iPhone|iPod/.test(ua)) os = 'iOS'
      else if (/windows/i.test(ua)) os = 'Windows'
      else if (/macintosh|mac os x/i.test(ua)) os = 'macOS'
      else if (/linux/i.test(ua)) os = 'Linux'

      const isCapacitor = typeof (window as any).Capacitor !== 'undefined' || Boolean((window as any).isCapacitor)
      let browser = 'Web'
      if (isCapacitor) browser = 'App Android'
      else if (/chrome|crios/i.test(ua) && !/edge|opr\//i.test(ua)) browser = 'Chrome'
      else if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) browser = 'Safari'
      else if (/firefox|fxios/i.test(ua)) browser = 'Firefox'
      else if (/edg/i.test(ua)) browser = 'Edge'

      setReportPlatform(`${browser} • ${os}`)
    }
  }, [])

  // Sincronizar dados do utilizador quando autenticado
  useEffect(() => {
    if (user?.email && !contactEmail) {
      setContactEmail(user.email)
    }
    if ((profile?.displayName || user?.displayName) && !contactName) {
      setContactName(profile?.displayName || user?.displayName || '')
    }
  }, [user, profile, contactEmail, contactName])

  // Filter FAQ questions based on search query and active category
  const filteredQuestions = useMemo(() => {
    const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const query = normalize(searchQuery.trim())

    return FAQ_DATABASE.filter((item) => {
      // Category match
      const matchCategory =
        selectedCategory === 'todos' || item.category === selectedCategory

      if (!matchCategory) return false

      // Search match
      if (!query) return true

      const inQuestion = normalize(item.question).includes(query)
      const inAnswer = normalize(item.answer).includes(query)
      const inCategory = normalize(item.categoryLabel).includes(query)

      return inQuestion || inAnswer || inCategory
    })
  }, [searchQuery, selectedCategory])

  // Popular questions for quick jump
  const popularQuestions = useMemo(() => {
    return FAQ_DATABASE.filter((item) => item.isPopular)
  }, [])

  // Toggle single question in accordion
  const toggleQuestion = (id: string) => {
    setOpenQuestionIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }))
  }

  // Handle clicking a popular question pill
  const handleSelectPopular = (id: string) => {
    setSelectedCategory('todos')
    setSearchQuery('')
    setOpenQuestionIds({ [id]: true })

    if (typeof window !== 'undefined') {
      setTimeout(() => {
        const element = document.getElementById(`faq-item-${id}`)
        if (element) {
          element.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' })
        }
      }, 100)
    }
  }

  // Handle category card click
  const handleSelectCategory = (categoryKey: HelpCategoryKey) => {
    if (selectedCategory === categoryKey) {
      setSelectedCategory('todos')
    } else {
      setSelectedCategory(categoryKey)
    }

    if (faqListRef.current) {
      faqListRef.current.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })
    }
  }

  const handleOpenReportModal = () => {
    setReportStatus('idle')
    setReportErrorMsg('')
    dialogRef.current?.showModal()
  }

  const handleCloseReportModal = () => {
    if (!reportSubmitting) dialogRef.current?.close()
  }

  const handleReportClosed = () => {
    if (reportStatus === 'success') {
      setReportTitle('')
      setReportDescription('')
      setReportSteps('')
      setReportCategory('pergunta')
      setReportStatus('idle')
    }
  }

  // Handle Submit Problem Report
  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault()
    if (reportSubmitting) return
    setReportErrorMsg('')

    const cleanTitle = reportTitle.trim()
    const cleanDesc = reportDescription.trim()
    const cleanEmail = (user?.email || contactEmail).trim()
    const cleanName = (profile?.displayName || user?.displayName || contactName).trim()

    if (!cleanTitle || cleanTitle.length < 3) {
      setReportErrorMsg('Por favor, indica um assunto/título claro para o problema (mínimo 3 caracteres).')
      setReportStatus('error')
      return
    }

    if (!cleanDesc || cleanDesc.length < 10) {
      setReportErrorMsg('A descrição do problema deve ter pelo menos 10 caracteres.')
      setReportStatus('error')
      return
    }

    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setReportErrorMsg('Por favor, introduz um endereço de email válido para podermos responder.')
      setReportStatus('error')
      return
    }

    setReportSubmitting(true)
    setReportStatus('idle')

    try {
      let idToken: string | null = null
      if (user) {
        try {
          idToken = await user.getIdToken()
        } catch (tokenErr) {
          console.warn('Não foi possível obter ID token:', tokenErr)
        }
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      }
      if (idToken) {
        headers['Authorization'] = `Bearer ${idToken}`
      }

      const payload = {
        title: cleanTitle,
        type: reportCategory,
        description: cleanDesc,
        reproductionSteps: reportSteps.trim(),
        pageUrl: reportPageUrl || (typeof window !== 'undefined' ? window.location.href : 'https://acordaportugal.pt/ajuda'),
        location: 'Central de Ajuda',
        platform: reportPlatform,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'N/A',
        contactName: cleanName || (user ? 'Jogador' : 'Convidado'),
        contactEmail: cleanEmail,
        source: 'ajuda',
      }

      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      })

      const data = await res.json().catch(() => ({}))

      if (!res.ok || !data.success || !data.emailSent) {
        throw new Error(
          data.error ||
          (data.emailStatus === 'failed'
            ? 'Não foi possível entregar a notificação por email de momento. Por favor, tenta novamente.'
            : 'Erro ao processar o relatório de suporte. Por favor, tenta novamente.')
        )
      }

      setReportStatus('success')
    } catch (err: unknown) {
      console.error('Erro no envio do relatório:', err)
      setReportErrorMsg(
        (err instanceof Error ? err.message : '') ||
        'Não foi possível enviar o relatório. Por favor, tenta novamente ou envia email para suporte@acordaportugal.pt.'
      )
      setReportStatus('error')
    } finally {
      setReportSubmitting(false)
    }
  }

  const isFiltered = selectedCategory !== 'todos' || searchQuery.trim().length > 0
  const clearFilters = () => {
    setSearchQuery('')
    setSelectedCategory('todos')
    setOpenQuestionIds({})
  }

  return (
    <div className={styles.page} data-help-design="support-console-v1">
      <SiteHeader />
      <main className={styles.main} data-searching={!!searchQuery.trim()}>
        <section className={styles.hero} aria-labelledby="help-title">
          <div className={styles.heroArt} aria-hidden="true" />
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}><i aria-hidden="true" /> Suporte oficial</p>
            <h1 id="help-title">Central de Ajuda</h1>
            <p>Encontra respostas, resolve dúvidas e volta ao jogo.</p>
          </div>
          <div className={styles.sound}><MusicControl inline /></div>
          <div className={styles.heroMark} aria-hidden="true"><HelpCircle /></div>
        </section>

        <div className={styles.searchBar} role="search" aria-label="Pesquisar ajuda">
          <Search aria-hidden="true" />
          <input ref={searchRef} type="search" aria-label="Pesquisar na Central de Ajuda"
            value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="O que precisas de saber?" />
          {searchQuery && <button type="button" aria-label="Limpar pesquisa" onClick={() => {setSearchQuery(''); searchRef.current?.focus()}}><X /></button>}
        </div>

        <section className={styles.supportStrip} aria-label="Contactar o suporte">
          <div className={styles.supportLead}>
            <span className={styles.supportIcon}><MessageSquare aria-hidden="true" /></span>
            <div><h2>Precisas de ajuda?</h2><p>Fala diretamente com a nossa equipa.</p></div>
          </div>
          <div className={styles.supportActions}>
            <button type="button" className={styles.primary} onClick={handleOpenReportModal}><Send size={17} /> Reportar problema <ChevronRight size={17} /></button>
            <a className={styles.secondary} href="mailto:suporte@acordaportugal.pt"><Mail size={18} /> Email <ArrowUpRight size={15} /></a>
          </div>
        </section>

        <div className={styles.content} data-searching={!!searchQuery.trim()}>
          <div className={styles.sidebar}>
            <section aria-labelledby="help-topics">
              <div className={styles.sectionHeading}>
                <h2 id="help-topics">Explorar por tema</h2>
                <span>{HELP_CATEGORIES.length} temas</span>
              </div>
              <div className={styles.categoryGrid}>
                {HELP_CATEGORIES.map((cat) => {
                  const Icon = cat.icon
                  const active = selectedCategory === cat.key
                  return (
                    <button type="button" key={cat.key} data-tone={cat.tone} aria-pressed={active}
                      className={styles.category} onClick={() => handleSelectCategory(cat.key)}>
                      <span className={styles.categoryIcon}><Icon /></span>
                      <span className={styles.categoryText}><strong>{cat.name}</strong><small>{cat.description}</small></span>
                      <ChevronRight className={styles.categoryArrow} aria-hidden="true" />
                    </button>
                  )
                })}
              </div>
            </section>
            {!isFiltered && (
              <section className={styles.popular} aria-labelledby="popular-heading">
                <div className={styles.sectionHeading}><h2 id="popular-heading">Mais consultadas</h2></div>
                <div className={styles.popularList}>
                  {popularQuestions.map((q, index) => (
                    <button type="button" key={q.id} onClick={() => handleSelectPopular(q.id)}>
                      <span className={styles.popularNumber}>{String(index + 1).padStart(2, '0')}</span>
                      <span>{q.question}</span><ChevronRight size={16} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>

          <section ref={faqListRef} className={styles.faqSection} aria-labelledby="help-faq">
            <div className={styles.sectionHeading}>
              <h2 id="help-faq">{selectedCategory === 'todos' ? 'Perguntas frequentes' : HELP_CATEGORIES.find(cat => cat.key === selectedCategory)?.name}</h2>
              <span role="status">{filteredQuestions.length} {filteredQuestions.length === 1 ? 'resposta' : 'respostas'}</span>
            </div>
            {isFiltered && <div className={styles.filterBar}><span>{searchQuery.trim() ? `Pesquisa: “${searchQuery.trim()}”` : 'Tema selecionado'}</span><button type="button" onClick={clearFilters}>Ver todas <X size={14} /></button></div>}
            {filteredQuestions.length ? (
              <div className={styles.faqList}>
                {filteredQuestions.map((item) => {
                  const open = !!openQuestionIds[item.id]
                  const category = HELP_CATEGORIES.find(cat => cat.key === item.category)
                  const Icon = category?.icon || HelpCircle
                  return (
                    <article id={`faq-item-${item.id}`} key={item.id} className={styles.faqItem} data-open={open} data-tone={category?.tone}>
                      <h3>
                        <button type="button" aria-expanded={open} aria-controls={`answer-${item.id}`} id={`question-${item.id}`} onClick={() => toggleQuestion(item.id)}>
                          <span className={styles.faqIcon}><Icon /></span>
                          <span className={styles.questionText}><small>{category?.name || item.categoryLabel}</small><strong>{item.question}</strong></span>
                          <span className={styles.faqToggle}>{open ? <Minus /> : <Plus />}</span>
                        </button>
                      </h3>
                      <div id={`answer-${item.id}`} role="region" aria-labelledby={`question-${item.id}`} hidden={!open} className={styles.answer}>
                        <p>{item.answer}</p>
                        {item.id === 'faq-audio-som' && <Link href="/definicoes">Abrir definições <ChevronRight size={16} /></Link>}
                        {item.id === 'faq-mudar-distrito' && <Link href="/perfil">Abrir perfil <ChevronRight size={16} /></Link>}
                      </div>
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className={styles.empty}>
                <Search size={30} aria-hidden="true" /><h3>Não encontrámos resultados</h3>
                <p>Experimenta palavras diferentes ou consulta todos os temas.</p>
                <button type="button" className={styles.primary} onClick={clearFilters}>Ver todas as perguntas</button>
                <button type="button" className={styles.textButton} onClick={handleOpenReportModal}>Contactar o suporte</button>
              </div>
            )}
          </section>
        </div>

        <footer className={styles.footer}><ShieldCheck size={18} /><span>Central de Ajuda oficial do Acorda Portugal</span><Link href="/jogar">Voltar ao jogo <ChevronRight size={17} /></Link></footer>
      </main>

      <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="report-heading"
        onCancel={(event) => {if (reportSubmitting) event.preventDefault()}}
        onClose={handleReportClosed}
        onClick={(event) => {if (event.target === event.currentTarget) handleCloseReportModal()}}>
        <div className={styles.dialogPanel}>
          <header className={styles.dialogHeading}>
            <div><span className={styles.eyebrow}><i /> Suporte oficial</span><h2 id="report-heading">Reportar problema</h2></div>
            <button type="button" className={styles.close} aria-label="Fechar relatório" disabled={reportSubmitting} onClick={handleCloseReportModal}><X /></button>
          </header>
          {reportStatus === 'success' ? (
            <div className={styles.success} role="status">
              <CheckCircle2 size={52} /><h3>Relatório enviado</h3><p>Obrigado! A equipa recebeu o teu relatório de suporte.</p>
              <button type="button" className={styles.primary} onClick={handleCloseReportModal}>Concluir</button>
            </div>
          ) : (
            <form onSubmit={handleSubmitReport} className={styles.form}>
              <div className={styles.formBody}>
                <p className={styles.formIntro}>Conta-nos o que aconteceu. Os campos assinalados com * são obrigatórios.</p>
                <fieldset disabled={reportSubmitting} className={styles.fieldset}>
                  {user && user.email ? (
                    <div className={styles.account}>
                      <UserAvatar playerId={user.uid} avatarUrl={profile?.photoURL || user.photoURL || DEFAULT_AVATAR.image} size="md" />
                      <div><strong>{profile?.displayName || user.displayName || 'Jogador'}</strong><small>{user.email}</small><span><ShieldCheck size={13} /> Conta associada</span></div>
                    </div>
                  ) : (
                    <div className={styles.formGrid}>
                      <label>Nome ou alcunha *<input id="contact-name" autoComplete="name" required value={contactName} onChange={e => setContactName(e.target.value)} placeholder="O teu nome" /></label>
                      <label>Email de contacto *<input id="contact-email" type="email" autoComplete="email" required value={contactEmail} onChange={e => setContactEmail(e.target.value)} placeholder="email@exemplo.pt" /></label>
                    </div>
                  )}
                  <label><span className={styles.fieldLabel}>Assunto * <small>{reportTitle.length}/100</small></span>
                    <input id="report-title" required minLength={3} maxLength={100} value={reportTitle} onChange={e => setReportTitle(e.target.value)} placeholder="Ex.: Resposta incorreta" />
                  </label>
                  <label>Tipo de problema *
                    <select id="report-category" value={reportCategory} onChange={e => setReportCategory(e.target.value)}>
                      <option value="pergunta">Erro numa pergunta ou resposta</option>
                      <option value="bug_visual">Erro visual ou de interface</option>
                      <option value="audio">Áudio ou som</option>
                      <option value="ligacao">Ligação ou partida 1v1</option>
                      <option value="conta">Conta, acesso ou moedas</option>
                      <option value="erro">Outro erro técnico</option>
                      <option value="melhoria">Sugestão de melhoria</option>
                      <option value="outro">Outro assunto</option>
                    </select>
                  </label>
                  <label>O que aconteceu? *
                    <textarea id="report-description" rows={4} required minLength={10} value={reportDescription} onChange={e => setReportDescription(e.target.value)} placeholder="Descreve o problema com pelo menos 10 caracteres." />
                  </label>
                  <details className={styles.technical}>
                    <summary>Informação técnica <span>Opcional</span></summary>
                    <div>
                      <label>Página onde ocorreu<input id="report-page" value={reportPageUrl} onChange={e => setReportPageUrl(e.target.value)} placeholder="https://acordaportugal.pt/..." /></label>
                      <label>Passos para reproduzir<input id="report-steps" value={reportSteps} onChange={e => setReportSteps(e.target.value)} placeholder="Ex.: Entrei numa partida e..." /></label>
                      <p><Laptop size={16} /> {reportPlatform}</p>
                    </div>
                  </details>
                </fieldset>
                {reportStatus === 'error' && <div className={styles.formError} role="alert"><AlertCircle size={20} /><span>{reportErrorMsg || 'Não foi possível enviar. Tenta novamente.'}</span></div>}
              </div>
              <div className={styles.formActions}>
                <button type="button" className={styles.secondary} disabled={reportSubmitting} onClick={handleCloseReportModal}>Cancelar</button>
                <button type="submit" className={styles.primary} disabled={reportSubmitting}>{reportSubmitting ? <><Loader2 className={styles.spinner} size={18} /> A enviar...</> : <><Send size={18} /> Enviar relatório</>}</button>
              </div>
            </form>
          )}
        </div>
      </dialog>
    </div>
  )
}
