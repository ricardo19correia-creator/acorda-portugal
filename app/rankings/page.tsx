'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import {
  AlertCircle, ArrowRight, Award, Check, ChevronDown, ChevronRight, Crown, Flag,
  MapPin, Medal, RefreshCw, Search, Share2, Shield, Swords, Target, TrendingDown,
  TrendingUp, Trophy, Users, X, Zap
} from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { SiteHeader } from '@/components/site-header'
import { UserAvatar } from '@/components/ui/UserAvatar'
import PlayerProfileModal, { type PlayerProfileData } from '@/components/PlayerProfileModal'
import { ALL_DISTRICTS_LIST, computeDistrictCards, type RankingPlayer } from '@/lib/rankings'
import { ACTIVE_SEASON_01, calculateTimeRemaining } from '@/lib/seasons'
import { amount, normalize, rankPlayers, score, searchPlayers, type ArenaMode } from './arena-data'
import PortugalArenaMap from './PortugalArenaMap'
import s from './ranking-arena.module.css'

export type RankingFilterMode = ArenaMode
type Board = {players:RankingPlayer[]; timestamp:string; partial:boolean}
const tabs = [
  { id: 'nacional', label: 'Nacional', icon: Trophy },
  { id: 'distrito', label: 'Distritos', icon: Flag },
  { id: 'duelos', label: 'Duelos 1v1', icon: Swords },
  { id: 'temporada', label: 'Temporada', icon: Award },
] as const
const metals = ['gold','silver','bronze'] as const
const unit = (mode:ArenaMode) => mode === 'duelos' ? 'Vitórias' : 'XP'

function ChampionshipTrophy() {
  return <svg className={s.heroTrophy} viewBox="0 0 170 150" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="trophyMetal" x1="0%" y1="0%" x2="100%" y2="80%"><stop stopColor="#75451c"/><stop offset=".18" stopColor="#ffdc8c"/><stop offset=".34" stopColor="#fff8d2"/><stop offset=".48" stopColor="#a97331"/><stop offset=".7" stopColor="#f8ce74"/><stop offset="1" stopColor="#6d471f"/></linearGradient>
      <linearGradient id="trophyDark" x2="80%" y2="100%"><stop stopColor="#ffeeb2"/><stop offset=".35" stopColor="#ac7028"/><stop offset="1" stopColor="#3e250f"/></linearGradient>
      <radialGradient id="trophyGlow"><stop stopColor="#e9bd57" stopOpacity=".3"/><stop offset="1" stopColor="#e9bd57" stopOpacity="0"/></radialGradient>
    </defs>
    <circle cx="85" cy="73" r="73" fill="url(#trophyGlow)"/>
    <g className={s.trophyOrbit}><ellipse cx="85" cy="75" rx="76" ry="42" transform="rotate(-25 85 75)" stroke="#77dfb6" strokeOpacity=".6" strokeDasharray="3 7"/><ellipse cx="85" cy="75" rx="76" ry="42" transform="rotate(25 85 75)" stroke="#dcbe70" strokeOpacity=".5"/><circle cx="15" cy="80" r="2" fill="#c6ffdc"/></g>
    <path d="M37 33H18V48C18 67 31 79 49 81L54 68C34 66 29 55 29 45H40ZM133 33H152V48C152 67 139 79 121 81L116 68C136 66 141 55 141 45H130Z" fill="url(#trophyMetal)" stroke="#ffe0a2" strokeWidth="1.2"/>
    <path d="M42 24H128L121 60C117 83 105 93 93 99V115H109L116 127H54L61 115H77V99C65 93 53 83 49 60Z" fill="url(#trophyMetal)" stroke="#ffdf92" strokeWidth="1.2"/>
    <path d="M49 32H120L113 57C110 75 99 86 85 91C69 84 60 74 57 57Z" fill="url(#trophyDark)" opacity=".8"/>
    <path d="M85 42L103 51V64C103 75 94 82 85 86C76 82 67 75 67 64V51Z" fill="#17312c" stroke="#fff1b1" strokeWidth="1.7"/>
    <path d="M78 53H83V58H78ZM88 53H93V58H88ZM83 60H88V65H83ZM78 67H83V72H78ZM88 67H93V72H88Z" fill="#f3d37e"/>
    <path d="M39 21H131L128 30H42ZM52 126H118V134H52Z" fill="url(#trophyMetal)" stroke="#fff0b6"/>
    <path d="M62 115L77 112H93L108 115" stroke="#fff5c3" strokeWidth="1.6"/>
    <path d="M32 13L34 20L41 22L34 24L32 31L30 24L23 22L30 20Z" fill="#fff2bb" className={s.spark}/>
    <path d="M133 89L135 96L142 98L135 100L133 107L131 100L124 98L131 96Z" fill="#fff2bb" className={s.spark}/>
  </svg>
}

