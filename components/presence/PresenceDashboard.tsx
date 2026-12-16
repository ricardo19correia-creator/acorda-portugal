'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowRight, ChevronDown, ChevronRight, CircleAlert, Compass, Gamepad2, MapPin, Radio, RefreshCw, Search, ShieldCheck, Swords, Users, X } from 'lucide-react'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { VALID_DISTRICTS } from '@/data/districts'
import type { RealCommunityState, RealPlayerPresence, RealUserActivity } from '@/lib/presence-core'
import { filterPresencePlayers, playerTerritory, summarizePresence, territoryLabel, type PresenceActivityFilter, type PresenceTerritory, type PresenceTerritoryFilter } from '@/lib/presence-dashboard'
import styles from './PresenceDashboard.module.css'
import { useVirtualOpponents,type AvailableVirtualOpponent } from '@/hooks/use-virtual-opponents'
import { VirtualProfileDetails } from './VirtualProfileDetails'
import { presenceSearchText } from '@/lib/presence-dashboard'

const number = new Intl.NumberFormat('pt-PT')
const PAGE_SIZE = 12
const activityOptions = [
  { id: 'all', name: 'Todos', icon: Users },
  { id: 'browsing', name: 'A explorar', icon: Compass },
  { id: 'playing', name: 'Em partida', icon: Gamepad2 },
  { id: 'duel', name: 'Em duelo', icon: Swords },
] as const
const activityInfo: Record<RealUserActivity, { label: string; icon: typeof Users }> = {
  browsing: { label: 'Online', icon: Compass },
  playing: { label: 'A jogar', icon: Gamepad2 },
  duel: { label: 'Em duelo', icon: Swords },
}

type RosterPlayer=RealPlayerPresence|AvailableVirtualOpponent
function PlayerRow({ player, currentUid }: { player: RosterPlayer; currentUid?: string }) {
  const virtual='kind' in player && player.kind==='virtual'
  const current = !virtual && player.userId === currentUid
  const activity = virtual ? 'browsing' : (player as RealPlayerPresence).activity
  const info = virtual ? {label:'Disponível',icon:Compass} : activityInfo[activity]
  const Icon = info.icon
  const level = Number.isSafeInteger(player.level) && (player.level ?? 0) > 0 ? player.level : undefined
  return (
    <li className={styles.player} data-self={current} data-activity={activity} data-player-row>
      <div className={styles.avatar}>
        <UserAvatar playerId={player.userId} src={player.photoURL} alt={player.displayName} activeFrame={virtual?undefined:(player as RealPlayerPresence).equippedFrame} isCurrentUser={current} showBadge={false} size="md" className={styles.playerAvatar} />
        <i aria-hidden="true" />
      </div>
      <div className={styles.playerIdentity}>
        <div className={styles.playerName}><strong>{player.displayName}</strong>{current && <span className={styles.you}>TU</span>}</div>
        <div className={styles.playerMeta}>
          <span><MapPin size={13} aria-hidden="true" />{territoryLabel(playerTerritory(player))}</span>
          {level !== undefined && <span className={styles.playerLevel}>Nv. {number.format(level)}</span>}
        </div>
        {virtual && <VirtualProfileDetails player={player as AvailableVirtualOpponent}/>}
        {current && <Link href="/perfil" className={styles.profileLink}>O meu perfil <ChevronRight size={13} aria-hidden="true"/></Link>}
      </div>
      <span className={styles.activityBadge} data-activity={activity}><Icon size={15} aria-hidden="true"/><span>{info.label}</span></span>
    </li>
  )
}

