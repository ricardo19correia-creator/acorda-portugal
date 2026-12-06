'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Award, BookOpen, CheckCircle2, ChevronRight, Coins, Crown, Eye, Flag,
  Flame, Gamepad2, Gift, GraduationCap, LockKeyhole, MapPin, Medal,
  RefreshCw, Search, ShieldCheck, Smile, Swords, Target, Trophy, Wallet, X, Zap,
} from 'lucide-react'
import { AidArtwork } from '@/components/aid-artwork'
import { MusicControl } from '@/context/AudioContext'
import { ACHIEVEMENTS_LIST, type AchievementItem, type AchievementCategory } from '@/data/achievements'
import type { AchievementStatus } from '@/lib/achievement-progress'
import type { useAchievements } from '@/hooks/use-achievements'
import s from './AchievementBoard.module.css'

type State = ReturnType<typeof useAchievements>
type StatusFilter = 'all' | 'ready' | 'locked' | 'claimed'
type Entry = { item: AchievementItem; status?: AchievementStatus }
const fmt = (n: number) => new Intl.NumberFormat('pt-PT').format(n)
const normalized = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const themes = [
  { id: 'todas', label: 'Todos os temas' },
  { id: 'geral', label: 'Geral e níveis', icon: Award, image: '/images/categories/portugal.webp', tone: 'gold' },
  { id: 'duelos', label: 'Duelos 1v1', icon: Swords, image: '/images/categories/futebol-portugues.webp', tone: 'red' },
  { id: 'sequencias', label: 'Sequências', icon: Flame, image: '/images/categories/desporto.webp', tone: 'gold' },
  { id: 'categorias', label: 'Conhecimento', icon: BookOpen, image: '/images/categories/historia.webp', tone: 'green' },
  { id: 'distritos', label: 'Distritos', icon: MapPin, image: '/images/categories/geografia.webp', tone: 'green' },
  { id: 'economia', label: 'Economia e cofre', icon: Wallet, image: '/images/vault/armilar-vault.webp', tone: 'gold' },
  { id: 'maluco', label: 'Modo Maluco', icon: Smile, image: '/images/categories/modo-maluco.webp', tone: 'purple' },
  { id: 'especiais', label: 'Prestígio nacional', icon: Crown, image: '/images/ranking/territorial-atlas-v2.webp', tone: 'gold' },
] as const
const categoryArt: Record<string, string> = {
  historiaCorrect: 'historia', geografiaCorrect: 'geografia', desportoCorrect: 'desporto', culturaCorrect: 'cultura',
  simbolosCorrect: 'gastronomia', atualidadeCorrect: 'atualidade', politicaCorrect: 'portugal-politico',
  cienciaCorrect: 'ciencia-tecnologia', empresasCorrect: 'empresas-portuguesas', personalidadesCorrect: 'personalidades',
  mundoCorrect: 'mundo', visualCorrect: 'desafio-visual',
}
const statusOf = (item: AchievementStatus | undefined) => !item ? 'unknown' : item.isClaimed ? 'claimed' : item.canClaim ? 'ready' : item.verificationPending ? 'pending' : 'locked'
const priority = (a: Entry) => ({ ready: 0, locked: 1, pending: 2, claimed: 3, unknown: 4 })[statusOf(a.status)]
function Card({ entry, state, onClaim }: { entry: Entry; state: State; onClaim: (id: string) => void }) {
  const { item, status } = entry
  const tone = themes.find(t => t.id === item.category && 'tone' in t)
  const theme = tone && 'tone' in tone ? tone : themes[1]
  const Icon = item.statKey === 'level' ? GraduationCap : item.statKey === 'visualCorrect' ? Eye : item.statKey === 'bestStreak' || item.statKey === 'perfectionGoals' ? Flame : item.statKey === 'coins' ? Coins : item.statKey === 'gamesPlayed' ? Target : item.statKey === 'isTop1' ? Crown : theme.icon
  const appearance = statusOf(status)
  const art = categoryArt[item.statKey] ? '/images/categories/' + categoryArt[item.statKey] + '.webp' : theme.image
  const percent = status ? Math.min(100, Math.max(0, Math.round(status.currentProgress / item.maxProgress * 100))) : 0
  const validProgress = !!status && !status.verificationPending
  const label = appearance === 'ready' ? 'Pronta a receber' : appearance === 'claimed' ? status?.isCompleted ? 'Recebida' : 'Prémio antigo recebido' : appearance === 'pending' ? 'Por confirmar' : appearance === 'unknown' ? 'Consulta a tua conta' : 'Em progresso'
  const StatusIcon = appearance === 'claimed' ? CheckCircle2 : appearance === 'ready' ? Gift : appearance === 'pending' ? RefreshCw : appearance === 'unknown' ? LockKeyhole : Target
  return (
    <article className={s.card} data-status={appearance} data-achievement-id={item.id} data-tone={theme.tone}>
      <div className={s.cardIntro}>
        <div className={s.medallion} style={{ backgroundImage: `linear-gradient(145deg,#10251db3,#101917e6),url("${art}")` }}><Icon aria-hidden="true" /></div>
        <div className={s.cardTitle}><span>{theme.label}</span><h3>{item.title}</h3></div>
        <span className={s.status}><StatusIcon size={13} aria-hidden="true" />{label}</span>
      </div>
      <p className={s.description}>{item.description}</p>
      <div className={s.cardProgress}>
        <div><span>{item.statKey === 'perfectionGoals' ? 'Objetivos cumpridos' : 'Progresso'}</span><strong>{validProgress ? <>{fmt(status.currentProgress)} / {fmt(item.maxProgress)} <small>· {percent}%</small></> : <>Meta: {fmt(item.maxProgress)}</>}</strong></div>
        {validProgress ? <div className={s.track} role="progressbar" aria-label={'Progresso de ' + item.title} aria-valuemin={0} aria-valuemax={item.maxProgress} aria-valuenow={status.currentProgress}><i style={{width:percent+'%'}} /></div> : <div className={s.unconfirmed}>{appearance === 'pending' ? 'Ranking completo temporariamente indisponível.' : 'Progresso pessoal ainda não confirmado.'}</div>}
      </div>
      <div className={s.reward}>
        <span className={s.rewardLabel}>{appearance === 'claimed' ? 'Prémio recebido' : 'Recompensa'}</span>
        <div className={s.rewardContents}>
          {item.reward.coins > 0 && <span className={s.coin}><Coins size={16}/> <b>+{fmt(item.reward.coins)} Acordas</b></span>}
          {!!item.reward.utilities?.fiftyFifty && <span><AidArtwork aidId="AID_002" className={s.aidArt}/> {item.reward.utilities.fiftyFifty}× 50/50</span>}
          {!!item.reward.utilities?.freezeTime && <span><AidArtwork aidId="AID_004" className={s.aidArt}/> {item.reward.utilities.freezeTime}× Congelar</span>}
          {item.reward.title && <span className={s.titleReward}><Award size={15}/> Título: «{item.reward.title}»</span>}
        </div>
      </div>
      {status?.canClaim && <button className={s.claim} type="button" disabled={!!state.pending || !!state.error || !state.signedIn} onClick={() => onClaim(item.id)}>{state.pending === item.id ? <><RefreshCw className={s.spinner} size={18}/> A confirmar prémio…</> : <><Gift size={18}/> Receber recompensa <ChevronRight size={17}/></>}</button>}
    </article>
  )
}

