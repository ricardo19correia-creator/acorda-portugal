'use client'

import { LivingTitle } from '@/components/ui/LivingTitle'


import { formatPosition } from '@/lib/format-position'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { createPortal } from 'react-dom'
import {
  AlertCircle, ArrowRight, ChevronDown, ChevronRight, Crown, Flag,
  RefreshCw, Search, Share2, Shield, Swords, Target, TrendingDown,
  TrendingUp, Trophy, Users, X, Zap
} from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { SiteHeader } from '@/components/site-header'
import { UserAvatar } from '@/components/ui/UserAvatar'
import PlayerProfileModal, { type PlayerProfileData } from '@/components/PlayerProfileModal'
import { ALL_DISTRICTS_LIST, computeDistrictCards, type RankingPlayer } from '@/lib/rankings'
import { amount, normalize, rankPlayers, score, searchPlayers, type ArenaMode } from './arena-data'
import TerritoryConquest from './TerritoryConquest'
import RankingShare from './RankingShare'
import s from './ranking-arena.module.css'

export type RankingFilterMode = ArenaMode
type VirtualStanding = {id:string;name:string;district:string;avatar:string;xp:number;matches:number;answers:number;correct:number}
type Board = {players:RankingPlayer[]; virtualPlayers?:VirtualStanding[]|null; timestamp:string; partial:boolean}
const tabs = [
  { id: 'nacional', label: 'Nacional', icon: Trophy },
  { id: 'distrito', label: 'Distritos', icon: Flag },
  { id: 'duelos', label: 'Duelos históricos', icon: Swords },
] as const
const unit = (mode:ArenaMode) => mode === 'duelos' ? 'Vitórias' : 'XP'

function ChampionshipTrophy() {
  return <img className={s.heroTrophy} src="/images/ranking/trophy-elite.svg" alt="" aria-hidden="true" width={360} height={330}/>
}

function Movement({player}:{player:RankingPlayer}) {
  if (!player.weeklyMovement) return null
  const up = player.weeklyMovement > 0
  const Icon = up ? TrendingUp:TrendingDown
  return <span className={up?s.up:s.down} title={up?'Subiu posições':'Desceu posições'}><Icon size={12}/>{up?'+':''}{player.weeklyMovement}</span>
}
function Podium({players,mode,uid,onSelect}:{players:RankingPlayer[];mode:ArenaMode;uid?:string;onSelect:(p:RankingPlayer)=>void}) {
  return <section className="ap-finals" aria-label="Pódio da classificação">
    <div className="ap-finals-head"><div><span className="ap-kicker"><i/> HALL DA GLÓRIA / TOP 03</span><h3>Os imortais</h3></div><span className="ap-finals-unit"><Trophy size={14}/>{unit(mode)}</span></div>
    <div className="ap-finals-grid">
      {[0,1,2].map(i=>{
        const p=players[i],rank=i+1,current=Boolean(uid&&p?.uid===uid);
        const tint=['#ffdc89','#b5deff','#ff9e72'][i];
        return <article key={rank} className="ap-finalist" data-rank={rank} data-vacant={!p} style={{'--ap-metal':tint} as React.CSSProperties}>
          <div className="ap-finalist-back" aria-hidden="true"/>
          <span className="ap-rank-watermark" aria-hidden="true">0{rank}</span>
          <div className="ap-finalist-label"><span>{rank===1?'CAMPEÃO':rank===2?'VICE-CAMPEÃO':'TERCEIRO LUGAR'}</span><b>#{String(rank).padStart(2,'0')}</b></div>
          <div className="ap-portrait-scene">
            <div className="ap-energy-plane" aria-hidden="true"><i/><i/><i/></div>
            <div className="ap-avatar-orbit">
              {p?<UserAvatar playerId={p.uid} src={p.photoURL} name={p.displayName} equippedFrame={p.equippedFrame} rank={rank} size={rank===1?'lg':'md'} className="ap-portrait" isCurrentUser={current} showBadge={false}/>:<div className="ap-empty-portrait"><Shield size={29}/></div>}
            </div>
            <svg className="ap-prism" viewBox="0 0 240 88" aria-hidden="true">
              <defs>
                <linearGradient id={'ap-surface-'+rank} x1="0" x2="1" y1="0" y2="1"><stop stopColor={tint}/><stop offset=".25" stopColor="#263644"/><stop offset=".58" stopColor="#0d131c"/><stop offset="1" stopColor={tint}/></linearGradient>
                <linearGradient id={'ap-front-'+rank} x1="0" x2="0" y1="0" y2="1"><stop stopColor="#26313d"/><stop offset="1" stopColor="#070a10"/></linearGradient>
              </defs>
              <path d="M22 30 55 9 185 9 218 30 218 53 187 76 53 76 22 53Z" fill="#06080e" opacity=".8"/>
              <path d="M22 30 53 52 187 52 218 30 218 51 187 73 53 73 22 51Z" fill={'url(#ap-front-'+rank+')'} stroke={tint} strokeOpacity=".42"/>
              <path d="M22 30 55 9 185 9 218 30 187 52 53 52Z" fill={'url(#ap-surface-'+rank+')'} stroke={tint} strokeWidth="1.5"/>
              <path d="M48 30 71 17 169 17 192 30 169 43 71 43Z" fill="#090d15" stroke={tint} strokeOpacity=".7"/>
              <path d="M58 62H182" stroke={tint} strokeWidth="2" className="ap-prism-light"/>
              <path d="M28 34 53 52H187L213 34" stroke={tint} fill="none" strokeWidth="1.5"/>
            </svg>
          </div>
          <div className="ap-finalist-info">
            {p?<button type="button" className="ap-finalist-name" onClick={()=>onSelect(p)} title={p.displayName}>{p.displayName}</button>:<span className="ap-finalist-name">Lugar livre</span>}
            <div className="ap-finalist-meta">{p?.district||'—'}{current&&<b>TU</b>}</div>
            {p?.title&&<LivingTitle title={p.title}/>}
            <div className="ap-finalist-score"><strong>{p?amount(score(p,mode)):'—'}</strong><span>{unit(mode)}</span></div>
          </div>
          <div className="ap-finalist-foot"><span>{['OURO','PRATA','BRONZE'][i]}</span>{p&&<button type="button" onClick={()=>onSelect(p)} aria-label={'Ver perfil de '+p.displayName}><ChevronRight size={17}/></button>}</div>
        </article>
      })}
    </div>
    <div className="ap-finals-caption"><span><i/> CLASSIFICAÇÃO OFICIAL</span><span>{players.length}/3 lugares ocupados</span></div>
  </section>
}

