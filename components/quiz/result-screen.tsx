'use client'
import { JourneyPocket } from '@/components/journey/JourneyPocket'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { Trophy, Flame, Sparkles, Coins, RotateCcw, ArrowLeft, ArrowRight, CheckCircle2, AlertCircle, RefreshCw, Target, Home, Gift, ChevronRight, Flag, X, Zap } from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { calculateLevelProgress } from '@/lib/progression'
import type { MatchRewardOutcome } from '@/lib/xp-service'
import { MatchResultStage, ResultHero, useResultCount, resultStyles as s, type ResultTone } from './match-result-stage'

export type QuizResult = { score: number; correct: number; total: number; xp: number; euros: number; bestStreak: number }
type LevelUpInfo = { from: number; to: number }
type EventOutcome = { success?: boolean; eventPointsAdded?: number; dailyMatchesToday?: number; maxDailyMatches?: number; dailyLimitReached?: boolean; message?: string; team?: 'porto' | 'lisboa' | null; teamName?: string; teamPointsAdded?: number }
const num = (n: number) => n.toLocaleString('pt-PT')

export function ResultScreen({ result, gameId, onReplay, onRestart, onGameEnd, levelUpInfo, rewardOutcome, savingReward, syncError, categoryTitle, onExit, eventOutcome, gameType = 'normal', eventId, eventSlug, arena }: {
  result: QuizResult; gameId: string; onReplay?: () => void; onRestart?: () => void; onGameEnd?: (gameId: string, result: QuizResult) => Promise<void>; levelUpInfo?: LevelUpInfo; rewardOutcome?: MatchRewardOutcome | null; savingReward?: boolean; syncError?: string | null; categoryTitle?: string; difficultyLabel?: string; answers?: unknown; onExit?: () => void; gameType?: 'normal' | 'event' | '1v1' | 'multiplayer'; eventId?: string | null; eventSlug?: string | null; eventOutcome?: EventOutcome | null; arena?: string
}) {
  const accuracy = result.total > 0 ? Math.max(0, Math.min(100, Math.round(result.correct / result.total * 100))) : 0
  const tone: ResultTone = accuracy >= 80 ? 'gold' : accuracy >= 50 ? 'jade' : 'ember'
  const title = accuracy >= 80 ? 'EXIBIÇÃO BRUTAL!' : accuracy >= 50 ? 'GRANDE PARTIDA!' : 'NUNCA DESISTAS!'
  const caption = accuracy >= 80 ? 'Portugal está contigo. O próximo desafio espera-te.' : accuracy >= 50 ? 'Cada resposta aproxima-te da elite nacional.' : 'Uma batalha não define um campeão. Volta mais forte.'
  const {user, profile} = useAuth()
  const cachedXp = user && profile?.uid === user.uid ? profile.xp : 0
  const [detail, setDetail] = useState<number | null>(null)
  const hasReward = !!rewardOutcome && !syncError
  const xpEarned = rewardOutcome?.xpEarned ?? result.xp
  const coinsEarned = rewardOutcome?.coinsEarned ?? result.euros
  const displayedXp = useResultCount(hasReward ? Math.max(rewardOutcome!.newTotalXp, cachedXp) : cachedXp, gameId, hasReward ? rewardOutcome!.oldXp : cachedXp, 390)
  const displayedCoins = useResultCount(rewardOutcome?.newTotalCoins ?? 0, gameId, rewardOutcome?.oldCoins ?? 0, 550)
  const animatedXp = useResultCount(xpEarned, gameId, 0, 440)
  const animatedCoins = useResultCount(coinsEarned, gameId, 0, 560)
  const animatedAccuracy = useResultCount(accuracy, gameId, 0, 240)
  const prog = calculateLevelProgress(displayedXp)
  const levelUp = hasReward && (!!rewardOutcome?.leveledUp || !!(levelUpInfo && levelUpInfo.to > levelUpInfo.from))
  const reachedNewLevel = levelUp && prog.currentLevel.level >= (rewardOutcome?.newLevel ?? levelUpInfo?.to ?? 0)
  const details = [
    ...(rewardOutcome?.completedMissions ?? []).map(m => ({ id: `mission-${m.id}`, title: m.title, kind: 'Missão concluída', text: m.reward, achievement: false })),
    ...(rewardOutcome?.unlockedAchievements ?? []).map(a => ({ id: `achievement-${a.id}`, title: a.title, kind: 'Conquista desbloqueada', text: a.description ?? 'Já está disponível no teu perfil.', achievement: true })),
  ]
  const activeDetail = detail === null ? null : details[detail]
  useEffect(() => { setDetail(null) }, [gameId])
  const isPortoLisboa = eventId === 'porto-lisboa-duelo' || eventSlug?.includes('porto-lisboa') || eventOutcome?.team === 'porto' || eventOutcome?.team === 'lisboa' || (typeof window !== 'undefined' && /porto-(?:vs-)?lisboa/.test(window.location.search))
  const rankingHref = gameType === 'event' && eventOutcome ? isPortoLisboa ? '/eventos/porto-vs-lisboa' : '/eventos' : '/#ranking'
  const eventPoints = eventOutcome?.eventPointsAdded ?? 0
  const eventLimit = eventOutcome?.dailyLimitReached && eventPoints === 0
  const streak = hasReward ? rewardOutcome?.newStreak : undefined

  return <MatchResultStage tone={tone} mode={gameType === 'event' ? 'EVENTO OFICIAL' : 'PARTIDA SOLO'} arena={arena} matchKey={gameId}>
    <main className={s.main}>
      <div className={s.spotlight}>
        <ResultHero tone={tone} title={title} caption={caption} score={result.score} matchKey={gameId} />
        <section className={s.metrics} aria-label="Estatísticas da partida">
          <div className={`${s.panel} ${s.metric}`}><CheckCircle2/><div><small>Respostas certas</small><b>{result.correct} <span>/ {result.total}</span></b></div></div>
          <div className={`${s.panel} ${s.metric}`}><Target/><div style={{flex:1}}><small>Precisão</small><b aria-label={`${accuracy}%`}>{animatedAccuracy}%</b><div className={s.accuracyBar} role="progressbar" aria-label="Precisão" aria-valuenow={accuracy} aria-valuemax={100}><i style={{width:`${accuracy}%`}}/></div></div></div>
        </section>
      </div>
      <div className={s.side}>
        <section className={`${s.panel} ${s.progress}`} data-level-up={reachedNewLevel} aria-label="Progressão de experiência">
          <div className={s.progressTop}>
            <div className={s.levelBadge}>{prog.currentLevel.level}</div>
            <div className={s.levelText}><small>{reachedNewLevel ? 'NOVA PATENTE' : 'Patente nacional'}</small><b>{prog.currentLevel.cleanTitle}</b>{reachedNewLevel && <span className={s.levelUp}>↑ Subiste de nível!</span>}</div>
            <div className={s.xpGain}><small>Experiência {hasReward ? 'ganha' : 'estimada'}</small>+{num(animatedXp)} XP</div>
          </div>
          <div className={s.progressTrack} role="progressbar" aria-label="Progresso de nível" aria-valuenow={Math.round(prog.progressPercentage)} aria-valuemax={100}><span style={{width:`${prog.progressPercentage}%`}}/></div>
          <div className={s.progressNums}><b>{num(displayedXp)} XP</b><span>{prog.isMaxLevel ? 'Nível máximo' : `${num(prog.xpRemaining)} XP para nível ${prog.nextLevel?.level}`}</span></div>
        </section>
        {hasReward && rewardOutcome && <JourneyPocket xp={rewardOutcome.newTotalXp} advances={rewardOutcome.masteryAdvancements?.reduce((sum,a)=>sum+a.added,0)}/>}
        <section className={s.rewards} aria-label="Recompensas da partida">
          <div className={`${s.panel} ${s.reward}`}><Zap/><b>+{num(animatedXp)}</b><small>{hasReward ? 'XP ganho' : 'XP estimado'}</small></div>
          <div className={`${s.panel} ${s.reward}`}><Coins/><b>+€{num(animatedCoins)}</b><small>{hasReward ? 'Moeda de jogo' : 'Moeda estimada'}</small>{hasReward && <em>Saldo €{num(displayedCoins)}</em>}</div>
          <div className={`${s.panel} ${s.reward}`}><Flame/><b>{streak !== undefined ? `${streak} ${streak === 1 ? 'dia' : 'dias'}` : `${result.bestStreak}×`}</b><small>{streak !== undefined ? 'Sequência diária' : 'Melhor série'}</small>{hasReward && rewardOutcome && rewardOutcome.newStreak > rewardOutcome.oldStreak && <em>+1 hoje!</em>}</div>
        </section>
        {gameType === 'event' && eventOutcome && (eventPoints > 0 || eventLimit) && <div className={`${s.panel} ${s.event}`} data-team={eventOutcome.team ?? undefined}><Flag/><div><b>{eventOutcome.teamName || (eventOutcome.team === 'porto' ? 'Invicta & Dragões' : eventOutcome.team === 'lisboa' ? 'Capital & Águias' : 'Portugal em Jogo')}</b><small>{eventLimit ? `Limite diário atingido (${eventOutcome.maxDailyMatches ?? 10}). XP e moedas continuam a contar.` : eventOutcome.team ? `+${num(eventOutcome.teamPointsAdded ?? eventPoints)} pts para a equipa${eventOutcome.dailyMatchesToday ? ` · ${eventOutcome.dailyMatchesToday}/${eventOutcome.maxDailyMatches ?? 10} hoje` : ''}` : eventOutcome.dailyMatchesToday ? `${eventOutcome.dailyMatchesToday}/${eventOutcome.maxDailyMatches ?? 10} partidas hoje` : 'Resultado contabilizado no evento'}</small></div>{eventPoints > 0 && <strong>+{num(eventPoints)} PTS</strong>}</div>}
        {!!details.length && <button className={s.detailButton} type="button" onClick={() => setDetail(0)}><Gift/> {details.length} {details.length === 1 ? 'nova recompensa desbloqueada' : 'novas recompensas desbloqueadas'} <ChevronRight/></button>}
        {savingReward ? <div className={s.status} data-state="pending" role="status"><RefreshCw className="animate-spin"/> A guardar o progresso no servidor…</div> : syncError ? <div className={s.status} data-state="error" role="alert"><AlertCircle/> Resultado por sincronizar {onGameEnd && <button type="button" onClick={() => void onGameEnd(gameId, result)}>Tentar novamente</button>}</div> : hasReward ? <div className={s.status} role="status"><CheckCircle2/> XP, nível e moedas confirmados no perfil</div> : <div className={s.status} data-state="pending" role="status"><AlertCircle/> Recompensas ainda por confirmar</div>}
      </div>
    </main>
    <footer className={s.actions}>
      <button type="button" className={s.primaryButton} onClick={onReplay || onRestart} disabled={!onReplay && !onRestart}><RotateCcw/> Jogar novamente <ChevronRight/></button>
      <div className={s.actionRow}>
        <Link className={s.secondaryButton} href={rankingHref}><Trophy/> {gameType === 'event' && eventOutcome ? 'Ranking evento' : 'Ranking'}</Link>
        <Link className={s.secondaryButton} href="/jogar"><ArrowLeft/> Central de jogo</Link>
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