function Movement({player}:{player:RankingPlayer}) {
  if (!player.weeklyMovement) return null
  const up = player.weeklyMovement > 0
  const Icon = up ? TrendingUp:TrendingDown
  return <span className={up?s.up:s.down} title={up?'Subiu posições':'Desceu posições'}><Icon size={12}/>{up?'+':''}{player.weeklyMovement}</span>
}
function Podium({players,mode,uid,onSelect}:{players:RankingPlayer[];mode:ArenaMode;uid?:string;onSelect:(p:RankingPlayer)=>void}) {
  return <section className={s.podiumStage} aria-label="Pódio da classificação">
    <div className={s.stageHeading}><span><Crown size={16}/> <strong>PÓDIO DE ELITE</strong></span><span className={s.smallCaps}>TOP 3 · {unit(mode)}</span></div>
    <div className={s.spotlights} aria-hidden="true"/>
    <div className={s.podium}>
      {[1,0,2].map(i=>{
        const p=players[i], rank=i+1, current=uid===p?.uid
        return <article key={rank} className={`${s.podiumPlace} ${s[metals[i]]} ${rank===1?s.champion:''}`} data-rank={rank}>
          <div className={s.crownMark}>{rank===1?<Crown/>:<Medal/>}</div>
          <div className={s.halo}>
            {p?<UserAvatar playerId={p.uid} src={p.photoURL} name={p.displayName} equippedFrame={p.equippedFrame} rank={rank} size="md" className={s.podiumAvatar} isCurrentUser={current} showBadge={false}/>:<div className={s.emptyAvatar}><Shield/></div>}
          </div>
          <div className={s.podiumIdentity}>
            {p ? <button className={s.playerName} title={p.displayName} onClick={()=>onSelect(p)}>{p.displayName}</button> : <span className={s.vacant}>Lugar livre</span>}
            <span className={s.podiumDistrict}>{p?.district||'—'}{current&&<b className={s.you}>TU</b>}</span>
          </div>
          <div className={s.pedestal}>
            <div className={s.pedestalTop}/>
            <div className={s.medalNumber}>{rank}<small>º</small></div>
            <strong className={s.podiumScore}>{p?amount(score(p,mode)):'—'}</strong>
            <span className={s.podiumUnit}>{unit(mode)}</span>
            <span className={s.medalLabel}>{['OURO','PRATA','BRONZE'][i]}</span>
          </div>
        </article>
      })}
    </div>
  </section>
}

function Rows({players,mode,uid,onSelect}:{players:RankingPlayer[];mode:ArenaMode;uid?:string;onSelect:(p:RankingPlayer)=>void}) {
  return <ol className={s.rows} aria-label="Jogadores classificados">
    {players.map(p=><li key={p.uid} className={`${s.row} ${p.uid===uid?s.currentRow:''}`}>
      <span className={s.rowRank} data-rank={p.pos}>{String(p.pos||0).padStart(2,'0')}</span>
      <UserAvatar playerId={p.uid} name={p.displayName} src={p.photoURL} equippedFrame={p.equippedFrame} size="sm" isCurrentUser={p.uid===uid} showBadge={false} className={s.rowAvatar}/>
      <button className={s.rowIdentity} onClick={()=>onSelect(p)} aria-label={`Ver perfil de ${p.displayName}`}>
        <span className={s.rowName}>{p.displayName}{p.uid===uid&&<b className={s.you}>TU</b>}</span>
        <span className={s.rowMeta}>{p.district||'Distrito não indicado'} <i/> NV. {p.level}{mode==='duelos'&&<><i/>{p.division}</>}</span>
      </button>
      <div className={s.rowScore}><strong>{amount(score(p,mode))}</strong><span>{mode==='duelos'? `${amount(p.rating)} RATING` : 'XP'} <Movement player={p}/></span></div>
      <button className={s.rowOpen} onClick={()=>onSelect(p)} aria-label={`Abrir perfil de ${p.displayName}`}><ChevronRight size={17}/></button>
    </li>)}
  </ol>
}