function FinalsStyles(){
  return <style>{`
    .ap-finals{--ap-ink:#090d16;position:relative;isolation:isolate;padding:clamp(12px,3vw,24px);overflow:hidden;background:radial-gradient(ellipse at 50% 15%,#222c3c 0,transparent 58%),linear-gradient(145deg,#111722,#080b12 78%);border:1px solid #ffffff20;border-radius:22px;color:#f5f7fb;box-shadow:0 20px 46px #0007;margin-bottom:16px}
    .ap-finals-head{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin-bottom:18px}
    .ap-kicker{display:flex;align-items:center;gap:7px;color:#aab8ca;font-size:9px;letter-spacing:.13em;font-weight:800}
    .ap-kicker i,.ap-finals-caption i{display:inline-block;width:6px;height:6px;background:#67e8b3;border-radius:50%;box-shadow:0 0 8px #67e8b3}
    .ap-finals-head h3{font-size:clamp(25px,6.6vw,42px);line-height:1;letter-spacing:-.06em;margin:8px 0 0;font-weight:900;color:#f5f7fb}
    .ap-finals-unit{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:800;color:#e4c28b;border:1px solid #e4c28b40;padding:7px 10px;border-radius:8px}
    .ap-finals-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;perspective:900px}
    .ap-finalist{position:relative;isolation:isolate;min-width:0;display:grid;grid-template-rows:auto minmax(112px,auto) 1fr auto;align-items:center;text-align:center;padding:11px 9px 8px;border:1px solid color-mix(in srgb,var(--ap-metal) 30%,#171c27);border-radius:15px;overflow:hidden;background:linear-gradient(155deg,#202a39,#0a0e17 75%);box-shadow:0 5px 0 #05070c,0 12px 19px #0006;transition:transform .28s,border-color .28s}
    .ap-finalist[data-rank="1"]{grid-column:1/-1;min-height:240px;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);grid-template-rows:auto 1fr auto;gap:6px 12px;padding:14px;align-items:center;text-align:left;background:radial-gradient(ellipse at 28% 42%,#9b713b38,transparent 58%),linear-gradient(125deg,#2c2927,#101521 68%,#0a0f18);border-color:#e4c28b85}
    .ap-finalist-back{position:absolute;inset:0;z-index:-1;pointer-events:none;background:repeating-linear-gradient(124deg,transparent 0 22px,#ffffff05 23px 24px,transparent 25px 48px);mask-image:linear-gradient(90deg,#000,transparent 90%)}
    .ap-rank-watermark{position:absolute;right:-5px;top:17px;font-size:clamp(70px,23vw,160px);font-weight:950;line-height:1;letter-spacing:-.13em;color:transparent;-webkit-text-stroke:1px color-mix(in srgb,var(--ap-metal) 19%,transparent);pointer-events:none;z-index:-1}
    .ap-finalist-label{display:flex;align-items:center;justify-content:space-between;gap:4px;text-align:left;color:var(--ap-metal);font-size:clamp(8px,2.4vw,11px);font-weight:900;letter-spacing:.075em}
    .ap-finalist-label b{font-variant-numeric:tabular-nums;color:#eef3fa;font-size:12px;letter-spacing:0}
    .ap-finalist[data-rank="1"] .ap-finalist-label,.ap-finalist[data-rank="1"] .ap-finalist-foot{grid-column:1/-1}
    .ap-portrait-scene{position:relative;min-width:0;min-height:126px;display:grid;place-items:center;perspective:480px;isolation:isolate}
    .ap-finalist[data-rank="1"] .ap-portrait-scene{min-height:165px}
    .ap-avatar-orbit{position:relative;z-index:2;display:grid;place-items:center;width:76px;height:76px;margin-bottom:23px;border:1px solid color-mix(in srgb,var(--ap-metal) 65%,transparent);border-radius:50%;box-shadow:0 0 18px color-mix(in srgb,var(--ap-metal) 23%,transparent);animation:apLevitate 4.8s ease-in-out infinite}
    .ap-finalist[data-rank="1"] .ap-avatar-orbit{width:clamp(89px,28vw,130px);height:clamp(89px,28vw,130px);margin-bottom:28px}
    .ap-avatar-orbit .ap-portrait{width:88%;height:88%;z-index:3}
    .ap-avatar-orbit:before{content:"";position:absolute;inset:-6px;border:2px solid transparent;border-top-color:var(--ap-metal);border-right-color:var(--ap-metal);border-radius:50%;animation:apOrbit 7s linear infinite;pointer-events:none}
    .ap-empty-portrait{display:grid;place-items:center;width:66%;height:66%;border-radius:50%;background:#101622;color:#8190a3}
    .ap-prism{position:absolute;bottom:-4px;width:min(100%,180px);height:auto;overflow:visible;filter:drop-shadow(0 10px 9px #000a);z-index:1}
    .ap-finalist[data-rank="1"] .ap-prism{width:min(112%,240px);bottom:-7px}
    .ap-prism-light{animation:apPower 3s ease-in-out infinite}
    .ap-energy-plane{position:absolute;left:8%;right:8%;top:16%;bottom:16%;z-index:0;transform-style:preserve-3d;pointer-events:none}
    .ap-energy-plane i{position:absolute;inset:0;border:1px solid var(--ap-metal);opacity:.28;transform:rotateX(58deg) rotateZ(25deg);animation:apPlane 6s ease-in-out infinite}
    .ap-energy-plane i:nth-child(2){inset:10%;animation-delay:-2s;transform:rotateX(58deg) rotateZ(70deg)}
    .ap-energy-plane i:nth-child(3){inset:20%;animation-delay:-4s;transform:rotateX(58deg) rotateZ(115deg)}
    .ap-finalist[data-rank="2"] .ap-avatar-orbit{animation-delay:-1.6s}.ap-finalist[data-rank="3"] .ap-avatar-orbit{animation-delay:-3.2s}
    .ap-finalist[data-vacant="true"] .ap-avatar-orbit,.ap-finalist[data-vacant="true"] .ap-energy-plane i,.ap-finalist[data-vacant="true"] .ap-prism-light,.ap-finalist[data-vacant="true"] .ap-avatar-orbit:before{animation:none;opacity:.5}
    .ap-finalist-info{position:relative;display:flex;min-width:0;flex-direction:column;align-items:center;gap:4px;justify-content:center;z-index:2;padding:4px 0}
    .ap-finalist[data-rank="1"] .ap-finalist-info{align-items:flex-start}
    .ap-finalist-name{font:inherit;font-weight:850;font-size:clamp(12px,3.8vw,20px);color:#fff;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.15;background:none;border:0;padding:0;text-align:inherit}
    button.ap-finalist-name{cursor:pointer}button.ap-finalist-name:hover{text-decoration:underline}
    .ap-finalist[data-rank="1"] .ap-finalist-name{font-size:clamp(16px,5vw,32px);white-space:normal;overflow-wrap:anywhere}
    .ap-finalist-meta{display:flex;align-items:center;gap:6px;font-size:11px;color:#aab8c9;max-width:100%;flex-wrap:wrap}
    .ap-finalist-meta b{font-size:9px;color:#79f1b9;background:#12332c;border-radius:4px;padding:2px 5px}
    .ap-finalist-score{display:flex;align-items:baseline;gap:5px;margin:6px 0 4px;max-width:100%;flex-wrap:wrap}
    .ap-finalist-score strong{font-size:clamp(19px,6vw,32px);line-height:1;color:#f9fafc;font-weight:950;letter-spacing:-.055em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
    .ap-finalist[data-rank="1"] .ap-finalist-score strong{font-size:clamp(25px,8vw,48px)}
    .ap-finalist-score span{color:var(--ap-metal);font-size:10px;font-weight:800;text-transform:uppercase}
    .ap-finalist-foot{display:flex;align-items:center;justify-content:space-between;gap:6px;border-top:1px solid #ffffff17;padding-top:7px;min-height:31px;color:var(--ap-metal);font-weight:800;font-size:9px;letter-spacing:.12em;text-align:left}
    .ap-finalist-foot button{display:grid;place-items:center;width:30px;height:30px;border:1px solid #ffffff22;border-radius:7px;background:#ffffff0b;color:#fff;cursor:pointer}
    .ap-finalist button:focus-visible{outline:2px solid #80f5c2;outline-offset:3px}
    .ap-finals-caption{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:16px;font-size:9px;color:#8e9db0}
    .ap-finals-caption span:first-child{display:flex;align-items:center;gap:5px;font-weight:800;letter-spacing:.045em}
    @keyframes apLevitate{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
    @keyframes apOrbit{to{transform:rotate(360deg)}}
    @keyframes apPower{0%,100%{opacity:.55}50%{opacity:1;filter:drop-shadow(0 0 5px var(--ap-metal))}}
    @keyframes apPlane{0%,100%{opacity:.16;scale:.94}50%{opacity:.6;scale:1.06}}
    @media(min-width:1000px){.ap-finals-grid{grid-template-columns:repeat(3,minmax(0,1fr));align-items:end}.ap-finalist[data-rank="1"]{grid-column:2;grid-row:1;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(180px,auto) 1fr auto;text-align:center;min-height:360px}.ap-finalist[data-rank="1"] .ap-finalist-info{align-items:center}.ap-finalist[data-rank="2"]{grid-column:1;grid-row:1}.ap-finalist[data-rank="3"]{grid-column:3;grid-row:1}.ap-finalist[data-rank="1"] .ap-finalist-name{font-size:24px}.ap-finalist[data-rank="1"] .ap-finalist-score strong{font-size:36px}}
    @media(hover:hover){.ap-finalist:hover{transform:translateY(-3px);border-color:var(--ap-metal)}}
    @media(max-width:350px){.ap-finalist[data-rank="1"]{padding:10px;gap:4px}.ap-finals{padding:10px}.ap-finalist-label{letter-spacing:0}}
    @media(prefers-reduced-motion:reduce){.ap-finals *,.ap-finals *:before,.ap-finals *:after{animation:none!important;transition:none!important}}
    .${s.arena} .${s.personal},.${s.arena} .${s.table},.${s.arena} .${s.districtPreview}{background:linear-gradient(145deg,#161d29,#0a0e16 80%);border:1px solid #ffffff20;box-shadow:0 10px 24px #0005;border-radius:18px}
    .${s.arena} .${s.personalIdentity}{background:#1b2432;border:1px solid #ffffff1b;box-shadow:none}
    .${s.arena} .${s.personalIdentity}::before,.${s.arena} .${s.personalStats}>div::after{display:none}
    .${s.arena} .${s.personalStats}>div{background:linear-gradient(145deg,#222c3b,#101620);border:1px solid #ffffff20;box-shadow:0 4px 0 #080b10;min-height:90px}
    .${s.arena} .${s.personalStats}>div svg{animation:none;filter:none}
    .${s.arena} .${s.tableTitle},.${s.arena} .${s.tableTools},.${s.arena} .${s.tableLegend}{background:#101722;border-color:#ffffff13}
    .${s.arena} .${s.row}{background:#141c28;border-bottom-color:#ffffff12;box-shadow:none}
    .${s.arena} .${s.currentRow}{background:linear-gradient(90deg,#18332e,#131d29);box-shadow:inset 3px 0 #77e7b5}
    .${s.arena} .${s.rowRank}{background:#222c39;border-color:#ffffff1a;box-shadow:none}
    .${s.arena} .${s.tabs}{background:#111823;border:1px solid #ffffff20;box-shadow:none}
    .${s.arena} .${s.tabActive}{background:#21382f;border-color:#76d8ad;box-shadow:none}
    .${s.arena} .${s.boardCount}{background:#17222e;border-color:#ffffff20;box-shadow:none}
  `}</style>
}

