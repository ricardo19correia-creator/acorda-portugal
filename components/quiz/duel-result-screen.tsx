'use client'
import { usePresenterVoice } from '@/hooks/use-presenter-voice'
import { presenterLine } from '@/lib/presenter'

import React, { type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowLeft, Coins, Crown, RefreshCw, RotateCcw, Shield, Swords, Zap, CheckCircle2 } from 'lucide-react'
import { PlayerAvatar } from '@/components/player-avatar'
import type { DuelDocument, DuelPlayerData, DuelRewardResult } from '@/lib/duel'
import type { UserProfile } from '@/lib/game-data'
import { calculateLevelProgress } from '@/lib/progression'
import { MatchResultStage, ResultDuelHero, useResultCount, resultStyles as s, type ResultTone } from './match-result-stage'

const num = (n: number) => n.toLocaleString('pt-PT')

function DuelPlayer({ player, uid, winner, profile, total, matchKey }: { player?: DuelPlayerData | null; uid: string; winner?: string | null; profile?: UserProfile | null; total: number; matchKey: string }) {
  const score = useResultCount(player?.score ?? 0, matchKey, 0, 250)
  const own = player?.uid === uid
  const won = !!winner && winner === player?.uid
  return <div className={`${s.panel} ${s.duelPlayer}`} data-winner={won}>
    <div style={{position:'relative'}}><PlayerAvatar profile={own ? profile : undefined} playerId={player?.uid} photoURL={player?.photoURL || player?.avatarUrl || player?.avatar} displayName={player?.displayName || 'Adversário'} isCurrentUser={own} size="sm" activeFrame={player?.equippedFrame ?? (own ? profile?.equippedFrame : undefined)} showBadge={false}/>{won && <Crown size={16} color="#ffdc80" style={{position:'absolute',right:-5,top:-5,filter:'drop-shadow(0 0 5px #ffb31f)'}}/>}</div>
    <b>{player?.displayName || 'Adversário'} {own ? '· TU' : ''}</b>
    <small>Nível {player?.level || 1} · {player?.district || 'Portugal'}</small>
    <strong aria-label={`${player?.score ?? 0} pontos`}>{num(score)}</strong><small>{player?.correctCount ?? 0}/{total} certas · PTS</small>
  </div>
}

