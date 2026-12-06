'use client'

import { formatPosition } from '@/lib/format-position'
import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronDown, ChevronRight, Crown, Flag, MapPin, Shield, Target, TrendingUp, Users, Zap } from 'lucide-react'
import { UserAvatar } from '@/components/ui/UserAvatar'
import type { DistrictCardData, RankingPlayer } from '@/lib/rankings'
import { amount } from './arena-data'
import { compareTerritories, playerContribution, territorialObjective } from './territorial-data'
import PortugalArenaMap from './PortugalArenaMap'
import s from './ranking-arena.module.css'

type Props={cards:DistrictCardData[];selected:string;own?:RankingPlayer;home?:string;signedIn:boolean;authResolved:boolean;partial:boolean;stale:boolean;timestamp:string;onSelect:(district:string)=>void;onPlayer:(player:RankingPlayer)=>void;onStandings:()=>void}
const percentLabel=(n:number)=>n>0&&n<1?'<1%':Math.round(n)+'%'
export default function TerritoryConquest({cards,selected,own,home,signedIn,authResolved,partial,stale,timestamp,onSelect,onPlayer,onStandings}:Props) {
  const [expanded,setExpanded]=useState(false)
  const [changes,setChanges]=useState<Record<string,{xp:number;from:number;to:number}>>({})
  const baseline=useRef<{cards:DistrictCardData[];partial:boolean}|null>(null)
  useEffect(()=>{
    // Only compare like-for-like snapshots. No fictional weekly change, activity or history.
    if(partial){baseline.current=null;setChanges({});return}
    if(!baseline.current||baseline.current.partial!==partial){baseline.current={cards,partial};setChanges({});return}
    if(!stale)setChanges(compareTerritories(cards,baseline.current.cards))
  },[cards,partial,stale])
  const card=cards.find(c=>c.name===selected)
  const homeCard=cards.find(c=>c.name===home)
  const contribution=playerContribution(own,homeCard)
  const objective=territorialObjective(cards,selected)
  const ownObjective=home?territorialObjective(cards,home):null
  const leaders=cards.filter(c=>c.pos>0).slice(0,3)
  const totalXp=cards.reduce((sum,c)=>sum+c.totalXp,0)
  const totalPlayers=cards.reduce((sum,c)=>sum+c.totalPlayers,0)
  const active=cards.filter(c=>c.totalXp>0).length
  const delta=partial?undefined:changes[selected]
  const compare=homeCard&&card&&home!==selected?homeCard.totalXp-card.totalXp:null
  const cta=!authResolved?null:!signedIn?<Link className={s.conquestPlay} href="/entrar?redirect=/rankings">Entrar na conquista <ArrowRight size={17}/></Link>:!home?<Link className={s.conquestPlay} href="/perfil">Definir território <ArrowRight size={17}/></Link>:<Link className={s.conquestPlay} href="/jogar"><Zap size={17}/> Reforçar {home} <ArrowRight size={17}/></Link>
  return <section className={`${s.territories} ${s.conquestV2}`} aria-label="Conquista territorial">
    <div className={s.conquestHeader}>
      <div className={s.conquestCrest}><Flag size={23}/></div>
      <div><div className={s.conquestKicker}>LIGA DOS TERRITÓRIOS <span>·</span> PORTUGAL</div><h2>CONQUISTA TERRITORIAL</h2><p>Cada XP conta para a tua terra.</p></div>
      <span className={s.conquestLive} data-stale={stale||partial}><i/>{stale?'Última leitura':partial?'Parcial':'Oficial'}</span>
    </div>
    <div className={s.conquestNational}><div><Flag size={14}/><strong>{active}<small>/20</small></strong><span>Com XP</span></div><div><Users size={14}/><strong>{amount(totalPlayers)}</strong><span>Jogadores</span></div><div><Zap size={14}/><strong>{amount(totalXp)}</strong><span>XP conjunto</span></div></div>
    <div className={s.conquestGrid}>
      <PortugalArenaMap cards={cards} selected={selected} home={home} onSelect={onSelect} partial={partial}/>
      <div className={s.conquestDetail} aria-label="Informação do território">
        <div className={s.conquestDetailTitle}><MapPin size={19}/><div><span>{selected===home?'A TUA TERRA':'RELATÓRIO TERRITORIAL'}</span><h3>{selected}</h3></div><b data-champion={card?.pos===1}>{formatPosition(card?.pos)}</b></div>
        <div className={s.conquestStats}><div><Users size={16}/><strong>{amount(card?.totalPlayers||0)}</strong><small>Jogadores</small></div><div><Zap size={16}/><strong>{percentLabel(totalXp>0?(card?.totalXp||0)/totalXp*100:0)}</strong><small>XP nacional</small></div></div>
        {delta&&<div className={s.conquestChange} role="status"><TrendingUp size={15}/><span>Desde que abriste esta vista: {delta.xp!==0&&<b>{delta.xp>0?'+':'−'}{amount(Math.abs(delta.xp))} XP</b>}{delta.from!==delta.to&&<span> {formatPosition(delta.from)} → {formatPosition(delta.to)}</span>}</span></div>}
        {objective&&<div className={s.conquestObjective}><div><Target size={15}/><span>{objective.kind==='lead'?'DEFENDER O TRONO':'PRÓXIMO ALVO'}</span></div><strong>{objective.kind==='lead'?(objective.rival?'+'+amount(objective.gap)+' XP':'Território líder'):(objective.rival?amount(objective.gap)+' XP':'Entrar na classificação')}</strong><p>{objective.kind==='lead'?(objective.rival?'Vantagem atual sobre '+objective.rival:'Ainda sem rival classificado.'):objective.rival?'XP necessários para ultrapassar '+objective.rival:'O primeiro XP coloca o território em jogo.'}</p>{objective.kind==='chase'&&<div className={s.conquestProgress} role="progressbar" aria-label="Progresso até à marca do território rival" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(objective.progress)}><i style={{width:objective.progress+'%'}}/></div>}</div>}
        {compare!==null&&homeCard&&<div className={s.conquestComparison}><Shield size={14}/><span><b>{homeCard.name}</b> {compare===0?'tem o mesmo XP':compare>0?'tem mais '+amount(compare)+' XP':'tem menos '+amount(-compare)+' XP'} que {selected}.</span></div>}
        <div className={s.conquestLeader}><Crown size={18}/>{card?.leader&&card.totalXp>0?<><UserAvatar playerId={card.leader.uid} size="sm" src={card.leader.photoURL} name={card.leaderName} equippedFrame={card.leader.equippedFrame} showBadge={false}/><div><span>LÍDER DO TERRITÓRIO</span><button type="button" onClick={()=>onPlayer(card.leader!)}>{card.leaderName} <ChevronRight size={15}/></button><small>{amount(card.leaderXp)} XP</small></div></>:<div><span>LÍDER DO TERRITÓRIO</span><strong>Ainda sem líder com XP</strong><small>O próximo jogador pode abrir caminho.</small></div>}</div>
        <button type="button" className={s.conquestStandings} onClick={onStandings}>Ver jogadores de {selected} <ArrowRight size={16}/></button>
      </div>
    </div>
    <div className={s.conquestHome}>
      <div className={s.conquestHomeTop}><Shield size={20}/><div><span>O TEU ESTANDARTE</span><strong>{home||(!authResolved?'A sincronizar…':signedIn?'Escolhe a tua terra':'Defende a tua região')}</strong></div>{homeCard&&<button type="button" onClick={()=>onSelect(homeCard.name)} className={s.conquestLocate} aria-label="Localizar o meu território"><MapPin size={15}/> Localizar</button>}</div>
      {contribution&&homeCard?<div className={s.conquestContribution}><div><span>O teu contributo</span><b>{amount(contribution.xp)} XP</b></div><div className={s.conquestProgress} role="progressbar" aria-label="Percentagem do teu XP no território" aria-valuenow={Math.round(contribution.percent)} aria-valuemin={0} aria-valuemax={100}><i style={{width:contribution.percent+'%'}}/></div><small>{percentLabel(contribution.percent)} {partial?'do XP visível de':'do XP de'} {homeCard.name}{homeCard.pos?' · '+formatPosition(homeCard.pos)+' nacional':''}</small></div>:<p>{signedIn&&home?'O teu contributo aparece quando o perfil estiver na classificação.':'Os pontos que ganhares são somados ao território do teu perfil.'}</p>}
      {ownObjective&&<div className={s.homeTarget}><Target size={14}/><span>{ownObjective.kind==='lead'?ownObjective.rival?<>{amount(ownObjective.gap)} XP de vantagem sobre {ownObjective.rival}.</>:'A tua terra lidera a classificação.':ownObjective.rival?<>Faltam <b>{amount(ownObjective.gap)} XP</b> ao território para ultrapassar {ownObjective.rival}.</>:'Ganha XP para entrar na classificação.'}</span></div>}
      {cta}
    </div>
    <div className={s.conquestLeaderboard}><div className={s.conquestLeaderTitle}><Crown size={17}/><strong>Territórios dominantes</strong><span>XP ACUMULADO</span></div>{leaders.length?leaders.map(c=><button type="button" key={c.name} aria-pressed={selected===c.name} onClick={()=>onSelect(c.name)}><b data-place={c.pos}>{String(c.pos).padStart(2,'0')}</b><span>{c.name}<small>{amount(c.totalPlayers)} jogadores</small></span><strong>{amount(c.totalXp)} <small>XP</small></strong><ChevronRight size={14}/></button>):<p>Ainda não existem territórios com XP.</p>}
      <button type="button" className={s.conquestAll} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Ocultar classificação':'Ver os 20 territórios'} <ChevronDown size={16} className={expanded?s.chevronUp:''}/></button>
      {expanded&&<div className={s.territoryList}>{cards.map(c=><button key={c.name} aria-pressed={selected===c.name} onClick={()=>onSelect(c.name)}><strong>{formatPosition(c.pos)}</strong><span>{c.name}<small>{amount(c.totalPlayers)} jogadores</small></span><b>{amount(c.totalXp)} <small>XP</small></b></button>)}</div>}
    </div>
    <div className={s.conquestFoot}><span><i/> {stale?'Última leitura':partial?'Dados parciais':'Atualizado'} <time dateTime={timestamp}>{new Date(timestamp).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Lisbon'})}</time> · sincronização a cada 30 s quando aberto</span><span>Os territórios competem pelo XP acumulado dos perfis. Não há posse exclusiva de distritos nem prémios automáticos.</span><span>Limites: <a href="https://www.dgterritorio.gov.pt/atividades/cartografia/cartografia-tematica/caop" target="_blank" rel="noreferrer">DGT · CAOP 2025</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Geometria simplificada, relevo ilustrativo, ilhas ampliadas.</span></div>
  </section>
}