function SeasonPanel() {
  const [time,setTime]=useState(()=>calculateTimeRemaining(ACTIVE_SEASON_01.endDate))
  useEffect(()=>{const t=setInterval(()=>setTime(calculateTimeRemaining(ACTIVE_SEASON_01.endDate)),1000);return()=>clearInterval(t)},[])
  const active=ACTIVE_SEASON_01.isActive&&!time.isFinished&&Date.now()>=Date.parse(ACTIVE_SEASON_01.startDate)
  return <section className={s.seasonPanel}>
    <div className={s.seasonHero}><ChampionshipTrophy/><div><span className={s.eyebrow}>{active?'EM DISPUTA':'ARQUIVO DA TEMPORADA'}</span><h2>{ACTIVE_SEASON_01.name}</h2><p>{ACTIVE_SEASON_01.subtitle}</p><small>{ACTIVE_SEASON_01.theme}</small></div></div>
    <div className={s.seasonStats}><div><span>ESTADO</span><strong suppressHydrationWarning>{active?time.formatted:time.isFinished?'Terminada':'Por iniciar'}</strong></div><div><span>PRÉMIOS PREVISTOS</span><strong>{amount(ACTIVE_SEASON_01.totalPrizePoolCoins)} Acordas</strong></div></div>
    {!active&&<p className={s.notice}><AlertCircle size={16}/> {time.isFinished?'Esta edição já terminou. As classificações gerais continuam disponíveis. As recompensas abaixo são as definidas para essa edição; não são prémios reclamáveis nesta página.':'A próxima edição ainda não começou.'}</p>}
    <h3 className={s.sectionHeading}><Award size={20}/> Quadro de recompensas</h3>
    <div className={s.rewardGrid}>{ACTIVE_SEASON_01.rewards.map((r)=><div className={s.reward} key={r.rankRange}><Medal size={26}/><div><strong>{r.rankRange}</strong><span>{r.title}</span><small>{r.exclusiveCosmetic}</small></div><b>{amount(r.coins)} <small>ACORDAS</small></b></div>)}</div>
  </section>
}