export function DuelResultScreen({ duel, uid, profile, me, reward, rewardError, claiming, rematchLoading, onClaim, onRequest, onAccept, onDecline, onSearch, arena, children }: {
  duel: DuelDocument; uid: string; profile?: UserProfile | null; me?: DuelPlayerData | null; reward?: DuelRewardResult | null; rewardError?: string | null; claiming: boolean; rematchLoading: boolean; onClaim: () => void; onRequest: () => void; onAccept: () => void; onDecline: () => void; onSearch: () => void; arena?: string; children?: ReactNode
}) {
  const winner = duel.winnerUid === uid
  const draw = duel.winnerUid === null
  const confirmedWinner = !!duel.winnerUid
  const tone: ResultTone = winner ? 'gold' : draw || !confirmedWinner ? 'jade' : 'ember'
  const title = winner ? 'VITÓRIA!' : draw ? 'EMPATE!' : confirmedWinner ? 'DERROTA' : 'DUELO CONCLUÍDO'
  const forfeit = duel.winnerReason === 'opponent_forfeit' || duel.winnerReason === 'surrender' || duel.winnerReason === 'abandon' || !!duel.abandonedBy
  const caption = forfeit ? winner ? 'O adversário abandonou. Vitória atribuída.' : confirmedWinner ? 'Vitória atribuída ao adversário por abandono.' : 'O duelo terminou.' : winner ? 'Dominaste a arena nacional!' : draw ? 'Lado a lado até à última questão.' : confirmedWinner ? 'Levanta-te. A revanche é tua para conquistar.' : 'O resultado da arena está a ser confirmado.'
  const total = duel.questions?.length || 10
  const answers = me?.answers ?? []
  const correct = me?.correctCount ?? 0
  const wrong = answers.filter(a => a.status === 'WRONG' || (a.selectedOption !== null && !a.isCorrect)).length
  const timeouts = answers.filter(a => a.status === 'TIMEOUT' || a.selectedOption === null).length + Math.max(0, total - answers.length)
  const acc = Math.round(correct / total * 100)
  const avg = answers.length ? (answers.reduce((v,a) => v + (a.timeSpentSeconds || 0), 0) / answers.length).toFixed(1) : '0.0'
  const xp = useResultCount(reward?.newXp ?? profile?.xp ?? 0, duel.id, reward?.oldXp ?? profile?.xp ?? 0, 350)
  const earned = useResultCount(reward?.xp ?? 0, duel.id, 0, 450)
  const coins = useResultCount(reward?.euros ?? 0, duel.id, 0, 550)
  const prog = calculateLevelProgress(xp)
  const levelUp = !!reward?.leveledUp && prog.currentLevel.level >= reward.newLevel
  const incoming = duel.rematch?.status === 'pending' && duel.rematch.toUid === uid
  const outgoing = duel.rematch?.status === 'pending' && duel.rematch.fromUid === uid
  const declined = duel.rematch?.status === 'declined' && duel.rematch.fromUid === uid
  usePresenterVoice({line:presenterLine(winner?'win':draw?'draw':confirmedWinner?'loss':'finished','',0),speechKey:duel.id+':result',enabled:true})
  return <MatchResultStage tone={tone} mode="MODO LIVRE · NÃO CLASSIFICATIVO" arena={arena} matchKey={duel.id}>
    <main className={s.main}>
      <div className={s.duelSpotlight}>
        <ResultDuelHero tone={tone} title={title} caption={caption}/>
        <div className={s.duelPlayers}><DuelPlayer player={duel.playerA} uid={uid} winner={duel.winnerUid} profile={profile} total={total} matchKey={duel.id}/><DuelPlayer player={duel.playerB} uid={uid} winner={duel.winnerUid} profile={profile} total={total} matchKey={duel.id}/></div>
      </div>
      <div className={s.side}>
        <section className={s.duelStats} aria-label="As tuas estatísticas">{[{v:`${correct}/${total}`,l:'Certas'},{v:wrong,l:'Erros'},{v:timeouts,l:'Tempo esg.'},{v:`${acc}%`,l:'Precisão'},{v:`${avg}s`,l:'Tempo médio'}].map(i => <div key={i.l} className={`${s.panel} ${s.duelStat}`}><b>{i.v}</b><small>{i.l}</small></div>)}</section>
        <section className={`${s.panel} ${s.progress}`} aria-label="Progressão de experiência">
          <div className={s.progressTop}><div className={s.levelBadge}>{prog.currentLevel.level}</div><div className={s.levelText}><small>{levelUp ? 'NOVA PATENTE' : 'Patente nacional'}</small><b>{prog.currentLevel.cleanTitle}</b>{levelUp && <span className={s.levelUp}>↑ Subiste de nível!</span>}</div><div className={s.xpGain}><small>Experiência</small>{reward ? (reward.xp>0 ? 'Confirmada' : 'Sem ganhos') : '—'}</div></div>
          <div className={s.progressTrack} role="progressbar" aria-label="Progresso de nível" aria-valuenow={Math.round(prog.progressPercentage)} aria-valuemax={100}><span style={{width:`${prog.progressPercentage}%`}}/></div>
          <div className={s.progressNums}><b>{num(xp)} XP</b><span>{prog.isMaxLevel ? 'Nível máximo' : `${num(prog.xpRemaining)} XP para nível ${prog.nextLevel?.level}`}</span></div>
        </section>
        {reward && (reward.xp>0||reward.euros>0) && <div className={s.rewards}><div className={`${s.panel} ${s.reward}`}><Zap/><div><b>+{num(earned)}</b><small>XP atribuído</small></div></div><div className={`${s.panel} ${s.reward}`}><Coins/><div><b>+{num(coins)}</b><small>Açordas</small></div></div><div className={`${s.panel} ${s.reward}`}><Shield/><div><b>{prog.currentLevel.level}</b><small>Patente</small></div></div></div>}
        <div className={s.status} data-state={reward ? 'saved' : rewardError ? 'error' : 'pending'} role="status">{reward ? <><CheckCircle2/> {reward.xp>0||reward.euros>0?'Resultado histórico confirmado':'Resultado livre confirmado · sem recompensas'}</> : rewardError ? <>Resultado por sincronizar <button type="button" disabled={claiming} onClick={onClaim}><RefreshCw/> Tentar novamente</button></> : <><RefreshCw className="animate-spin"/> A confirmar resultado…</>}</div>
        {(incoming || outgoing || declined) && <div className={`${s.panel} ${s.rematch}`} role="status">{incoming ? <><span>{duel.rematch?.fromName} pediu revanche!</span><button type="button" disabled={rematchLoading} onClick={onAccept}>Aceitar</button><button type="button" disabled={rematchLoading} onClick={onDecline}>Recusar</button></> : outgoing ? 'A aguardar resposta à revanche…' : 'Revanche recusada. Procura outro adversário.'}</div>}
      </div>
    </main>
    <footer className={s.actions}>
      <button className={s.primaryButton} type="button" disabled={rematchLoading || duel.rematch?.status === 'pending'} onClick={onRequest}><Swords/> {duel.rematch?.status === 'pending' ? 'Revanche pendente' : 'Pedir revanche'}</button>
      <div className={s.actionRow} style={{gridTemplateColumns:'1fr 1fr'}}><button className={s.secondaryButton} type="button" onClick={onSearch}><RotateCcw/> Outro adversário</button><Link className={s.secondaryButton} href="/jogar"><ArrowLeft/> Central de jogo</Link></div>
    </footer>{children}
  </MatchResultStage>
}
