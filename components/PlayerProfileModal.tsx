'use client'

import React, { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import { Award, BookOpen, CalendarDays, Crown, Flag, Flame, Gamepad2, MapPin, Medal, RefreshCw, Shield, Swords, Target, TrendingUp, Trophy, X, Zap } from 'lucide-react'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { LivingTitle } from '@/components/ui/LivingTitle'
import { useAuth } from '@/components/auth-provider'
import { calculateCompetitiveDivision, type CompetitiveDivision } from '@/lib/rankings'
import { leagueFor } from '@/lib/competition-core'
import { formatPosition } from '@/lib/format-position'
import s from './PlayerProfileModal.module.css'

export interface PlayerProfileData {
  id:string; username:string; avatarUrl?:string; equippedFrame?:string; level:number; xp:number; title?:string; district?:string; city?:string; virtualMoney?:number; rankPosition?:number; districtRankPosition?:number; rankingPartial?:boolean; isVip?:boolean; rating?:number; division?:CompetitiveDivision;
  stats?: {duelsWon:number;duelsLost?:number;duelsDrawn?:number;duelsTotal:number;accuracyRate:number;streak?:number}
  badges?: {icon:string;name:string}[]
}
interface PlayerProfileModalProps { player:PlayerProfileData|null;isOpen:boolean;onClose:()=>void;onChallenge?:(playerUid:string)=>void }
type Achievement={id:string;title:string;description:string;category:string;icon:string}
type PublicDetails={wins1v1:number;losses1v1:number;draws1v1:number;duelsPlayed:number;rating:number;answered:number;correct:number;accuracy:number|null;gamesPlayed:number;bestStreak:number|null;favoriteCategory:string|null;joined:string|null;achievements:Achievement[]}
const fmt=(n:number)=>new Intl.NumberFormat('pt-PT').format(n)
const achievementStyles:Record<string,{color:string;icon:typeof Trophy}>={geral:{color:'#48e3a8',icon:Trophy},duelos:{color:'#ff6f80',icon:Swords},sequencias:{color:'#ffb35f',icon:Flame},categorias:{color:'#bd9cff',icon:Target},distritos:{color:'#6bd5ff',icon:Flag},maluco:{color:'#f39df4',icon:Zap},especiais:{color:'#f5cf76',icon:Crown}}
function Laurel({right=false}:{right?:boolean}){return <svg className={s.laurel} data-right={right} viewBox="0 0 64 132" fill="none" aria-hidden="true"><path d="M56 126C14 105 3 62 25 6" stroke="#b48b3a" strokeWidth="2"/>{Array.from({length:7},(_,i)=><g key={i} transform={'translate('+(15+i*i*.78)+' '+(17+i*15)+') rotate('+(-22+i*6)+')'}><path d="M0 10Q-17 1-11-15Q3-7 0 10" fill="#eac674"/><path d="M1 10Q19 3 17-11Q4-8 1 10" fill="#a87a31"/></g>)}</svg>}
function Heading({icon,children}:{icon:ReactNode;children:ReactNode}){return <h3 className={s.heading}><i/>{icon}<span>{children}</span><i/></h3>}
function Metric({icon,label,value,tone='#dcebf4'}:{icon:ReactNode;label:string;value:ReactNode;tone?:string}){return <div className={s.metric} style={{'--tone':tone} as CSSProperties}>{icon}<small>{label}</small><strong>{value}</strong></div>}
function Badge({item}:{item:Achievement}){const design=achievementStyles[item.category]||achievementStyles.geral,Icon=design.icon;return <article className={s.badge} style={{'--medal':design.color} as CSSProperties}><div className={s.medal}><Icon size={20}/></div><div><strong>{item.title}</strong><small>{item.description}</small></div></article>}

export default function PlayerProfileModal({player,isOpen,onClose,onChallenge}:PlayerProfileModalProps){
  const {user}=useAuth()
  const uid=player?.id
  const [detail,setDetail]=useState<{uid:string;data:PublicDetails}|null>(null)
  const [failure,setFailure]=useState<string|null>(null)
  const [retry,setRetry]=useState(0)
  const [expanded,setExpanded]=useState(false)
  const panel=useRef<HTMLDivElement>(null)
  const close=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    if(!isOpen||!uid)return
    const controller=new AbortController()
    setDetail(null);setFailure(null);setExpanded(false)
    fetch('/api/public-player?uid='+encodeURIComponent(uid),{cache:'no-store',signal:controller.signal}).then(async res=>{
      const body=await res.json()
      if(!res.ok||!body.success)throw Error('Não foi possível confirmar os dados.')
      if(!controller.signal.aborted)setDetail({uid,data:body.profile})
    }).catch(()=>{if(!controller.signal.aborted)setFailure(uid)})
    return ()=>controller.abort()
  },[uid,isOpen,retry])
  useEffect(()=>{
    if(!isOpen)return
    const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow
    document.body.style.overflow='hidden';close.current?.focus()
    const keys=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();onClose()}
      if(event.key==='Tab'&&panel.current){const items=Array.from(panel.current.querySelectorAll<HTMLElement>('button:not([disabled]),a[href]'));if(!items.length)return;const first=items[0],last=items[items.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}}
    }
    document.addEventListener('keydown',keys)
    return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',keys);previous?.focus()}
  },[isOpen,onClose])
  if(!isOpen||!player)return null
  const d=detail && detail.uid===uid?detail.data:null
  const wins=d?.wins1v1??player.stats?.duelsWon??0,losses=d?.losses1v1??player.stats?.duelsLost??0,draws=d?.draws1v1??player.stats?.duelsDrawn??0
  const games=Math.max(d?.duelsPlayed??player.stats?.duelsTotal??0,wins+losses+draws)
  const rating=games>0?(d?.rating??player.rating??1000):1000
  const division=calculateCompetitiveDivision(rating,games),tone=games>0?leagueFor(rating).color:'#9cbbca'
  const rank=player.rankPosition,districtRank=player.districtRankPosition
  const rankLabel=(n?:number)=>n?(player.rankingPartial?'~':'')+formatPosition(n):'—'
  const joined=d?.joined?new Date(d.joined+'-01T12:00:00Z').toLocaleDateString('pt-PT',{month:'short',year:'numeric',timeZone:'UTC'}):'—'
  const self=user?.uid===player.id
  const achievements=d?.achievements??[]
  const shown=expanded?achievements:achievements.slice(0,6)
  return <div className={s.overlay} onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
    <div className={s.panel} role="dialog" aria-modal="true" aria-label={'Perfil de '+player.username} ref={panel} data-profile-design="prestige-v1">
      <button type="button" className={s.close} onClick={onClose} aria-label="Fechar perfil" ref={close}><X size={21}/></button>
      <header className={s.hero}>
        <div className={s.heroArt} aria-hidden="true"/>
        <div className={s.particles} aria-hidden="true"/>
        <div className={s.portrait}>
          <Laurel/><Laurel right/>
          {rank===1&&!player.rankingPartial&&<Crown className={s.crown}/>}
          <div className={s.avatar}><UserAvatar playerId={player.id} src={player.avatarUrl} name={player.username} activeFrame={player.equippedFrame} equippedFrame={player.equippedFrame} size="xl" borderGlowColor="#39e8ff"/></div>
          {rank&&<span className={s.rank}>{rankLabel(rank)}</span>}
        </div>
        <h2>{player.username}</h2>
        <LivingTitle title={player.title||'Noviço da Nação'}/>
        <div className={s.identity}><span><MapPin size={14}/>{player.city||player.district||'Distrito não indicado'}</span><span><TrendingUp size={14}/> Nível {player.level}</span><strong><Zap size={14}/>{fmt(player.xp)} XP</strong></div>
      </header>
      <div className={s.content}>
        <section className={s.division} style={{'--division':tone} as CSSProperties}>
          <h3><Swords size={16}/> DIVISÃO COMPETITIVA 1V1</h3>
          <div className={s.divisionBody}><div className={s.crest}><Shield/><Swords/></div><div><small>Divisão</small><strong>{division}</strong></div><div className={s.elo}><small>Rating ELO</small><strong>{fmt(rating)}</strong>{!games&&<em>Inicial</em>}</div></div>
        </section>
        <div className={s.grid4}><Metric icon={<Trophy/>} label="Vitórias 1v1" value={fmt(wins)} tone="#42e8ac"/><Metric icon={<Swords/>} label="Derrotas 1v1" value={fmt(losses)} tone="#ff7385"/><Metric icon={<Shield/>} label="Empates 1v1" value={fmt(draws)}/><Metric icon={<TrendingUp/>} label="Taxa de vitórias" value={games?Math.round(wins/games*100)+'%':'—'} tone="#38dfff"/></div>
        <Heading icon={<TrendingUp size={17}/>}>Desempenho no jogo</Heading>
        <div className={s.infoGrid}><Metric icon={<Swords/>} label="Total de duelos" value={fmt(games)}/><Metric icon={<Target/>} label="Precisão geral" value={d?.accuracy!=null?d.accuracy+'%':'—'}/><Metric icon={<Flame/>} label="Melhor sequência" value={d?.bestStreak!=null?fmt(d.bestStreak)+' acertos':'—'}/><Metric icon={<BookOpen/>} label="Categoria mais jogada" value={d?.favoriteCategory||'—'}/><Metric icon={<Gamepad2/>} label="Partidas" value={d?fmt(d.gamesPlayed):'—'}/><Metric icon={<Award/>} label="Respostas certas" value={d?fmt(d.correct):'—'}/></div>
        <Heading icon={<Trophy size={18}/>}>Conquistas {d?'· '+achievements.length:''}</Heading>
        {!d?<div className={s.notice} role="status">{failure===uid?<><span>Não foi possível confirmar as conquistas.</span><button onClick={()=>setRetry(x=>x+1)}><RefreshCw size={15}/> Tentar novamente</button></>:<><RefreshCw className={s.spin} size={16}/> A consultar conquistas reais…</>}</div>:shown.length?<><div className={s.badges}>{shown.map(item=><Badge key={item.id} item={item}/>)}</div>{achievements.length>6&&<button className={s.more} onClick={()=>setExpanded(v=>!v)}>{expanded?'Mostrar menos':'Ver todas as '+achievements.length+' conquistas'}</button>}</>:<div className={s.notice}><Medal size={24}/><span>O legado deste jogador está a começar. Ainda sem conquistas confirmadas.</span></div>}
        <Heading icon={<Shield size={17}/>}>Informações do jogador</Heading>
        <div className={s.infoGrid}><Metric icon={<Trophy/>} label="Ranking nacional" value={rankLabel(rank)}/><Metric icon={<MapPin/>} label="Ranking do distrito" value={rankLabel(districtRank)}/><Metric icon={<CalendarDays/>} label="Entrada no jogo" value={joined}/><Metric icon={<Medal/>} label="Moldura equipada" value={player.equippedFrame?<span className={s.miniFrame}><UserAvatar playerId={player.id} src={player.avatarUrl} name={player.username} equippedFrame={player.equippedFrame} size="sm"/></span>:'Padrão'}/></div>
        {player.rankingPartial&&<p className={s.fine}>Posições provisórias: classificação parcial.</p>}
      </div>
      <footer className={s.footer}>{self?<Link className={s.cta} href="/perfil"><Shield size={20}/> O meu perfil</Link>:onChallenge?<button className={s.cta} onClick={()=>onChallenge(player.id)}><Swords size={20}/> Desafiar para duelo 1v1</button>:<Link className={s.cta} href="/jogar/competitivo"><Swords size={20}/> Desafiar para duelo 1v1</Link>}{!self&&!onChallenge&&<small>Cria uma sala privada e partilha o convite com o jogador.</small>}</footer>
    </div>
  </div>
}
