'use client'
import { JourneyPocket } from '@/components/journey/JourneyPocket'

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Play, Swords, Trophy, MapPin, Sparkles, Flame, Laugh, Eye,
  ArrowRight, ChevronRight, LogIn, CheckCircle2, Clock, Brain,
  Loader2, Zap, Award, Settings, Target, Gift, X, CalendarDays,
} from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { calculateLevelProgress } from '@/lib/progression'
import { UserAvatar } from '@/components/UserAvatar'
import { AuthWallModal } from '@/components/auth-wall-modal'
import { safeRandomUUID } from '@/lib/utils'
import { useDailyMissions } from '@/hooks/use-daily-missions'
import styles from './JogarHub.module.css'
import { CategoryCatalog } from './CategoryCatalog'

export interface JogarHubProps {
  onStartClassicMatch?: (gameId?: string) => void
}

const missionIcons = { target: Target, flame: Flame, brain: Brain, award: Award, zap: Zap }

function DailyMissionPocket({ onSignIn }: { onSignIn: () => void }) {
  const missionState = useDailyMissions()
  const searchParams = useSearchParams()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null)
  const { missions, loading, error, signedIn, pending, countdown } = missionState
  const completed = missions.filter(m => m.isComplete).length
  const claimable = signedIn && !error ? missions.filter(m => m.isComplete && !m.isClaimed).length : 0
  const allClaimed = signedIn && missions.length > 0 && missions.every(m => m.isClaimed)
  const summary = loading ? 'A sincronizar…' : error ? 'Ver missões' : claimable > 0 ? claimable + (claimable === 1 ? ' prémio por receber' : ' prémios por receber') : allClaimed ? 'Tudo concluído' : signedIn ? completed + '/' + missions.length + ' concluídas' : '3 desafios por dia'

  const openMissions = useCallback(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
      setOpen(true)
    }
  }, [])

  const closeMissions = () => dialogRef.current?.close()
  useEffect(() => {
    if (searchParams?.get('tab') === 'missoes') openMissions()
  }, [searchParams, openMissions])
  useEffect(() => { setFeedback(null) }, [missionState.date, signedIn])

  const claimMission = async (id: string) => {
    setFeedback(null)
    try {
      const result = await missionState.claim(id)
      if (result) setFeedback({ message: result.message, error: false })
    } catch (e) {
      setFeedback({ message: e instanceof Error ? e.message : 'Não foi possível receber a recompensa.', error: true })
    }
  }

  return <>
    <button ref={triggerRef} type="button" className={styles.missionPocket} data-ready={claimable > 0} data-complete={allClaimed} aria-haspopup="dialog" aria-controls="daily-mission-board" aria-expanded={open} onClick={openMissions}>
      <span className={styles.missionIcon}>{allClaimed ? <CheckCircle2 size={21} /> : <CalendarDays size={21} />}{claimable > 0 && <i>{claimable}</i>}</span>
      <span className={styles.missionLabel}><b>Missões diárias</b><small>{summary}</small></span>
      <ChevronRight className={styles.missionChevron} size={15} />
    </button>
    <dialog
      id="daily-mission-board"
      ref={dialogRef}
      className={styles.missionDialog}
      aria-labelledby="daily-mission-title"
      onClose={() => { setOpen(false); if (document.activeElement === document.body) triggerRef.current?.focus({ preventScroll: true }) }}
      onClick={event => { if (event.target === event.currentTarget) closeMissions() }}
    >
      <div className={styles.missionSheet}>
        <header className={styles.sheetHeader}>
          <div className={styles.sheetIcon}><CalendarDays size={24} /></div>
          <div><p className={styles.eyebrow}>Objetivos de hoje</p><h2 id="daily-mission-title">Missões diárias</h2></div>
          <button type="button" className={styles.close} aria-label="Fechar missões" onClick={closeMissions}><X size={21} /></button>
        </header>
        <div className={styles.sheetContent}>
          <div className={styles.missionSummary}>
            <div><strong>{loading ? '…' : error ? '—' : signedIn ? completed + '/' + missions.length : missions.length || 3}</strong><span>{signedIn ? ' concluídas' : ' desafios'}</span></div>
            <div className={styles.reset}><Clock size={15}/><span>Renova em <b>{error ? "Por confirmar" : countdown}</b></span></div>
          </div>
          {signedIn && !error && !loading && <div className={styles.summaryProgress} aria-label={completed + ' de ' + missions.length + ' missões concluídas'}>{missions.map(m => <i key={m.id} data-complete={m.isComplete}/>)}</div>}
          {!signedIn && !loading && <div className={styles.signInNote}><span>Inicia sessão para registar progresso e receber XP e Açordas.</span><button type="button" onClick={() => { closeMissions(); onSignIn() }}><LogIn size={15}/> Iniciar sessão</button></div>}
          {loading && <p className={styles.missionNotice} role="status"><Loader2 size={16} className={styles.spin}/> A sincronizar as missões de hoje…</p>}
          {error && <div className={styles.missionNotice} role="alert" data-error="true"><span>{error}</span><button type="button" onClick={missionState.refresh}>Tentar novamente</button></div>}
          {feedback && <div className={styles.missionNotice} role={feedback.error ? 'alert' : 'status'} data-error={feedback.error}><span>{feedback.message}</span><button className={styles.feedbackDismiss} aria-label="Fechar aviso" type="button" onClick={() => setFeedback(null)}><X size={16} /></button></div>}
          <ul className={styles.missionList}>
            {missions.map(m => {
              const Icon = m.isClaimed ? CheckCircle2 : missionIcons[m.icon] || Target
              const status = m.isClaimed ? 'Recebida' : m.isComplete ? 'Pronta a receber' : signedIn ? 'Em progresso' : 'Desafio diário'
              return <li key={m.id} className={styles.missionCard} data-claimed={m.isClaimed} data-ready={m.isComplete && !m.isClaimed}>
                <div className={styles.missionCardTop}>
                  <span className={styles.cardIcon}><Icon size={20}/></span>
                  <div><small>{status}</small><h3>{m.title}</h3></div>
                </div>
                <p>{m.description}</p>
                <div className={styles.cardProgress}><span>Progresso</span><b>{signedIn ? m.progress + ' / ' + m.target : '—'}</b></div>
                <div className={styles.progress} role="progressbar" aria-label={m.title} aria-valuenow={signedIn ? m.progress : 0} aria-valuemin={0} aria-valuemax={m.target}><i style={{width: (signedIn ? Math.max(0, Math.min(100, m.percentage)) : 0) + '%'}}/></div>
                <div className={styles.rewardRow}>
                  <span><Gift size={15}/> <b>+{m.xpReward} XP</b> · +{m.coinsReward} Açordas</span>
                  {signedIn && m.isComplete && !m.isClaimed ? <button type="button" disabled={!!pending || !!error} aria-label={"Receber recompensa: " + m.title} onClick={() => claimMission(m.id)}>{pending === m.id ? <Loader2 className={styles.spin} size={15}/> : <Gift size={15}/>} {pending === m.id ? 'A receber…' : 'Receber'}</button> : m.isClaimed ? <span className={styles.received}><CheckCircle2 size={15}/> Recebida</span> : null}
                </div>
              </li>
            })}
          </ul>
          <p className={styles.sheetFoot}>O progresso é atualizado pelas tuas partidas. Novos desafios todos os dias.</p>
        </div>
        <footer className={styles.sheetFooter}><button type="button" onClick={closeMissions}>Voltar aos modos de jogo <ArrowRight size={17}/></button></footer>
      </div>
    </dialog>
  </>
}