export default function RankingsPage() {
  const {user,profile,authResolved}=useAuth()
  const [board,setBoard]=useState<Board|null>(null)
  const [error,setError]=useState(false)
  const [refreshing,setRefreshing]=useState(false)
  const [mode,setMode]=useState<ArenaMode>('nacional')
  const [district,setDistrict]=useState('Lisboa')
  const manualDistrict=useRef(false)
  const [nearby,setNearby]=useState(false)
  const [query,setQuery]=useState('')
  const [visible,setVisible]=useState(12)
  const [selected,setSelected]=useState<PlayerProfileData|null>(null)
  const [copied,setCopied]=useState(false)
  const [districtDetails,setDistrictDetails]=useState(false)
  const refreshRef=useRef<()=>void>(()=>{})
  useEffect(()=>{
    if(!selected)return
    const previous=document.body.style.overflow
    document.body.style.overflow='hidden'
    return()=>{document.body.style.overflow=previous}
  },[selected])
  useEffect(()=>{
    if(manualDistrict.current)return
    const saved=profile?.district||localStorage.getItem('user_district')||''
    const match=ALL_DISTRICTS_LIST.find(d=>normalize(d)===normalize(saved))
    if(match)setDistrict(match)
  },[profile?.district])
  useEffect(()=>{
    const controller=new AbortController()
    let running=false
    const refresh=async()=>{
      if(running||controller.signal.aborted)return
      running=true;setRefreshing(true)
      try {
        const res=await fetch('/api/rankings?mode=arena',{cache:'no-store',signal:controller.signal})
        const data=await res.json()
        if(!res.ok||!data.success||!Array.isArray(data.players))throw new Error('Ranking indisponível')
        if(!controller.signal.aborted){setBoard(data);setError(false)}
      }catch{if(!controller.signal.aborted)setError(true)}
      finally{running=false;if(!controller.signal.aborted)setRefreshing(false)}
    }
    refreshRef.current=refresh;void refresh()
    const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh()},30000)
    const onVisible=()=>{if(document.visibilityState==='visible')void refresh()}
    window.addEventListener('focus',onVisible);document.addEventListener('visibilitychange',onVisible)
    return()=>{controller.abort();clearInterval(timer);window.removeEventListener('focus',onVisible);document.removeEventListener('visibilitychange',onVisible)}
  },[])
  const national=useMemo(()=>rankPlayers(board?.players||[],'nacional'),[board])
  const duel=useMemo(()=>rankPlayers(board?.players||[],'duelos'),[board])
  const districts=useMemo(()=>computeDistrictCards(national),[national])
  const districtBoard=useMemo(()=>rankPlayers(national,'distrito',district),[national,district])
  const ownDistrict=useMemo(()=>profile?.district?rankPlayers(national,'distrito',profile.district):[],[national,profile?.district])
  const ranked=mode==='duelos'?duel:mode==='distrito'?districtBoard:national
  const own=national.find(p=>p.uid===user?.uid)
  const personal=ranked.find(p=>p.uid===user?.uid)
  const ownRegional=ownDistrict.find(p=>p.uid===user?.uid)
  const ownDuel=duel.find(p=>p.uid===user?.uid)
  const selectedDistrict=districts.find(d=>d.name===district)
  const rival=personal&&(personal.pos||0)>1?ranked[personal.pos!-2]:null
  const distance=rival&&personal?Math.max(0,score(rival,mode)-score(personal,mode)+1):null
  const nearbyPlayers=personal?ranked.slice(Math.max(0,personal.pos!-4),personal.pos!+2):[]
  const searching=Boolean(query.trim())
  const filtered=searchPlayers(nearby&&!searching?nearbyPlayers:ranked,query)
  const list=searching||nearby?filtered:filtered.slice(3)
  const switchMode=(next:ArenaMode)=>{setMode(next);setQuery('');setNearby(false);setVisible(12)}
  const chooseDistrict=(d:string)=>{manualDistrict.current=true;setDistrict(d);setQuery('');setNearby(false);setVisible(12)}
  const selectPlayer=(p:RankingPlayer)=>{
    const nationalPos=national.find(n=>n.uid===p.uid)?.pos
    setSelected({id:p.uid,username:p.displayName,avatarUrl:p.photoURL,equippedFrame:p.equippedFrame,
      level:p.level,xp:p.xp,district:p.city||p.district||'Distrito não indicado',rankPosition:nationalPos,
      districtRankPosition:rankPlayers(national,'distrito',p.district).find(n=>n.uid===p.uid)?.pos,
      isVip:!!p.isFounder,title:p.title,rating:p.rating,division:p.division,
      stats:{duelsWon:p.wins1v1,duelsLost:p.losses1v1,duelsTotal:p.wins1v1+p.losses1v1,accuracyRate:p.accuracyRate,streak:p.streak},
      badges:[{icon:'⚡',name:`Nível ${p.level}`},...(nationalPos?[{icon:'🏆',name:`#${nationalPos} Nacional`}]:[])]})
  }
  const share=async()=>{
    const url=window.location.origin+'/rankings'
    const title='Acorda Portugal — Liga Nacional'
    const text=own?.pos&&!board?.partial?`Sou #${own.pos} na classificação nacional do Acorda Portugal! 🇵🇹`:'Descobre a Liga Nacional do Acorda Portugal! 🇵🇹'
    try {
      if(navigator.share){await navigator.share({title,text,url});return}
      if(navigator.clipboard){await navigator.clipboard.writeText(text+' '+url);setCopied(true);setTimeout(()=>setCopied(false),2400)}
    }catch{/* cancellation is not a failure */}
  }

  return <div className={s.shell}><SiteHeader/>
    <main className={s.arena}>
      <header className={s.hero}>
        <div className={s.heroImage} aria-hidden="true"/>
        <div className={s.flagRail} aria-hidden="true"/>
        <div className={s.heroContent}>
          <div className={s.eyebrow}><span className={s.liveDot}/> DESAFIO NACIONAL <span className={s.heroDivider}/> LIGA OFICIAL</div>
          <h1>HALL DA <em>GLÓRIA</em></h1>
          <p>O teu nome. O teu distrito. A tua história.</p>
          <div className={s.heroActions}>
            <span className={s.liveState}><span className={board&&!error?s.onlineDot:s.waitDot}/>{error?'Ligação indisponível':board?'Classificação oficial':'A sincronizar'}</span>
            <button type="button" onClick={()=>refreshRef.current()} disabled={refreshing} className={s.iconAction} aria-label="Atualizar ranking" title="Atualizar ranking"><RefreshCw size={15} className={refreshing?s.spin:''}/></button>
            <button type="button" onClick={share} className={s.iconAction} aria-label={copied?'Ligação copiada':'Partilhar ranking'} title={copied?'Copiado!':'Partilhar ranking'}>{copied?<Check size={16}/>:<Share2 size={16}/>}</button>
          </div>
        </div>
        <ChampionshipTrophy/>
      </header>
      <nav className={s.tabs} aria-label="Modalidades de ranking">
        {tabs.map(({id,label,icon:Icon})=><button key={id} type="button" aria-pressed={mode===id} className={mode===id?s.tabActive:s.tab} onClick={()=>switchMode(id)}><Icon/><span>{label}</span></button>)}
      </nav>
      {board?.partial&&<p className={s.notice}><AlertCircle size={16}/> Vista parcial dos jogadores disponíveis. As posições podem ser provisórias.</p>}
      {board&&error&&<p className={s.notice}><AlertCircle size={16}/> A mostrar a última classificação recebida. <button onClick={()=>refreshRef.current()}>Tentar novamente</button></p>}
      {mode==='temporada'?<SeasonPanel/>:!board?
        <div className={s.loadingPanel} role="status">{error?<><AlertCircle size={36}/><h2>Ranking indisponível</h2><p>Não foi possível obter a classificação oficial.</p><button className={s.goldButton} onClick={()=>refreshRef.current()}>Tentar novamente <RefreshCw size={15}/></button></>:<><Trophy size={38}/><h2>A preparar o pódio</h2><div className={s.loadingBar}/><p>A sincronizar os jogadores reais.</p></>}</div>:
        <div className={s.layout}>
          <div className={s.competition}>
            {mode==='distrito'&&<section className={s.territories}>
              <div className={s.sectionHeading}><MapPin size={20}/><h2>CONQUISTA TERRITORIAL</h2><small>18 DISTRITOS + 2 REGIÕES</small></div>
              <div className={s.territoryIntro}><span>O mapa de Portugal é o teu campo de batalha.</span><span>Seleciona um território</span></div>
              <div className={s.mapGrid}><PortugalArenaMap cards={districts} selected={district} onSelect={chooseDistrict}/>
                <div className={s.districtInfo}>
                  <div className={s.districtCommandTitle}><span><MapPin size={14}/> TERRITÓRIO SELECIONADO</span><strong>{district}</strong></div>
                  <label className={s.selectWrap}><span className="sr-only">Selecionar distrito</span><select value={district} onChange={e=>chooseDistrict(e.target.value)}>{ALL_DISTRICTS_LIST.map(d=><option key={d}>{d}</option>)}</select><ChevronDown size={16}/></label>
                  <div className={s.districtPosition}><div><span>CLASSIFICAÇÃO NACIONAL</span><strong>{selectedDistrict?.pos?'#'+selectedDistrict.pos:'—'}</strong></div><div className={s.districtPositionIcon}><Trophy size={26}/></div></div>
                  <div className={s.districtNumbers}><div><Users size={15}/><strong>{amount(selectedDistrict?.totalPlayers||0)}</strong><small>Jogadores</small></div><div><Zap size={15}/><strong>{amount(selectedDistrict?.totalXp||0)}</strong><small>XP conjunto</small></div></div>
                  <div className={s.territoryPower}><div><span>PODER COMPETITIVO</span><strong>{Math.round((selectedDistrict?.totalXp||0)/Math.max(1,...districts.map(d=>d.totalXp))*100)}%</strong></div><div className={s.powerRail}><i style={{width:Math.min(100,(selectedDistrict?.totalXp||0)/Math.max(1,...districts.map(d=>d.totalXp))*100)+'%'}}/></div><small>XP acumulado em relação ao território líder</small></div>
                  <div className={s.districtLeader}><Crown size={16}/><div><small>LÍDER DO TERRITÓRIO</small>{selectedDistrict?.leader?<button type="button" className={s.territoryLeaderButton} onClick={()=>selectPlayer(selectedDistrict.leader!)}>{selectedDistrict.leaderName}<ChevronRight size={14}/></button>:<strong>Sem líder ativo</strong>}{selectedDistrict?.leader&&<span>{amount(selectedDistrict.leaderXp)} XP</span>}</div>{selectedDistrict?.leader&&<UserAvatar playerId={selectedDistrict.leader.uid} size="sm" src={selectedDistrict.leader.photoURL} name={selectedDistrict.leaderName} equippedFrame={selectedDistrict.leader.equippedFrame} showBadge={false}/>}</div>
                  {profile?.district&&normalize(profile.district)!==normalize(district)&&<button className={s.outlineButton} onClick={()=>{const match=ALL_DISTRICTS_LIST.find(d=>normalize(d)===normalize(profile.district));if(match)chooseDistrict(match)}}>Meu distrito <ArrowRight size={14}/></button>}
                </div>
              </div>
              <div className={s.mapLegend}><span><i/> Líder nacional</span><span><i/> Selecionado</span><span><i/> Territórios com XP</span></div>
              <p className={s.mapCredit}>Fonte dos limites: <a href="https://www.dgterritorio.gov.pt/atividades/cartografia/cartografia-tematica/caop" target="_blank" rel="noreferrer">DGT · CAOP 2025</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> · geometria simplificada e ilhas em escalas próprias.</p>
              <button className={s.disclosure} aria-expanded={districtDetails} onClick={()=>setDistrictDetails(v=>!v)}>Classificação dos territórios <ChevronDown size={16} className={districtDetails?s.chevronUp:''}/></button>
              {districtDetails&&<div className={s.territoryList}>{districts.map(d=><button key={d.name} aria-pressed={district===d.name} onClick={()=>chooseDistrict(d.name)}><strong>{d.pos?'#'+d.pos:'—'}</strong><span>{d.name}<small>{d.totalPlayers} jogadores</small></span><b>{amount(d.totalXp)} <small>XP</small></b></button>)}</div>}
            </section>}
            <div className={s.boardHeader}><div><span className={s.smallCaps}>{mode==='duelos'?'ARENA 1V1':mode==='distrito'?'LIGA DISTRITAL':'CAMPEONATO PORTUGUÊS'}</span><h2>{mode==='duelos'?'Mestres do Duelo':mode==='distrito'?district:'Elite Nacional'}</h2></div><div className={s.boardCount}><Users size={16}/><strong>{amount(ranked.length)}</strong><small>Jogadores</small></div></div>
            {!searching&&!nearby&&ranked.length>0&&<Podium players={ranked.slice(0,3)} mode={mode} uid={user?.uid} onSelect={selectPlayer}/>}
            <div className={s.personalMobile}><PersonalCard own={own} ownRegional={ownRegional} ownDuel={ownDuel} personal={personal} rival={rival} distance={distance} mode={mode} signedIn={!!user} authResolved={authResolved} onNearby={()=>{setNearby(true);setQuery('');setVisible(12)}} partial={board.partial}/></div>
            <section className={s.table}>
              <div className={s.tableTools}>
                <div className={s.viewButtons}><button aria-pressed={!nearby} onClick={()=>{setNearby(false);setQuery('');setVisible(12)}}><Trophy size={15}/> Top geral</button><button aria-pressed={nearby} disabled={!personal} onClick={()=>{setNearby(true);setQuery('');setVisible(12)}}><Target size={15}/> À minha volta</button></div>
                <label className={s.search}><Search size={17}/><input aria-label="Pesquisar jogadores" placeholder="Pesquisar jogador…" value={query} onChange={e=>{setQuery(e.target.value);setVisible(12)}}/>{query&&<button aria-label="Limpar pesquisa" onClick={()=>setQuery('')}><X size={15}/></button>}</label>
              </div>
              <div className={s.tableLegend}><span>POS.</span><span>JOGADOR</span><span>{unit(mode).toUpperCase()}</span></div>
              {list.length>0?<><Rows players={list.slice(0,visible)} mode={mode} uid={user?.uid} onSelect={selectPlayer}/>{list.length>visible&&<button className={s.loadMore} onClick={()=>setVisible(v=>v+12)}>Ver mais jogadores <ChevronDown size={17}/> <span>{visible}/{list.length}</span></button>}</>:<div className={s.emptyState}><Shield size={30}/><strong>{searching?'Nenhum jogador encontrado':ranked.length?'O pódio está completo':'Ainda sem jogadores classificados'}</strong><p>{searching?'Experimenta outro nome ou distrito.':ranked.length?'Os melhores desta liga estão no pódio.':'Entra em jogo e conquista a tua posição.'}</p></div>}
            </section>
          </div>
          <aside className={s.sidebar}>
            <PersonalCard own={own} ownRegional={ownRegional} ownDuel={ownDuel} personal={personal} rival={rival} distance={distance} mode={mode} signedIn={!!user} authResolved={authResolved} onNearby={()=>{setNearby(true);setQuery('');setVisible(12)}} partial={board.partial}/>
            {mode!=='distrito'&&<section className={s.districtPreview}><div className={s.sectionHeading}><Flag size={19}/><h2>PORTUGAL EM JOGO</h2></div>
              {districts.filter(d=>d.pos>0).slice(0,3).map((d,i)=><button className={s.miniTerritory} key={d.name} onClick={()=>{chooseDistrict(d.name);switchMode('distrito')}}><strong data-rank={i+1}>#{d.pos}</strong><span>{d.name}<small>{d.totalPlayers} jogadores</small></span><b>{amount(d.totalXp)} XP</b></button>)}
              <button className={s.outlineButton} onClick={()=>switchMode('distrito')}>Explorar todos os territórios <ArrowRight size={15}/></button>
            </section>}
          </aside>
        </div>}
      <footer className={s.footer}><Shield size={13}/> <span>Classificação baseada nos registos de jogadores.</span>{board&&<time dateTime={board.timestamp} suppressHydrationWarning>Atualizado {new Date(board.timestamp).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Lisbon'})}</time>}</footer>
    </main>
    {selected&&createPortal(<PlayerProfileModal player={selected} isOpen onClose={()=>setSelected(null)}/>,document.body)}
  </div>
}

function PersonalCard({own,ownRegional,ownDuel,personal,rival,distance,mode,signedIn,authResolved,onNearby,partial}:{
  own?:RankingPlayer;ownRegional?:RankingPlayer;ownDuel?:RankingPlayer;personal?:RankingPlayer;rival?:RankingPlayer|null;distance:number|null;mode:ArenaMode;signedIn:boolean;authResolved:boolean;onNearby:()=>void;partial:boolean
}) {
  return <section className={s.personal}>
    <div className={s.personalHeading}><Target size={17}/><strong>A TUA POSIÇÃO</strong>{own&&<Movement player={own}/>}</div>
    {!authResolved?<div className={s.join}><p>A sincronizar a tua conta…</p></div>:!signedIn?<div className={s.join}><div><strong>Faz história.</strong><p>Entra para ver a tua classificação.</p></div><Link className={s.goldButton} href="/entrar?redirect=/rankings">Entrar <ArrowRight size={15}/></Link></div>:
      !own?<div className={s.join}><div><strong>Ainda sem posição disponível</strong><p>Joga uma partida e volta à liga.</p></div><Link className={s.goldButton} href="/jogar">Jogar <ArrowRight size={15}/></Link></div>:
      <>
        <div className={s.personalIdentity}><UserAvatar playerId={own.uid} src={own.photoURL} name={own.displayName} size="sm" equippedFrame={own.equippedFrame} isCurrentUser showBadge={false}/><div><strong>{own.displayName}</strong><small>{own.district||'Portugal'} · NV. {own.level}</small></div><span className={s.yourScore}>{amount(own.xp)} <small>XP</small></span></div>
        <div className={s.personalStats}><div><span>NACIONAL</span><strong>#{own.pos}</strong></div><div><span>DISTRITO</span><strong>{ownRegional?.pos?'#'+ownRegional.pos:'—'}</strong></div><div><span>DUELOS</span><strong>{ownDuel?.pos?'#'+ownDuel.pos:'—'}</strong></div></div>
        {personal&&<div className={s.rival}><div>{personal.pos===1?<strong><Crown size={15}/> Lideras esta classificação{partial?' parcial':''}!</strong>:rival&&distance!==null?<><strong>Próximo alvo: {rival.displayName}</strong><small>{amount(distance)} {unit(mode)} para ultrapassar a sua marca atual</small></>:null}</div><button onClick={onNearby} className={s.targetButton} title="Ver jogadores à minha volta" aria-label="Ver jogadores à minha volta"><Target size={18}/></button></div>}
      </>}
  </section>
}
