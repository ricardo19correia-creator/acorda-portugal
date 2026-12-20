'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Calendar, Clock, Crown, Flag, Medal, RefreshCw, ShieldCheck, Target, Trophy, Zap } from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { PlayerAvatar } from '@/components/player-avatar'
import { COROA_EVENT, COROA_EVENT_ID, getEventCountdown, getEventStatus, getEventStatusLabel, type EventParticipant, type OfficialEventConfig, type EventClosureSnapshot } from '@/lib/events-service'
import { safeRandomUUID } from '@/lib/utils'
import styles from './events/crown-event.module.css'
import { FuturoTeaser } from './events/futuro-teaser'

type EventData = {
  success: boolean; event: OfficialEventConfig; ranking: EventParticipant[]; userProgress: EventParticipant | null
  userRankPosition: number | null; attemptsToday?: number; totalParticipants?: number
  finalSnapshot?: EventClosureSnapshot | null; serverTimestampMs: number; fallback?: boolean
}
const fmt = (n: number) => n.toLocaleString('pt-PT')
const two = (n: number) => String(n).padStart(2, '0')
const ranks = ['Ouro', 'Prata', 'Bronze']
const xp = [5000, 3000, 2000]

export function Events({ archived = false }: { archived?: boolean }) {
  const { user, authResolved } = useAuth()
  const router = useRouter()
  const [data, setData] = useState<EventData | null>(null)
  const [error, setError] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [offset, setOffset] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    let alive = true
    let pending = false
    setData(null)
    setError(false)
    const sync = async () => {
      if (pending) return
      pending = true
      try {
        const token = user ? await user.getIdToken() : null
        const start = Date.now()
        const res = await fetch('/api/events?eventId=' + COROA_EVENT_ID, {cache:'no-store', headers: token ? {Authorization: 'Bearer ' + token} : {}})
        const result: EventData = await res.json()
        if (!res.ok || !result.success || result.fallback || result.event?.id !== COROA_EVENT_ID) throw new Error('Evento indisponível')
        if (!alive) return
        setOffset(result.serverTimestampMs - (start + Date.now()) / 2)
        setData(result)
        setError(false)
      } catch {
        if (alive) setError(true)
      } finally { pending = false }
    }
    void sync()
    const timer = setInterval(sync, 15000)
    const focus = () => { if (!document.hidden) void sync() }
    document.addEventListener('visibilitychange', focus)
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', focus) }
  }, [user, refresh])
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer) }, [])
  const event = data?.event || COROA_EVENT
  const serverNow = new Date(now + offset)
  const state = getEventStatus(event, serverNow)
  const countdown = getEventCountdown(event, serverNow)
  const used = Math.min(event.rules.maxDailyMatches, data?.attemptsToday || 0)
  const remaining = Math.max(0, event.rules.maxDailyMatches - used)
  const active = !archived && state === 'active' && event.published !== false && event.enabled !== false && event.registrationPaused !== true
  const prize = event.rewards.reduce((sum,r) => sum + r.acordas, 0)
  const ranked = data?.ranking || []
  const start = () => {
    if (!active || error || !data || !authResolved || remaining === 0) return
    if (!user) { router.push('/entrar?redirect=/eventos'); return }
    const query = new URLSearchParams({cat:'portugal-em-jogo', gameType:'event', eventId: COROA_EVENT_ID, eventSlug:'coroa-de-portugal', game:safeRandomUUID(), arena:'arena_sala_do_trono'})
    router.push('/jogar?' + query.toString())
  }
  return <div className={styles.page}>
    <header className={styles.heading}>
      <div><p className={styles.eyebrow}><Flag size={14}/> EVENTOS OFICIAIS</p><h1>O palco dos campeões</h1></div>
      <span className={styles.season}>TEMPORADA <b>01</b></span>
    </header>
    {!archived && <FuturoTeaser />}
    <section className={styles.hero} aria-label="Coroa de Portugal">
      <div className={styles.heroArt}/><div className={styles.heroAura}/>
      <div className={styles.heroCopy}>
        <div className={styles.heroMeta}><span data-active={active} className={styles.status}><i/> {archived ? 'Arquivado' : data ? event.registrationPaused===true?'Participação em pausa':getEventStatusLabel(state) : 'A sincronizar'}</span><span>EVENTO FUNDADOR</span></div>
        <div className={styles.kicker}>UMA NAÇÃO · UM CAMPEÃO</div>
        <h2>COROA DE<br/><em>PORTUGAL</em></h2>
        <p>O teu conhecimento é a tua glória. Conquista o topo da classificação nacional e grava o teu nome na história do jogo.</p>
        <div className={styles.date}><Calendar size={15}/> {new Date(event.startDate).toLocaleDateString('pt-PT',{day:'numeric',month:'short',timeZone:'Europe/Lisbon'})} – {new Date(Date.parse(event.endDate)-1).toLocaleDateString('pt-PT',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Lisbon'})} <span>• Hora de Portugal</span></div>
      </div>
      <div className={styles.heroCrown} aria-hidden="true"><div className={styles.orbit}/><img src="/images/events/coroa-2026.svg" alt="" /><span>01</span></div>
      <div className={styles.bottomHero}>
        <div className={styles.countdown}><small>{archived ? 'EVENTO ARQUIVADO' : state === 'upcoming' ? 'COMEÇA EM' : active || event.registrationPaused===true&&state==='active' ? 'TERMINA EM' : 'COMPETIÇÃO ENCERRADA'}</small>
          <div className={styles.digits}>{[[countdown?.days,'D'],[countdown?.hours,'H'],[countdown?.minutes,'M'],[countdown?.seconds,'S']].map(([value,label])=><div key={String(label)}><strong>{two(Number(value || 0))}</strong><span>{label}</span></div>)}</div>
        </div>
        <button className={styles.play} type="button" disabled={!data || error || !active || !authResolved || (Boolean(user) && remaining === 0)} onClick={start}>
          <div><b>{!data || error ? 'A sincronizar…' : !active ? event.registrationPaused===true?'Participação em pausa':'Evento não disponível' : !user ? 'Entrar para competir' : remaining === 0 ? 'Limite de hoje atingido' : 'Disputar a coroa'}</b><small>{active && user ? remaining + ' tentativas disponíveis hoje' : active ? 'Participação gratuita' : 'Consulta a classificação'}</small></div><ArrowRight size={24}/>
        </button>
      </div>
    </section>
    {error && <div className={styles.notice} role="alert">Não foi possível sincronizar o evento. <button onClick={()=>setRefresh(n=>n+1)}><RefreshCw size={14}/> Tentar novamente</button></div>}
    <section className={styles.stats} aria-label="O teu progresso">
      <div><Target/><small>PONTOS DA COROA</small><strong>{user ? fmt(data?.userProgress?.eventPoints || 0) : '—'}</strong></div>
      <div><Medal/><small>POSIÇÃO NACIONAL</small><strong>{user && data?.userRankPosition ? data.userRankPosition + '.º' : '—'}</strong></div>
      <div><Clock/><small>TENTATIVAS DE HOJE</small><strong>{user && data ? used + '/' + event.rules.maxDailyMatches : '—'}</strong><div className={styles.attemptMeter}>{Array.from({length: event.rules.maxDailyMatches},(_,i)=><i key={i} data-used={Boolean(user) && i<used}/>)}</div></div>
    </section>
    <section className={styles.section}>
      <div className={styles.sectionTop}><div><p className={styles.eyebrow}>O PÓDIO DA GLÓRIA</p><h3>Recompensas reais</h3></div><div className={styles.pool}><Trophy size={18}/><b>{fmt(prize)}</b><small>ACORDAS EM PRÉMIOS</small></div></div>
      <div className={styles.prizes}>{[...event.rewards].sort((a,b)=>a.position-b.position).map((reward)=><article className={styles.prize} key={reward.position} data-rank={reward.position}>
        <span className={styles.place}>{String(reward.position).padStart(2,'0')} · {ranks[reward.position-1]}</span>
        <div className={styles.medallion}><img src="/images/events/coroa-2026.svg" alt="" /></div>
        <h4>{reward.title}</h4><strong>{fmt(reward.acordas)} <small>ACORDAS</small></strong><div className={styles.rewardExtra}>+ {fmt(xp[reward.position-1] || 0)} XP<br/>{reward.trophyName}</div>
      </article>)}</div>
      <p className={styles.note}><ShieldCheck size={16}/> Prémios atribuídos automaticamente após a validação da classificação final.</p>
    </section>
    <section className={styles.section}>
      <div className={styles.sectionTop}><div><p className={styles.eyebrow}>CLASSIFICAÇÃO NACIONAL</p><h3>Quem lidera Portugal?</h3></div><span className={styles.sync}><i/> {error?'Sem ligação':data?'Atualizado':'A carregar'}</span></div>
      {ranked.length > 0 ? <div className={styles.ranking}>{ranked.map((p,i)=><div className={styles.row} key={p.userId} data-mine={p.userId===user?.uid}>
        <b className={styles.rankNo} data-top={i<3}>{i+1}</b><PlayerAvatar size="sm" playerId={p.userId} src={p.avatar || p.photoURL || undefined} name={p.displayName} showBadge={false}/>
        <div className={styles.player}><b>{p.displayName}{p.userId===user?.uid ? ' · Tu' : ''}</b><small>{p.district || p.distrito || 'Distrito não indicado'} · {p.countedMatches || 0} partidas</small></div><strong>{fmt(p.eventPoints)} <small>PTS</small></strong>
      </div>)}</div> : <div className={styles.empty}><Trophy size={32}/><b>{data ? 'A história ainda está por escrever' : 'A carregar classificação'}</b><span>{data ? 'Sê o primeiro a conquistar pontos na Coroa.' : 'A sincronizar com o servidor.'}</span></div>}
      {data && ranked.length>0 && <p className={styles.note}>{fmt(data.totalParticipants || ranked.length)} jogadores classificados · atualização automática.</p>}
      {data?.finalSnapshot?.rewardDistributionStatus === 'completed' && <p className={styles.note}><ShieldCheck size={16}/> Classificação final validada. Prémios atribuídos.</p>}
    </section>
    <section className={styles.section}>
      <div className={styles.sectionTop}><div><p className={styles.eyebrow}>JOGO LIMPO</p><h3>Como conquistar a coroa</h3></div><Zap size={24} className={styles.gold}/></div>
      <div className={styles.rules}>{[
        ['01','10 perguntas por partida','História, geografia, cultura, desporto e conhecimento nacional.'],
        ['02','100 pontos por resposta certa','Até 1.000 pontos por partida. Sem ajudas para todos jogarem nas mesmas condições.'],
        ['03','5 tentativas diárias','Cada partida iniciada consome uma tentativa, mesmo se desistires. Reinicia à meia-noite de Lisboa.'],
        ['04','Classificação verificada','Só contam partidas completas. Desempate pela melhor partida, eficiência e ordem estável. Não é necessário comprar nada.'],
      ].map(([n,title,desc])=><article key={n}><span>{n}</span><div><h4>{title}</h4><p>{desc}</p></div></article>)}</div>
    </section>
  </div>
}