export function PresenceDashboard({ state, currentUid, onRefresh }: { state: RealCommunityState; currentUid?: string; onRefresh: () => Promise<void> }) {
  const [query, setQuery] = useState('')
  const [activity, setActivity] = useState<PresenceActivityFilter>('all')
  const [territory, setTerritory] = useState<PresenceTerritoryFilter>('all')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [showAllTerritories, setShowAllTerritories] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const roster = useRef<HTMLElement>(null)
  const known = !state.loading && !state.unavailable
  const viewState = state.loading ? 'loading' : state.unavailable ? 'unavailable' : 'verified'
  const overview = useMemo(() => summarizePresence(known ? state.players : []), [known, state.players])
  const virtual = useVirtualOpponents()
  const filtered = useMemo<RosterPlayer[]>(() => {
    const humans=known?filterPresencePlayers(state.players,{query,activity,territory,currentUid}):[]
    const q=presenceSearchText(query)
    const available=activity==='all'?virtual.opponents.filter(p=>(territory==='all'||playerTerritory(p)===territory)&&(!q||presenceSearchText(p.displayName+' '+p.district).includes(q))):[]
    return [...humans,...available].sort((a,b)=>a.userId===currentUid?-1:b.userId===currentUid?1:a.displayName.localeCompare(b.displayName,'pt-PT'))
  },[known,state.players,query,activity,territory,currentUid,virtual.opponents])
  const total = overview.activityCounts.all
  const hasFilters = !!query.trim() || activity !== 'all' || territory !== 'all'
  const territories = overview.territories.filter(item => showAllTerritories || item.count > 0)
  const count = (value: number) => known ? number.format(value) : '—'

  function chooseActivity(value: PresenceActivityFilter) {
    setActivity(value)
    setLimit(PAGE_SIZE)
  }
  function chooseTerritory(value: PresenceTerritoryFilter, navigate = false) {
    setTerritory(value)
    setLimit(PAGE_SIZE)
    if (navigate) {
      // The card is below the list on phones; selecting a territory leads to its actual players.
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      roster.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
    }
  }
  function resetFilters() {
    setQuery(''); setActivity('all'); setTerritory('all'); setLimit(PAGE_SIZE)
  }
  async function refresh() {
    if (refreshing) return
    setRefreshing(true)
    try { await Promise.all([onRefresh(),virtual.refresh()]) } finally { setRefreshing(false) }
  }
  function renderTerritory(district: PresenceTerritory, value: number) {
    return (
      <button key={district} type="button" className={styles.territoryRow} data-active={value > 0} aria-pressed={territory === district}
        onClick={() => chooseTerritory(territory === district ? 'all' : district, true)}>
        <span className={styles.territoryDot} aria-hidden="true"/>
        <span className={styles.territoryName}>{territoryLabel(district)}</span>
        <strong>{number.format(value)}</strong>
        <span className={styles.territoryBar} aria-hidden="true"><i style={{ width: total > 0 ? 100 * value / total + '%' : '0%' }} /></span>
        <ChevronRight size={14} aria-hidden="true" className={styles.territoryChevron}/>
      </button>
    )
  }

  return (
    <div className={styles.dashboard} data-presence-dashboard="national-live-v1">
      <div className={styles.top}>
        <span className={styles.kicker}><i aria-hidden="true"/> Rede nacional <span>·</span> Presença</span>
      </div>

      <section className={styles.hero} data-state={viewState} aria-labelledby="presence-title">
        <div className={styles.terrain} aria-hidden="true"/>
        <div className={styles.radar} aria-hidden="true"><i/><i/><i/><span className={styles.radarSweep}/></div>
        <div className={styles.heroContent}>
          <div className={styles.liveLabel} role="status"><i aria-hidden="true"/>{known ? 'EM DIRETO' : state.loading ? 'A CONFIRMAR' : 'LIGAÇÃO INTERROMPIDA'}</div>
          <h1 id="presence-title">Portugal <em>em direto.</em></h1>
          <div className={styles.liveCount}><strong aria-label={known ? number.format(total) : 'Contagem indisponível'}>{count(total)}</strong><span>{known && total === 1 ? 'jogador' : 'jogadores'}<br/><b>online agora</b></span></div>
          <p>Vê quem representa Portugal neste momento.</p>
          <span className={styles.territoryTotal}><MapPin size={15} aria-hidden="true"/><b>{count(overview.activeTerritories)} / {VALID_DISTRICTS.length}</b> territórios ativos</span>
        </div>
        <div className={styles.mapLabel} aria-hidden="true"><Radio size={13}/><span>PORTUGAL<br/><b>CONTINENTE · ILHAS</b></span></div>
      </section>

      <section className={styles.activitySection} aria-label="Filtrar por atividade">
        {activityOptions.map(option => {
          const Icon = option.icon
          return <button type="button" key={option.id} className={styles.metric} data-tone={option.id} aria-pressed={activity === option.id} disabled={!known} onClick={() => chooseActivity(option.id)}>
            <span className={styles.metricIcon}><Icon size={19} aria-hidden="true"/></span>
            <strong>{count(overview.activityCounts[option.id])}</strong>
            <span className={styles.metricLabel}>{option.name}</span>
          </button>
        })}
      </section>

      <div className={styles.columns}>
        <section className={styles.roster} ref={roster} aria-labelledby="roster-title">
          <div className={styles.sectionHeading}>
            <div><h2 id="roster-title">Adversários disponíveis</h2><p aria-live="polite">{number.format(filtered.length)} perfis apresentados · humanos online e adversários virtuais do modo livre</p></div>
            <button type="button" onClick={() => void refresh()} disabled={refreshing} className={styles.refresh} title="Atualizar presença" aria-label="Atualizar presença"><RefreshCw size={17} className={refreshing ? styles.spin : ''} aria-hidden="true"/></button>
          </div>
          <div className={styles.filterBar}>
            <label className={styles.search}>
              <Search size={17} aria-hidden="true"/>
              <input type="search" placeholder="Procurar jogador" aria-label="Procurar jogador por nome ou distrito" value={query} onChange={event => { setQuery(event.target.value); setLimit(PAGE_SIZE) }} disabled={!known}/>
              {query && <button type="button" onClick={() => {setQuery('');setLimit(PAGE_SIZE)}} aria-label="Limpar pesquisa"><X size={15}/></button>}
            </label>
            <label className={styles.select}>
              <MapPin size={16} aria-hidden="true"/>
              <select aria-label="Filtrar por distrito ou região" value={territory} disabled={!known} onChange={event => chooseTerritory(event.target.value as PresenceTerritoryFilter)}>
                <option value="all">Todo o país</option>
                {VALID_DISTRICTS.map(district => <option key={district} value={district}>{district}</option>)}
                {(overview.territoryCounts.unknown > 0 || territory === 'unknown') && <option value="unknown">Sem distrito</option>}
              </select>
              <ChevronDown size={15} aria-hidden="true"/>
            </label>
          </div>
          {known && hasFilters && <div className={styles.applied}><span>{activity === 'all' ? 'Todas as atividades' : activityOptions.find(option => option.id === activity)?.name}{territory !== 'all' && ' · ' + territoryLabel(territory)}</span><button type="button" onClick={resetFilters}><X size={14}/> Limpar filtros</button></div>}
          {state.loading && filtered.length===0 ? (
            <div className={styles.loading} role="status"><div className={styles.skeleton}/><div className={styles.skeleton}/><p>A sincronizar presença nacional…</p></div>
          ) : state.unavailable && filtered.length===0 ? (
            <div className={styles.empty} role="status"><CircleAlert size={27} aria-hidden="true"/><h3>Presença temporariamente indisponível</h3><p>Não é possível confirmar os jogadores agora. A ligação é retomada automaticamente.</p><button type="button" onClick={() => void refresh()} disabled={refreshing}><RefreshCw size={16} aria-hidden="true"/> Tentar novamente</button></div>
          ) : filtered.length === 0 ? (
            <div className={styles.empty}><Users size={30} aria-hidden="true"/><h3>{hasFilters ? 'Nenhum adversário com estes filtros.' : 'Sem adversários disponíveis.'}</h3><p>{hasFilters ? 'Experimenta outra pesquisa, atividade ou território.' : 'Volta daqui a pouco ou entra numa partida.'}</p>{hasFilters && total > 0 ? <button type="button" onClick={resetFilters}>Ver todos os jogadores <ArrowRight size={16}/></button> : <Link href="/jogar">Ir para o jogo <ArrowRight size={16}/></Link>}</div>
          ) : (
            <>
              <ul className={styles.players}>{filtered.slice(0, limit).map(player => <PlayerRow key={player.userId} player={player} currentUid={currentUid}/>)}</ul>
              {filtered.length > limit && <button type="button" className={styles.more} onClick={() => setLimit(value => value + PAGE_SIZE)}>Mostrar mais <span>{number.format(Math.min(limit, filtered.length))} de {number.format(filtered.length)}</span><ArrowDown size={16}/></button>}
            </>
          )}
          <div className={styles.verifiedNote}><ShieldCheck size={16} aria-hidden="true"/><span>{known ? 'Presença humana confirmada · perfis virtuais disponíveis para o modo livre.' : 'Presença humana por confirmar.'}{virtual.unavailable?' · Lista virtual temporariamente indisponível.':''}</span></div>
        </section>

        <aside className={styles.sidebar}>
          <section className={styles.territories} aria-labelledby="territory-title">
            <div className={styles.territoryHead}>
              <div className={styles.radarIcon}><Radio size={23} aria-hidden="true"/></div>
              <div><div className={styles.smallLabel}>RADAR TERRITORIAL</div><h2 id="territory-title">Portugal ligado</h2></div>
              <span className={styles.networkValue}>{count(overview.activeTerritories)}<small> / {VALID_DISTRICTS.length}</small></span>
            </div>
            <div className={styles.networkTrack} aria-hidden="true">{VALID_DISTRICTS.map(district => <i key={district} data-active={known && overview.territoryCounts[district] > 0}/>)}</div>
            <p className={styles.territoryCaption}>Distritos e regiões de representação, não localização física dos jogadores.</p>
            {known ? (
              <>
                <div className={styles.territoryList} aria-label="Filtrar jogadores por território">
                  {territories.map(item => renderTerritory(item.district, item.count))}
                  {overview.territoryCounts.unknown > 0 && renderTerritory('unknown', overview.territoryCounts.unknown)}
                </div>
                {!showAllTerritories && overview.activeTerritories === 0 && overview.territoryCounts.unknown === 0 && <p className={styles.noTerritories}>Nenhum território ativo neste momento.</p>}
                <button type="button" className={styles.territoryToggle} aria-expanded={showAllTerritories} onClick={() => setShowAllTerritories(value => !value)}>{showAllTerritories ? 'Só territórios ativos' : 'Ver os 20 territórios'}<ChevronDown size={17} className={showAllTerritories ? styles.flipped : ''}/></button>
              </>
            ) : <p className={styles.noTerritories}>Aguardamos dados de presença confirmados.</p>}
          </section>

          <section className={styles.duelCall}>
            <div className={styles.duelArt} aria-hidden="true"><Swords size={56} strokeWidth={1.4}/></div>
            <span className={styles.smallLabel}>DESAFIO 1V1</span>
            <h2>Encontra o teu<br/>próximo adversário.</h2>
            <p>Entra no multiplayer livre e encontra um adversário.</p>
            <Link href="/jogar/duelo" className={styles.duelLink}><Swords size={17} aria-hidden="true"/> Multiplayer <ArrowRight size={17} aria-hidden="true"/></Link>
          </section>
        </aside>
      </div>
    </div>
  )
}