function Rows({players,mode,uid,onSelect}:{players:RankingPlayer[];mode:ArenaMode;uid?:string;onSelect:(p:RankingPlayer)=>void}) {
  return <ol className={s.rows} aria-label="Jogadores classificados">
    {players.map(p=><li key={p.uid} className={`${s.row} ${p.uid===uid?s.currentRow:''}`}>
      <span className={s.rowRank} data-rank={p.pos}>{String(p.pos||0).padStart(2,'0')}</span>
      <UserAvatar playerId={p.uid} name={p.displayName} src={p.photoURL} equippedFrame={p.equippedFrame} size="sm" isCurrentUser={p.uid===uid} showBadge={false} className={s.rowAvatar}/>
      <button className={s.rowIdentity} onClick={()=>onSelect(p)} aria-label={`Ver perfil de ${p.displayName}`}>
        <span className={s.rowName}>{p.displayName}{p.uid===uid&&<b className={s.you}>TU</b>}</span>
        <span className={s.rowMeta}>{p.district||'Distrito não indicado'} <i/> NV. {p.level}{mode==='duelos'&&<><i/>{p.division}</>}</span>{p.title&&<LivingTitle title={p.title}/>}
      </button>
      <div className={s.rowScore}><strong>{amount(score(p,mode))}</strong><span>{mode==='duelos'? `${amount(p.rating)} RATING` : 'XP'} <Movement player={p}/></span></div>
      <button className={s.rowOpen} onClick={()=>onSelect(p)} aria-label={`Abrir perfil de ${p.displayName}`}><ChevronRight size={17}/></button>
    </li>)}
  </ol>
}