export function JogarHub({ onStartClassicMatch }: JogarHubProps) {
  const router = useRouter()
  const { user, profile, authResolved } = useAuth()
  const [authWallOpen, setAuthWallOpen] = useState(false)
  const [authWallTarget, setAuthWallTarget] = useState('/jogar')
  const [loadingAction, setLoadingAction] = useState<string | null>(null)

  const levelProgress = useMemo(() => calculateLevelProgress(profile?.xp || 0), [profile?.xp])
  const streakDays = profile?.streak || 0
  const userDistrict = profile?.district || profile?.representedDistrict || ''
  const requireSignIn = useCallback((target = '/jogar') => {
    setAuthWallTarget(target)
    setAuthWallOpen(true)
  }, [])

  const handleAction = useCallback((route: string, isMatchAction = false, actionId = 'action') => {
    if (!user && !route.startsWith('/jogar/competitivo')) { requireSignIn(route); return }
    setLoadingAction(actionId)
    if (isMatchAction && onStartClassicMatch && route.includes('desafio-nacional')) {
      onStartClassicMatch(safeRandomUUID())
      return
    }
    if (isMatchAction && !route.includes('gameType=')) {
      router.push(route + (route.includes('?') ? '&' : '?') + 'gameType=normal')
      return
    }
    router.push(route)
  }, [user, onStartClassicMatch, router, requireSignIn])

  const handleStartClassic = useCallback(() => {
    const gameId = safeRandomUUID()
    const target = '/jogar?gameType=normal&cat=desafio-nacional&game=' + gameId
    if (!user) { router.push('/jogar/treino'); return }
    setLoadingAction('classic')
    if (onStartClassicMatch) onStartClassicMatch(gameId)
    else router.push(target)
  }, [user, onStartClassicMatch, router, requireSignIn])

  const modes = [
    { id: 'duelo', name: 'Multiplayer', description: 'Duelo em tempo real · 1v1', icon: Swords, route: '/jogar/duelo', match: false },
    { id: 'distrito', name: 'Meu distrito', description: userDistrict || 'Representa a tua terra', icon: MapPin, route: '/meu-distrito', match: false },
    { id: 'maluco', name: 'Modo maluco', description: '150 rasteiras · caos e humor', icon: Laugh, route: '/jogar?cat=modo-maluco', match: true },
    { id: 'visual', name: 'Desafio visual', description: 'Joga através de imagens', icon: Eye, route: '/jogar?cat=desafio-visual', match: true },
  ]

  return (
    <div className={styles.page} data-play-design="arena-hub-v3">
      <div className={styles.hub}>
        <header className={styles.top}>
          <div className={styles.heading}>
            <p className={styles.eyebrow}><i/> Acorda Portugal</p>
            <h1>Jogar</h1>
            <p>Escolhe o teu desafio.</p>
          </div>
          <DailyMissionPocket onSignIn={() => requireSignIn('/jogar?tab=missoes')} />
        </header>

        <section aria-label="Partida clássica" className={styles.hero}>
          <div className={styles.heroArtwork} aria-hidden="true"/>
          <div className={styles.heroCopy}>
            <span className={styles.heroBadge}><i/> Modo principal</span>
            <h2>Desafio<br/><em>Nacional</em></h2>
            <p>Testa o teu conhecimento sobre Portugal.</p>
            <div className={styles.matchMeta}><span><Brain size={14}/> 10 perguntas</span><span><Clock size={14}/> 60s / pergunta</span></div>
            <button type="button" disabled={!!loadingAction} onClick={handleStartClassic} className={styles.primary}>
              {loadingAction === 'classic' ? <Loader2 size={18} className={styles.spin}/> : <Play size={18} fill="currentColor"/>}
              {loadingAction === 'classic' ? 'A iniciar…' : user ? 'Jogar clássico' : 'Experimentar sem conta'} <ArrowRight size={18}/>
            </button>
          </div>
          <div className={styles.heroEmblem} aria-hidden="true"><Trophy size={14}/> Ranking oficial</div>
        </section>

        <section aria-label="Modos de jogo" className={styles.modeSection}>
          <div className={styles.sectionHeading}><h2>Outros modos</h2><span>4 experiências</span></div>
          <div className={styles.modeGrid}>
            {modes.map(({ id, name, description, icon: Icon, route, match }) => (
              <button key={id} type="button" data-mode={id} className={styles.mode} disabled={!!loadingAction} onClick={() => handleAction(route, match, id)}>
                <span className={styles.modeArt} aria-hidden="true"/>
                <span className={styles.modeIcon}>{loadingAction === id ? <Loader2 size={21} className={styles.spin}/> : <Icon size={21}/>}</span>
                <span className={styles.modeCopy}><b>{name}</b><small>{description}</small></span>
                <span className={styles.modeArrow}><ChevronRight size={18}/></span>
              </button>
            ))}
          </div>
        </section>

        <Link href="/competicao" className={styles.event}>
          <span className={styles.eventIcon}><Trophy size={24}/></span>
          <span className={styles.eventCopy}><small>Campeonato oficial</small><b>Competição Nacional</b><span>Desafio Diário · Liga 1v1 · Guerra dos Distritos · Amigos</span></span>
          <span className={styles.eventArrow}>Competir <ArrowRight size={17}/></span>
        </Link>
        <JourneyPocket xp={profile?.xp}/>
        <section className={styles.explore} aria-label="Mais desafios">
          <CategoryCatalog loadingAction={loadingAction} onSelect={slug => handleAction('/jogar?cat=' + slug, true, slug)} />
          <Link href="/jogar/futuro" className={styles.event}>
            <span className={styles.eventIcon}><Sparkles size={23}/></span>
            <span className={styles.eventCopy}><small>Modo permanente · Em desenvolvimento</small><b>Desafia o Futuro</b><span>Previsões diárias · Ranking semanal</span></span>
            <span className={styles.eventArrow}>Ver modo <ArrowRight size={17}/></span>
          </Link>
          <Link href="/eventos" className={styles.event}>
            <span className={styles.eventIcon}><Swords size={23}/></span>
            <span className={styles.eventCopy}><small>Eventos nacionais</small><b>Eventos</b><span>Consulta os desafios do Acorda Portugal</span></span>
            <span className={styles.eventArrow}>Ver eventos <ArrowRight size={17}/></span>
          </Link>
        </section>

        <section className={styles.profile} aria-label="Progresso do jogador">
          {user ? <>
            <UserAvatar profile={profile} size="md" className={styles.avatar}/>
            <div className={styles.playerInfo}>
              <Link href="/perfil" className={styles.playerName}>{profile?.displayName || user.displayName || 'Jogador'}</Link>
              <div className={styles.playerMeta}><b>{profile ? "Prestígio " + levelProgress.currentLevel.level : "A sincronizar"}</b>{userDistrict && <span><MapPin size={11}/>{userDistrict}</span>}{streakDays > 0 && <span><Flame size={12}/>{streakDays}d</span>}</div>
              {profile && <div className={styles.xp} role="progressbar" aria-label="Progresso de nível" aria-valuenow={Math.min(100, Math.max(0, levelProgress.progressPercentage))} aria-valuemin={0} aria-valuemax={100}><i style={{width: Math.min(100, Math.max(0, levelProgress.progressPercentage)) + '%'}}/></div>}
              <small>{!profile ? 'A sincronizar o progresso…' : levelProgress.isMaxLevel ? 'Nível máximo' : 'Faltam ' + levelProgress.xpRemaining.toLocaleString('pt-PT') + ' XP para o nível ' + levelProgress.nextLevel?.level}</small>
            </div>
            <Link href="/perfil" className={styles.profileArrow} aria-label="Abrir perfil"><ChevronRight size={20}/></Link>
          </> : <>
            <span className={styles.guestIcon}><Award size={23}/></span>
            <div className={styles.playerInfo}><b className={styles.playerName}>O teu progresso</b><small>Entra para guardar XP e representar Portugal.</small></div>
            {authResolved && <button className={styles.enter} type="button" onClick={() => requireSignIn()}><LogIn size={16}/> Entrar</button>}
          </>}
          <nav aria-label="Opções da conta" className={styles.profileActions}><Link href="/conquistas"><Award size={15}/> Conquistas</Link><Link href="/definicoes"><Settings size={15}/> Definições</Link></nav>
        </section>
      </div>
      <AuthWallModal isOpen={authWallOpen} onClose={() => setAuthWallOpen(false)} targetUrl={authWallTarget}/>
    </div>
  )
}