export function AchievementBoard({ state, embedded = false }: { state: State; embedded?: boolean }) {
  const [category, setCategory] = useState<AchievementCategory>('todas')
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [search, setSearch] = useState('')
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null)
  const listRef = useRef<HTMLElement | null>(null)
  const haveSnapshot = state.achievements.length > 0 && state.signedIn
  const entries = useMemo<Entry[]>(() => haveSnapshot ? state.achievements.map(status=>({item:status,status})) : ACHIEVEMENTS_LIST.map(item=>({item})), [haveSnapshot,state.achievements])
  const total = entries.length
  const completed = haveSnapshot ? state.achievements.filter(a=>a.isCompleted).length : 0
  const claimed = haveSnapshot ? state.achievements.filter(a=>a.isClaimed).length : 0
  const ready = haveSnapshot ? state.achievements.filter(a=>a.canClaim).length : 0
  const percent = Math.floor(total ? completed / total * 100 : 0)
  const counts = { all: total, ready, claimed, locked: haveSnapshot ? state.achievements.filter(a=>!a.isClaimed && !a.canClaim).length : 0 }
  const filters = [{id:'all',label:'Todas'},{id:'ready',label:'Por receber'},{id:'locked',label:'Em progresso'},{id:'claimed',label:'Recebidas'}] as const
  const results = useMemo(()=>{
    const query = normalized(search.trim())
    return entries.filter(({item,status}) => {
      if(category !== 'todas' && item.category !== category) return false
      if(haveSnapshot && filter !== 'all') {
        const value = statusOf(status)
        if(filter === 'locked' ? !['locked','pending'].includes(value) : value !== filter) return false
      }
      return !query || normalized([item.title,item.description,item.categoryLabel,item.reward.title || ''].join(' ')).includes(query)
    }).sort((a,b)=>priority(a)-priority(b) || (a.status && b.status && priority(a) === 1 ? b.status.currentProgress/b.item.maxProgress-a.status.currentProgress/a.item.maxProgress : 0))
  },[entries,category,filter,haveSnapshot,search])
  const reset = () => {setCategory('todas');setFilter('all');setSearch('')}
  const selectReady = () => {setCategory('todas');setSearch('');setFilter('ready');requestAnimationFrame(()=>listRef.current?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'}))}
  const claim = async (id:string) => {
    setFeedback(null)
    try {
      const result = await state.claim(id)
      if(result) setFeedback({text:result.alreadyClaimed?'Esta recompensa já tinha sido recebida.':'Recompensa confirmada no teu inventário e saldo.',error:false})
    } catch (e) {setFeedback({text:e instanceof Error?e.message:'Não foi possível receber a recompensa. Tenta novamente.',error:true})}
  }

  return <div className={s.board} data-achievement-design="prestige-console-v1" data-embedded={embedded}>
    <section className={s.hero} aria-label="Conquistas de Portugal">
      <div className={s.heroArt} aria-hidden="true"/>
      <div className={s.heroCopy}>
        <span className={s.kicker}><i aria-hidden="true"/> QUADRO DE PRESTÍGIO</span>
        {embedded ? <h2>As tuas conquistas</h2> : <h1>Conquistas de Portugal</h1>}
        <p>Supera desafios. Ganha recompensas. Constrói o teu legado.</p>
        <div className={s.heroLinks}><Link href="/jogar"><Gamepad2 size={16}/> Jogar <ChevronRight size={16}/></Link>{!embedded && <Link href="/perfil"><Award size={16}/> Ver perfil</Link>}</div>
      </div>
      <div className={s.trophyMark} aria-hidden="true"><div className={s.trophyInner}><Trophy/></div><span>PORTUGAL</span></div>
      {!embedded && <div className={s.sound}><MusicControl inline/></div>}
    </section>
    <section className={s.overview} aria-label="Progresso global">
      <div className={s.overviewTop}>
        <div><span className={s.kicker}><ShieldCheck size={14}/> {haveSnapshot ? state.error ? 'Último progresso confirmado' : 'Progresso da tua conta' : 'Coleção nacional'}</span><h2>{haveSnapshot ? <>{fmt(completed)} <small>/ {fmt(total)}</small></> : <>{fmt(total)} <small>conquistas</small></>}</h2><p>{haveSnapshot ? 'Conquistas concluídas' : 'Objetivos reais para desbloquear'}</p></div>
        {haveSnapshot && <div className={s.ring} role="progressbar" aria-label="Conquistas concluídas" aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed} style={{'--progress':percent+'%'} as React.CSSProperties}><span>{percent}%</span><small>concluído</small></div>}
      </div>
      {haveSnapshot && <div className={s.metrics}>
        {ready > 0 && !state.error ? (
          <button type="button" className={s.readyMetric} aria-label={`${ready} ${ready === 1 ? 'recompensa disponível' : 'recompensas disponíveis'}`} onClick={selectReady}>
            <Gift size={20}/><span><b>{fmt(ready)}</b><small>Por receber</small></span><ChevronRight size={17} className={s.metricArrow}/>
          </button>
        ) : <div><Gift size={19}/><span><b>{fmt(ready)}</b><small>Por receber</small></span></div>}
        <div><CheckCircle2 size={19}/><span><b>{fmt(claimed)}</b><small>Recebidas</small></span></div>
      </div>}
    </section>
    {state.loading && <div className={s.notice} role="status"><RefreshCw className={s.spinner} size={19}/><span>A consultar o teu progresso…</span></div>}
    {state.authResolved && !state.signedIn && <div className={s.notice}><LockKeyhole size={21}/><span><strong>As tuas conquistas estão à tua espera.</strong><small>Inicia sessão para consultar o progresso e receber prémios.</small></span><Link className={s.noticeLink} href="/entrar?redirect=/conquistas">Entrar <ChevronRight size={15}/></Link></div>}
    {state.error && <div className={s.error} role="alert"><span>{state.error}{haveSnapshot ? ' Os números apresentados correspondem à última consulta.' : ''}</span><button type="button" disabled={!!state.pending} onClick={state.refresh}><RefreshCw size={16}/> Tentar novamente</button></div>}
    {feedback && <div className={feedback.error?s.error:s.notice} role={feedback.error?'alert':'status'}><span>{feedback.text}</span><button className={s.clear} aria-label="Fechar mensagem" onClick={()=>setFeedback(null)}><X size={18}/></button></div>}
    <section className={s.catalog} ref={listRef} aria-labelledby={embedded?'profile-achievement-list':'achievement-list'}>
      <div className={s.sectionHeading}><div><h2 id={embedded?'profile-achievement-list':'achievement-list'}>Coleção de conquistas</h2><p>Escolhe o teu próximo objetivo.</p></div><span role="status">{results.length} / {total}</span></div>
      <div className={s.controls}>
        <div className={s.search}><Search size={20}/><input aria-label="Pesquisar conquistas" placeholder="Pesquisar conquistas…" value={search} onChange={e=>setSearch(e.target.value)} type="search"/>{search && <button type="button" aria-label="Limpar pesquisa" onClick={()=>setSearch('')}><X size={18}/></button>}</div>
        <label className={s.select}><span>Tema</span><select aria-label="Filtrar por tema" value={category} onChange={e=>setCategory(e.target.value as AchievementCategory)}>{themes.map(t=><option key={t.id} value={t.id}>{t.label} ({t.id==='todas'?total:entries.filter(a=>a.item.category===t.id).length})</option>)}</select></label>
      </div>
      {haveSnapshot && <div className={s.filters} aria-label="Filtrar por estado">{filters.map(f=><button type="button" key={f.id} aria-pressed={filter===f.id} onClick={()=>setFilter(f.id)}>{f.label} <b>{counts[f.id]}</b></button>)}</div>}
      {results.length ? <div className={s.grid}>{results.map(entry=><Card key={entry.item.id} entry={entry} state={state} onClaim={id=>void claim(id)}/>)}</div> : <div className={s.empty}><Search size={34}/><h3>Nenhuma conquista neste filtro</h3><p>Experimenta outro tema, estado ou palavra.</p><button type="button" onClick={reset}>Ver todas as conquistas</button></div>}
    </section>
    <div className={s.foot}><ShieldCheck size={17}/><span>Os prémios são atribuídos pelo servidor uma única vez. Acordas são moeda virtual do jogo.</span><Link href="/ajuda">Precisas de ajuda? <ChevronRight size={15}/></Link></div>
  </div>
}