function VirtualStandings({players,mode,district,query}:{players:VirtualStanding[];mode:ArenaMode;district:string;query:string}) {
  const ranked=players.filter(p=>mode!=='distrito'||normalize(p.district)===normalize(district))
    .sort((a,b)=>(mode==='duelos'?b.matches-a.matches:b.xp-a.xp)||b.correct-a.correct||a.name.localeCompare(b.name,'pt'))
    .map((p,i)=>({...p,pos:i+1}))
  const term=normalize(query.trim())
  const filtered=ranked.filter(p=>!term||normalize(p.name).includes(term)||normalize(p.district).includes(term))
  return <section className={s.table} aria-label="Classificação de adversários virtuais" data-virtual-classifications>
    <div className={s.tableTitle}><span><Swords size={19}/><strong>Adversários virtuais</strong></span><small>{amount(filtered.length)} perfis</small></div>
    <p className={s.notice}>Classificação de treino {mode==='distrito'?'· '+district:''}. Não afeta a liga oficial.</p>
    <div className={s.tableLegend}><span>POS.</span><span>ADVERSÁRIO</span><span>{mode==='duelos'?'DUELOS INICIADOS':'XP'}</span></div>
    {filtered.length>0?<ol className={s.rows} aria-label="Perfis virtuais classificados">{filtered.map(p=><li className={s.row} key={p.id}>
      <span className={s.rowRank} data-rank={p.pos}>{String(p.pos).padStart(2,'0')}</span>
      <UserAvatar playerId={p.id} name={p.name} src={p.avatar} size="sm" isCurrentUser={false} showBadge={false} className={s.rowAvatar}/>
      <div className={s.rowIdentity}><span className={s.rowName}>{p.name}</span><span className={s.rowMeta}>{p.district} <i/> Virtual</span></div>
      <div className={s.rowScore}><strong>{amount(mode==='duelos'?p.matches:p.xp)}</strong><span>{mode==='duelos'?'PARTIDAS LIVRES':'XP DE TREINO'}</span></div>
      <span className={s.rowOpen} aria-hidden="true"><Swords size={15}/></span>
    </li>)}</ol>:<div className={s.emptyState}><Shield size={30}/><strong>Nenhum adversário virtual encontrado</strong><p>{term?'Experimenta outro nome ou distrito.':'Ainda sem perfis disponíveis nesta região.'}</p></div>}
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
  const [sharing,setSharing]=useState(false)
  const standingsRef=useRef<HTMLDivElement>(null)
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
  const districts=useMemo(()=>computeDistrictCards(national.map(p=>({...p,district:ALL_DISTRICTS_LIST.find(d=>normalize(d)===normalize(p.district||p.region))||p.district}))),[national])
  const districtBoard=useMemo(()=>rankPlayers(national,'distrito',district),[national,district])
  const ownDistrict=useMemo(()=>profile?.district?rankPlayers(national,'distrito',profile.district):[],[national,profile?.district])
  const ranked=mode==='duelos'?duel:mode==='distrito'?districtBoard:national
  const own=national.find(p=>p.uid===user?.uid)
  const personal=ranked.find(p=>p.uid===user?.uid)
  const ownRegional=ownDistrict.find(p=>p.uid===user?.uid)
  const ownDuel=duel.find(p=>p.uid===user?.uid)
  const home=ALL_DISTRICTS_LIST.find(d=>normalize(d)===normalize(own?.district||profile?.district))
  const rival=personal&&(personal.pos||0)>1?ranked[personal.pos!-2]:null
  const distance=rival&&personal?Math.max(0,score(rival,mode)-score(personal,mode)+1):null
  const nearbyPlayers=personal?ranked.slice(Math.max(0,personal.pos!-4),personal.pos!+2):[]
  const searching=Boolean(query.trim())
  const filtered=searchPlayers(nearby&&!searching?nearbyPlayers:ranked,query)
  const list=filtered
  const switchMode=(next:ArenaMode)=>{setMode(next);setQuery('');setNearby(false);setVisible(12)}
  const chooseDistrict=(d:string)=>{manualDistrict.current=true;setDistrict(d);setQuery('');setNearby(false);setVisible(12)}
  const selectPlayer=(p:RankingPlayer)=>{
    const nationalPos=national.find(n=>n.uid===p.uid)?.pos
    setSelected({id:p.uid,username:p.displayName,avatarUrl:p.photoURL,equippedFrame:p.equippedFrame,
      level:p.level,xp:p.xp,city:p.city,district:p.district||'Distrito não indicado',rankPosition:nationalPos,rankingPartial:board?.partial,
      districtRankPosition:p.district?rankPlayers(national,'distrito',p.district).find(n=>n.uid===p.uid)?.pos:undefined,
      isVip:!!p.isFounder,title:p.title,rating:p.rating,division:p.division,
      stats:{duelsWon:p.wins1v1,duelsLost:p.losses1v1,duelsDrawn:p.draws1v1??0,duelsTotal:p.duelsPlayed??(p.wins1v1+p.losses1v1+(p.draws1v1??0)),accuracyRate:p.accuracyRate,streak:p.streak},
      badges:[{icon:'⚡',name:`Nível ${p.level}`},...(nationalPos?[{icon:'🏆',name:`${formatPosition(nationalPos)} Nacional`}]:[])]})
  }

  return <div className={s.shell}><SiteHeader/>
    <main className={s.arena} data-ranking-design="hall-finals-v4"><FinalsStyles/>
      <header className={s.hero}>
        <div className={s.heroImage} aria-hidden="true"/>
        <div className={s.flagRail} aria-hidden="true"/>
        <div className={s.heroContent}>
          <div className={s.eyebrow}><span className={s.liveDot}/> DESAFIO NACIONAL <span className={s.heroDivider}/> LIGA OFICIAL</div>
          <h1><span>HALL DA</span> <em>GLÓRIA</em></h1>
          <p>Conquista o topo. Deixa a tua marca.</p>
        </div>
        <div className={s.heroArt}><ChampionshipTrophy/></div>
        <div className={s.heroActions}>
            <span className={s.liveState}><span className={board&&!error?s.onlineDot:s.waitDot}/>{error?'Ligação indisponível':board?'Classificação oficial':'A sincronizar'}</span>
            <button type="button" onClick={()=>refreshRef.current()} disabled={refreshing} className={s.iconAction} aria-label="Atualizar ranking" title="Atualizar ranking"><RefreshCw size={15} className={refreshing?s.spin:''}/></button>
            <button type="button" onClick={()=>setSharing(true)} className={s.shareAction} aria-label="Partilhar o meu progresso" title="Partilhar o meu progresso"><Share2 size={18}/><span>Partilhar glória</span></button>
        </div>
      </header>
      <div className={s.heroActions} style={{position:'relative',bottom:'auto',left:'auto',margin:'12px 0',display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',maxWidth:'none'}}><Link className={s.goldButton} href="/competicao?tab=liga"><Swords size={16}/> Liga Portuguesa</Link><Link className={s.outlineButton} href="/competicao?tab=distritos"><Flag size={16}/> Guerra semanal</Link></div>
      <nav className={s.tabs} aria-label="Modalidades de ranking">
        {tabs.map(({id,label,icon:Icon})=><button key={id} type="button" aria-pressed={mode===id} className={mode===id?s.tabActive:s.tab} onClick={()=>switchMode(id)}><Icon/><span>{label}</span></button>)}
      </nav>
      {board?.partial&&<p className={s.notice}><AlertCircle size={16}/> Vista parcial dos jogadores disponíveis. As posições podem ser provisórias.</p>}
      {board&&error&&<p className={s.notice}><AlertCircle size={16}/> A mostrar a última classificação recebida. <button onClick={()=>refreshRef.current()}>Tentar novamente</button></p>}
      {!board?
        <div className={s.loadingPanel} role="status">{error?<><AlertCircle size={36}/><h2>Ranking indisponível</h2><p>Não foi possível obter a classificação oficial.</p><button className={s.goldButton} onClick={()=>refreshRef.current()}>Tentar novamente <RefreshCw size={15}/></button></>:<><Trophy size={38}/><h2>A preparar o pódio</h2><div className={s.loadingBar}/><p>A sincronizar os jogadores reais.</p></>}</div>:
        <div className={s.layout}>
          <div className={s.competition}>
            {mode==='distrito'&&<TerritoryConquest cards={districts} selected={district} own={own} home={home} signedIn={!!user} authResolved={authResolved} partial={board.partial} stale={error} timestamp={board.timestamp} onSelect={chooseDistrict} onPlayer={selectPlayer} onStandings={()=>standingsRef.current?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'})}/>}
            <div className={s.boardHeader} ref={standingsRef} style={{scrollMarginTop:90}}><div><span className={s.smallCaps}>{mode==='duelos'?'ARENA 1V1':mode==='distrito'?'LIGA DISTRITAL':'CAMPEONATO PORTUGUÊS'}</span><h2>{mode==='duelos'?'Mestres do Duelo':mode==='distrito'?district:'Elite Nacional'}</h2></div><div className={s.boardCount}><span className={s.boardCountIcon}><Users size={18}/></span><div><strong>{amount(ranked.length)}</strong><small>Jogadores</small></div></div></div>
            {!searching&&!nearby&&ranked.length>0&&<Podium players={ranked.slice(0,3)} mode={mode} uid={user?.uid} onSelect={selectPlayer}/>}
            <div className={s.personalMobile}><PersonalCard own={own} ownRegional={ownRegional} ownDuel={ownDuel} personal={personal} rival={rival} distance={distance} mode={mode} signedIn={!!user} authResolved={authResolved} onNearby={()=>{setNearby(true);setQuery('');setVisible(12)}} partial={board.partial}/></div>
            <section className={s.table} aria-label="Classificação de jogadores">
              <div className={s.tableTitle}><span><Trophy size={19}/><strong>Classificação</strong></span><small>{amount(list.length)} na lista</small></div>
              <div className={s.tableTools}>
                <div className={s.viewButtons}><button aria-pressed={!nearby} onClick={()=>{setNearby(false);setQuery('');setVisible(12)}}><Trophy size={15}/> Top geral</button><button aria-pressed={nearby} disabled={!personal} onClick={()=>{setNearby(true);setQuery('');setVisible(12)}}><Target size={15}/> À minha volta</button></div>
                <label className={s.search}><Search size={17}/><input aria-label="Pesquisar jogadores" placeholder="Pesquisar jogador…" value={query} onChange={e=>{setQuery(e.target.value);setVisible(12)}}/>{query&&<button aria-label="Limpar pesquisa" onClick={()=>setQuery('')}><X size={15}/></button>}</label>
              </div>
              <div className={s.tableLegend}><span>POS.</span><span>JOGADOR</span><span>{unit(mode).toUpperCase()}</span></div>
              {list.length>0?<><Rows players={list.slice(0,visible)} mode={mode} uid={user?.uid} onSelect={selectPlayer}/>{list.length>visible&&<button className={s.loadMore} onClick={()=>setVisible(v=>v+12)}>Ver mais jogadores <ChevronDown size={17}/> <span>{visible}/{list.length}</span></button>}</>:<div className={s.emptyState}><Shield size={30}/><strong>{searching?'Nenhum jogador encontrado':'Ainda sem jogadores classificados'}</strong><p>{searching?'Experimenta outro nome ou distrito.':'Entra em jogo e conquista a tua posição.'}</p></div>}
            </section>
            {!nearby&&Array.isArray(board.virtualPlayers)&&board.virtualPlayers.length>0&&<VirtualStandings players={board.virtualPlayers} mode={mode} district={district} query={query}/>}
            {board.virtualPlayers===null&&<p className={s.notice}><AlertCircle size={16}/> Classificação virtual temporariamente indisponível.</p>}
          </div>
          <aside className={s.sidebar}>
            <PersonalCard own={own} ownRegional={ownRegional} ownDuel={ownDuel} personal={personal} rival={rival} distance={distance} mode={mode} signedIn={!!user} authResolved={authResolved} onNearby={()=>{setNearby(true);setQuery('');setVisible(12)}} partial={board.partial}/>
            {mode!=='distrito'&&<section className={s.districtPreview}><div className={s.sectionHeading}><Flag size={19}/><h2>PORTUGAL EM JOGO</h2></div>
              {districts.filter(d=>d.pos>0).slice(0,3).map((d,i)=><button className={s.miniTerritory} key={d.name} onClick={()=>{chooseDistrict(d.name);switchMode('distrito')}}><strong data-rank={i+1}>{formatPosition(d.pos)}</strong><span>{d.name}<small>{d.totalPlayers} jogadores</small></span><b>{amount(d.totalXp)} XP</b></button>)}
              <button className={s.outlineButton} onClick={()=>switchMode('distrito')}>Explorar todos os territórios <ArrowRight size={15}/></button>
            </section>}
          </aside>
        </div>}
      <footer className={s.footer}><Shield size={13}/> <span>Classificação baseada nos registos de jogadores.</span>{board&&<time dateTime={board.timestamp} suppressHydrationWarning>Atualizado {new Date(board.timestamp).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Lisbon'})}</time>}</footer>
    </main>
    {selected&&createPortal(<PlayerProfileModal player={selected} isOpen onClose={()=>setSelected(null)}/>,document.body)}
    {sharing&&createPortal(<RankingShare onClose={()=>setSharing(false)}/>,document.body)}
  </div>
}

function PersonalCard({own,ownRegional,ownDuel,personal,rival,distance,mode,signedIn,authResolved,onNearby,partial}:{
  own?:RankingPlayer;ownRegional?:RankingPlayer;ownDuel?:RankingPlayer;personal?:RankingPlayer;rival?:RankingPlayer|null;distance:number|null;mode:ArenaMode;signedIn:boolean;authResolved:boolean;onNearby:()=>void;partial:boolean
}) {
  return <section className={s.personal}>
    <div className={s.personalHeading}><span className={s.personalIcon}><Target size={20}/></span><div><strong>A tua posição</strong><small>O teu percurso na liga</small></div>{own&&<Movement player={own}/>}</div>
    {!authResolved?<div className={s.join}><p>A sincronizar a tua conta…</p></div>:!signedIn?<div className={s.join}><div><strong>Faz história.</strong><p>Entra para ver a tua classificação.</p></div><Link className={s.goldButton} href="/entrar?redirect=/rankings">Entrar <ArrowRight size={15}/></Link></div>:
      !own?<div className={s.join}><div><strong>Ainda sem posição disponível</strong><p>Joga uma partida e volta à liga.</p></div><Link className={s.goldButton} href="/jogar">Jogar <ArrowRight size={15}/></Link></div>:
      <>
        <div className={s.personalIdentity}><UserAvatar playerId={own.uid} src={own.photoURL} name={own.displayName} size="sm" equippedFrame={own.equippedFrame} isCurrentUser showBadge={false}/><div><strong>{own.displayName}</strong><small>{own.district||'Portugal'} · NV. {own.level}</small>{own.title&&<LivingTitle title={own.title}/>}</div><span className={s.yourScore}>{amount(own.xp)} <small>XP</small></span></div>
        <div className={s.personalStats}><div><Trophy size={16}/><span>NACIONAL</span><strong>{formatPosition(own.pos)}</strong></div><div><Flag size={16}/><span>DISTRITO</span><strong>{formatPosition(ownRegional?.pos)}</strong></div><div><Swords size={16}/><span>DUELOS</span><strong>{formatPosition(ownDuel?.pos)}</strong></div></div>
        {personal&&<div className={s.rival}><div>{personal.pos===1?<strong><Crown size={15}/> Lideras esta classificação{partial?' parcial':''}!</strong>:rival&&distance!==null?<><strong>Próximo alvo: {rival.displayName}</strong><small>{amount(distance)} {unit(mode)} para ultrapassar a sua marca atual</small></>:null}</div><button onClick={onNearby} className={s.targetButton} title="Ver jogadores à minha volta" aria-label="Ver jogadores à minha volta"><Target size={18}/></button></div>}
      </>}
  </section>
}
