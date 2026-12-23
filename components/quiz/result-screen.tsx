'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { Trophy, Flame, Sparkles, Coins, RotateCcw, ArrowLeft, ArrowRight, CheckCircle2, AlertCircle, RefreshCw, Target, Home, Gift, ChevronRight, Flag, X, Zap, Crown } from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { calculateLevelProgress } from '@/lib/progression'
import { journeyProgress, JOURNEY_MAX } from '@/lib/journey'
import type { MatchRewardOutcome } from '@/lib/xp-service'
import { MatchResultStage, ResultHero, useResultCount, resultStyles as s, type ResultTone, resolveResultTheme, resultModeLabels } from './match-result-stage'

export type QuizResult = { score: number; correct: number; total: number; xp: number; euros: number; bestStreak: number }
type LevelUpInfo = { from: number; to: number }
type EventOutcome = { success?: boolean; eventPointsAdded?: number; dailyMatchesToday?: number; maxDailyMatches?: number; dailyLimitReached?: boolean; message?: string; team?: 'porto' | 'lisboa' | null; teamName?: string; teamPointsAdded?: number }
const num = (n: number) => n.toLocaleString('pt-PT')

export function ResultScreen({ result, gameId, onReplay, onRestart, onGameEnd, levelUpInfo, rewardOutcome, savingReward, syncError, categoryTitle, categorySlug, onExit, eventOutcome, gameType = 'normal', eventId, eventSlug, arena, guestTrial = false }: {
  result: QuizResult; gameId: string; onReplay?: () => void; onRestart?: () => void; onGameEnd?: (gameId: string, result: QuizResult) => Promise<void>; levelUpInfo?: LevelUpInfo; rewardOutcome?: MatchRewardOutcome | null; savingReward?: boolean; syncError?: string | null; categoryTitle?: string; categorySlug?: string; difficultyLabel?: string; answers?: unknown; onExit?: () => void; gameType?: 'normal' | 'event' | '1v1' | 'multiplayer'; eventId?: string | null; eventSlug?: string | null; eventOutcome?: EventOutcome | null; arena?: string; guestTrial?: boolean
}) {
  const theme = resolveResultTheme(categorySlug, gameType, eventSlug || '')
  const accuracy = result.total > 0 ? Math.max(0, Math.min(100, Math.round(result.correct / result.total * 100))) : 0
  const tone: ResultTone = accuracy >= 80 ? 'gold' : accuracy >= 50 ? 'jade' : 'ember'
  const title = accuracy === 100 ? 'PARTIDA PERFEITA!' : accuracy >= 80 ? 'GRANDE PARTIDA!' : accuracy >= 50 ? 'BOA PARTIDA!' : 'VOLTA MAIS FORTE!'
  const caption = accuracy === 100 ? 'Dominaste todas as perguntas.' : accuracy >= 80 ? 'Estás cada vez mais perto da elite.' : accuracy >= 50 ? 'Mais um passo rumo ao topo.' : 'Cada partida é uma oportunidade de evoluir.'
  const {user, profile} = useAuth()
  const cachedXp = !guestTrial && user && profile?.uid === user.uid ? profile.xp : 0
  const [detail, setDetail] = useState<number | null>(null)
  const hasReward = !guestTrial && !!rewardOutcome && !syncError
  const xpEarned = rewardOutcome?.xpEarned ?? result.xp
  const coinsEarned = rewardOutcome?.coinsEarned ?? result.euros
  const displayedXp = useResultCount(guestTrial ? result.xp : hasReward ? Math.max(rewardOutcome!.newTotalXp, cachedXp) : cachedXp, gameId, hasReward ? rewardOutcome!.oldXp : cachedXp, 390)
  const animatedXp = useResultCount(xpEarned, gameId, 0, 440)
  const animatedCoins = useResultCount(coinsEarned, gameId, 0, 560)
  const animatedAccuracy = useResultCount(accuracy, gameId, 0, 240)
  const prog = calculateLevelProgress(displayedXp)
  const journey = journeyProgress(displayedXp)
  const masteryAdded=rewardOutcome?.masteryAdvancements?.reduce((sum,a)=>sum+a.added,0) || 0
  const levelUp = hasReward && (!!rewardOutcome?.leveledUp || !!(levelUpInfo && levelUpInfo.to > levelUpInfo.from))
  const reachedNewLevel = levelUp && prog.currentLevel.level >= (rewardOutcome?.newLevel ?? levelUpInfo?.to ?? 0)
  const details = [
    ...(rewardOutcome?.completedMissions ?? []).map(m => ({ id: `mission-${m.id}`, title: m.title, kind: 'Missão concluída', text: m.reward, achievement: false })),
    ...(rewardOutcome?.unlockedAchievements ?? []).map(a => ({ id: `achievement-${a.id}`, title: a.title, kind: 'Conquista desbloqueada', text: a.description ?? 'Já está disponível no teu perfil.', achievement: true })),
  ]
  const activeDetail = detail === null ? null : details[detail]
  useEffect(() => { setDetail(null) }, [gameId])
  const isPortoLisboa = eventId === 'porto-lisboa-duelo' || eventSlug?.includes('porto-lisboa') || eventOutcome?.team === 'porto' || eventOutcome?.team === 'lisboa' || (typeof window !== 'undefined' && /porto-(?:vs-)?lisboa/.test(window.location.search))
  const rankingHref = gameType === 'event' ? '/eventos' : '/rankings'
  const eventPoints = eventOutcome?.eventPointsAdded ?? 0
  const eventLimit = eventOutcome?.dailyLimitReached && eventPoints === 0
  const streak = hasReward ? rewardOutcome?.newStreak : undefined

  return <MatchResultStage tone={tone} mode={guestTrial ? 'PARTIDA EXPERIMENTAL' : resultModeLabels[theme]} theme={theme} arena={arena} matchKey={gameId}>
    <main className={s.main}>
      <div className={s.spotlight}>
        <ResultHero theme={theme} tone={tone} title={title} caption={caption} score={gameType === 'event' ? eventOutcome?.eventPointsAdded ?? result.correct * 100 : result.score} matchKey={gameId} category={categoryTitle} />
        <section className={s.metrics} aria-label="Estatísticas da partida">
          <div className={`${s.panel} ${s.metric}`}><CheckCircle2/><div><small>Respostas certas</small><b>{result.correct} <span>/ {result.total}</span></b></div></div>
          <div className={`${s.panel} ${s.metric}`}><Target/><div style={{flex:1}}><small>Precisão</small><b aria-label={`${accuracy}%`}>{animatedAccuracy}%</b><div className={s.accuracyBar} role="progressbar" aria-label="Precisão" aria-valuenow={accuracy} aria-valuemax={100}><i style={{width:`${accuracy}%`}}/></div></div></div>
        </section>
      </div>
      <div className={s.side}>
        <section className={s.rewards} aria-label="Recompensas da partida">
          <div className={`${s.panel} ${s.reward}`}><Zap aria-hidden="true"/><div><b>+{num(animatedXp)}</b><small>{guestTrial ? 'XP de demonstração' : hasReward ? 'XP ganho' : 'XP estimado'}</small></div></div>
          <div className={`${s.panel} ${s.reward}`} title={hasReward ? 'Saldo virtual: '+num(rewardOutcome!.newTotalCoins)+' Açordas' : undefined}><Coins aria-hidden="true"/><div><b>+{num(animatedCoins)}</b><small>{guestTrial ? 'Acordas de demonstração' : hasReward ? 'Açordas' : 'Açordas estimadas'}</small></div></div>
          <div className={`${s.panel} ${s.reward}`}><Flame aria-hidden="true"/><div><b>{streak !== undefined ? `${streak} ${streak === 1 ? 'dia' : 'dias'}` : `${result.bestStreak}×`}</b><small>{streak !== undefined ? 'Sequência' : 'Melhor série'}</small></div></div>
        </section>
        <section className={`${s.panel} ${s.evolution}`} data-level-up={reachedNewLevel} aria-label="A tua evolução">
          <div className={s.evolutionHeader}><span>{guestTrial ? 'EVOLUÇÃO SIMULADA' : 'O TEU PROGRESSO'}</span><strong>{num(displayedXp)} XP total</strong></div>
          <div className={s.evolutionRow}>
            <div className={s.levelBadge}>{prog.currentLevel.level}</div>
            <div className={s.evolutionBody}>
              <div className={s.evolutionTitle}><span><small>{reachedNewLevel ? 'NOVA PATENTE' : 'PATENTE NACIONAL'}</small><b>{prog.currentLevel.cleanTitle}</b></span><span className={s.nextLevel}>{prog.isMaxLevel ? 'Nível máximo' : `Faltam ${num(prog.xpRemaining)} XP`}</span></div>
              <div className={s.progressTrack} role="progressbar" aria-label="Progresso da patente" aria-valuenow={Math.round(prog.progressPercentage)} aria-valuemin={0} aria-valuemax={100}><span style={{width:`${prog.progressPercentage}%`}}/></div>
            </div>
          </div>
          {hasReward && <Link href="/jornada" className={`${s.evolutionRow} ${s.journeyRow}`} data-journey-pocket>
            <div className={s.journeyBadge}><Crown aria-hidden="true"/></div>
            <div className={s.evolutionBody}>
              <div className={s.evolutionTitle}><span><small>JORNADA NACIONAL</small><b>Nível {journey.level}<em> / {JOURNEY_MAX.toLocaleString('pt-PT')}</em></b></span><span className={s.nextLevel}>{masteryAdded>0 ? `+${masteryAdded} na maestria` : journey.level===JOURNEY_MAX ? 'Concluída' : `Faltam ${num(journey.remaining)} XP`}</span></div>
              <div className={s.progressTrack} role="progressbar" aria-label="Progresso da Jornada Nacional" aria-valuenow={Math.round(journey.percent)} aria-valuemin={0} aria-valuemax={100}><span style={{width:`${journey.percent}%`}}/></div>
            </div><ChevronRight className={s.journeyArrow} aria-hidden="true"/>
          </Link>}
        </section>
        {gameType === 'event' && eventOutcome && <div className={`${s.panel} ${s.event}`} data-team={eventOutcome.team ?? undefined}><Flag/><div><b>{eventOutcome.teamName || (eventOutcome.team === 'porto' ? 'Invicta & Dragões' : eventOutcome.team === 'lisboa' ? 'Capital & Águias' : 'Coroa de Portugal')}</b><small>{eventLimit ? `Limite diário atingido (${eventOutcome.maxDailyMatches ?? 10}). XP e moedas continuam a contar.` : eventOutcome.team ? `+${num(eventOutcome.teamPointsAdded ?? eventPoints)} pts para a equipa${eventOutcome.dailyMatchesToday ? ` · ${eventOutcome.dailyMatchesToday}/${eventOutcome.maxDailyMatches ?? 10} hoje` : ''}` : eventOutcome.dailyMatchesToday ? `${eventOutcome.dailyMatchesToday}/${eventOutcome.maxDailyMatches ?? 10} partidas hoje` : 'Resultado contabilizado no evento'}</small></div>{<strong>+{num(eventPoints)} PTS</strong>}</div>}
        {!!details.length && <button className={s.detailButton} type="button" onClick={() => setDetail(0)}><Gift/> {details.length} {details.length === 1 ? 'nova recompensa desbloqueada' : 'novas recompensas desbloqueadas'} <ChevronRight/></button>}
        {guestTrial ? <div className={s.status} role="status"><AlertCircle/> Partida experimental. XP, Acordas e classificação não são guardados.</div> : savingReward ? <div className={s.status} data-state="pending" role="status"><RefreshCw className="animate-spin"/> A guardar o progresso no servidor…</div> : syncError ? <div className={s.status} data-state="error" role="alert"><AlertCircle/> Resultado por sincronizar {onGameEnd && <button type="button" onClick={() => void onGameEnd(gameId, result)}>Tentar novamente</button>}</div> : hasReward ? <div className={s.status} role="status"><CheckCircle2/> Progresso guardado</div> : <div className={s.status} data-state="pending" role="status"><AlertCircle/> Recompensas ainda por confirmar</div>}
      </div>
    </main>
    <footer className={s.actions}>
      {guestTrial ? <Link className={s.primaryButton} href="/entrar?mode=register&redirect=%2Fjogar"><Sparkles/> Cria a tua conta gratuita <ChevronRight/></Link> : <button type="button" className={s.primaryButton} onClick={onReplay || onRestart} disabled={!onReplay && !onRestart}><RotateCcw/> {gameType === 'event' ? 'Voltar à Coroa' : 'Jogar novamente'} <ChevronRight/></button>}
      <div className={s.actionRow}>
        {guestTrial ? <button className={s.secondaryButton} type="button" onClick={onRestart}><RotateCcw/> Repetir</button> : <Link className={s.secondaryButton} href={rankingHref}><Trophy/> {gameType === 'event' ? 'Ranking evento' : 'Ranking'}</Link>}
        <Link className={s.secondaryButton} href="/jogar"><ArrowLeft/> Jogar</Link>
        {onExit ? <button className={s.secondaryButton} type="button" onClick={onExit}><Home/> Menu</button> : <Link className={s.secondaryButton} href="/"><Home/> Menu</Link>}
      </div>
    </footer>
    {activeDetail && <div className={s.detailOverlay} role="dialog" aria-modal="true" aria-label="Recompensas desbloqueadas" onKeyDown={e => { if (e.key === 'Escape') setDetail(null) }}>
      <div className={`${s.panel} ${s.detailCard}`}>
        <span className={s.detailIndex}>{activeDetail.kind.toUpperCase()} · {(detail ?? 0) + 1}/{details.length}</span>
        {activeDetail.achievement ? <Trophy className={s.detailIcon}/> : <Sparkles className={s.detailIcon}/>}
        <h2>{activeDetail.title}</h2><p>{activeDetail.text}</p>
        {activeDetail.achievement && <Link href="/perfil?tab=conquistas" className={s.secondaryButton} style={{width:'100%'}}>Ver conquista no perfil <ChevronRight/></Link>}
        <div className={s.actionRow}><button className={s.secondaryButton} type="button" disabled={detail === 0} onClick={() => setDetail(v => Math.max(0, (v ?? 0) - 1))}><ArrowLeft/> Anterior</button><button className={s.secondaryButton} type="button" autoFocus onClick={() => setDetail(null)}><X/> Fechar</button><button className={s.secondaryButton} type="button" disabled={detail === details.length - 1} onClick={() => setDetail(v => Math.min(details.length - 1, (v ?? 0) + 1))}>Seguinte <ArrowRight/></button></div>
      </div>
    </div>}
  </MatchResultStage>
}
