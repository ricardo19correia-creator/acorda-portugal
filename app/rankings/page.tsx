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
type Board = {players:RankingPlayer[]; timestamp:string; partial:boolean}
// Public official standings only; in-memory cache survives internal navigation.
// A new document load or an expired snapshot always fetches fresh data.
let lastBoard: {data:Board; receivedAt:number}|null = null
const BOARD_CACHE_MS=30_000
function recentBoard(){return lastBoard&&Date.now()-lastBoard.receivedAt<BOARD_CACHE_MS?lastBoard.data:null}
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
          
          <div className="ap-finalist-label"><span>{rank===1?'CAMPEÃO':rank===2?'VICE-CAMPEÃO':'TERCEIRO LUGAR'}</span></div>
          <div className="ap-portrait-scene">
            <div className="ap-royal-set" aria-hidden="true">
              <svg className="ap-royal-architecture" viewBox="0 0 240 245" fill="none" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <linearGradient id={'ap-metal-'+rank} x1="0" x2="1" y1="0" y2="1"><stop stopColor="#fff8da"/><stop offset=".18" stopColor={tint}/><stop offset=".38" stopColor={rank===1?'#8f4e0a':rank===2?'#355a78':'#743318'}/><stop offset=".56" stopColor="#fff9ec"/><stop offset=".71" stopColor={tint}/><stop offset="1" stopColor="#32231d"/></linearGradient>
                  <linearGradient id={'ap-leaf-'+rank} x1="0" x2="1" y1="0" y2=".6"><stop stopColor="#fffce8"/><stop offset=".28" stopColor={tint}/><stop offset=".68" stopColor={rank===1?'#b4771c':rank===2?'#52738b':'#9b4e29'}/><stop offset="1" stopColor="#fff4d8"/></linearGradient>
                  <linearGradient id={'ap-marble-'+rank} x1="0" x2="1" y1="0" y2=".25"><stop stopColor="#282a2d"/><stop offset=".13" stopColor="#9b9d9a"/><stop offset=".27" stopColor="#ded9cb"/><stop offset=".42" stopColor="#8a8982"/><stop offset=".6" stopColor="#4a4b4b"/><stop offset=".79" stopColor="#b7afa0"/><stop offset="1" stopColor="#3a3633"/></linearGradient>
                  <linearGradient id={'ap-fabric-'+rank} x1="0" x2="1" y1="0" y2=".1"><stop stopColor="#100b12"/><stop offset=".16" stopColor={rank===2?'#164da1':'#71111c'}/><stop offset=".34" stopColor={rank===2?'#67adf9':'#da4140'}/><stop offset=".48" stopColor={rank===2?'#0c2958':'#4e0b13'}/><stop offset=".67" stopColor={rank===1?'#146341':rank===2?'#428ce1':'#8e2228'}/><stop offset=".86" stopColor={rank===1?'#09291c':rank===2?'#09244c':'#3e080e'}/><stop offset="1" stopColor="#120d13"/></linearGradient>
                  <radialGradient id={'ap-halo-'+rank}><stop stopColor={tint} stopOpacity=".4"/><stop offset=".75" stopColor={tint} stopOpacity=".13"/><stop offset="1" stopColor={tint} stopOpacity="0"/></radialGradient>
                  <filter id={'ap-gem-'+rank} x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
                </defs>
                <ellipse cx="120" cy="111" rx="112" ry="104" fill={'url(#ap-halo-'+rank+')'}/>
                <g className="ap-royal-wreath">
                  {[0,1].map(side=><g key={side} transform={side?'translate(240 0) scale(-1 1)':undefined}>
                    <path d="M101 165Q36 150 25 72" stroke={'url(#ap-metal-'+rank+')'} strokeWidth="3"/>
                    {[0,1,2,3,4,5,6,7].map(j=><g key={j} transform={'translate('+(25+j*j*1.12)+' '+(60+j*13)+') rotate('+(-30+j*7)+')'}>
                      <path d="M0 19Q-20 7 -15 -19Q7 -9 0 19Z" fill={'url(#ap-leaf-'+rank+')'} stroke={tint} strokeWidth=".55"/>
                      <path d="M0 19Q-7 0 -15 -19" stroke="#fff9e8" strokeOpacity=".65" strokeWidth=".7"/>
                      <path d="M0 19Q18 7 15 -14Q1 -6 0 19Z" fill={'url(#ap-metal-'+rank+')'} stroke={tint} strokeWidth=".55"/>
                      <path d="M0 19Q9 0 15 -14" stroke="#fff8e0" strokeOpacity=".52" strokeWidth=".6"/>
                    </g>)}
                  </g>)}
                </g>
                <circle cx="120" cy="101" r="67" stroke="#090e17" strokeWidth="12"/>
                <circle cx="120" cy="101" r="66" stroke={'url(#ap-metal-'+rank+')'} strokeWidth="8"/>
                <circle cx="120" cy="101" r="71" stroke={tint} strokeWidth="1.5"/>
                <circle cx="120" cy="101" r="59" stroke={tint} strokeWidth="1.5"/>
                <circle cx="120" cy="101" r="63" stroke="#fff9e7" strokeWidth=".8" opacity=".8"/>
                {rank===1?<g className="ap-royal-crown" stroke={'url(#ap-metal-'+rank+')'} strokeLinejoin="round">
                  <path d="M86 34Q82 22 89 19Q101 9 120 25Q139 9 151 19Q158 22 154 34Z" fill="#650d1b" strokeWidth="3"/>
                  <path d="M85 28L91 42H149L155 28L141 34L131 15L120 31L109 15L99 34Z" fill={'url(#ap-metal-'+rank+')'} strokeWidth="1.7"/>
                  <rect x="91" y="39" width="58" height="6" rx="2" fill="#b78125" strokeWidth="2"/>
                  <path d="M120 18V5M113 11H127" strokeWidth="3"/>
                  {[98,109,120,131,142].map((x,i)=><circle key={x} cx={x} cy={i%2===0?37:30} r="2.5" fill={i%2===0?'#d81c39':'#eafff3'} stroke="#fff1ba" strokeWidth=".6"/>)}
                </g>:<path d="M120 26L128 35L120 44L112 35Z" fill={'url(#ap-metal-'+rank+')'} stroke="#fff6d7" strokeWidth="1"/>}
                <ellipse cx="120" cy="231" rx="113" ry="10" fill="#02070c" opacity=".7"/>
                <ellipse cx="120" cy="231" rx="105" ry="7" stroke={tint} strokeWidth="1.4" className="ap-stage-ring"/>
                <g className="ap-stone-podium">
                  <path d="M29 211H211L229 221V235H11V221Z" fill={'url(#ap-marble-'+rank+')'} stroke={'url(#ap-metal-'+rank+')'} strokeWidth="2"/>
                  <path d="M22 218H218L229 225H11Z" fill={'url(#ap-metal-'+rank+')'}/>
                  <path d="M35 173H205V214H35Z" fill={'url(#ap-marble-'+rank+')'} stroke={tint} strokeWidth="1.5"/>
                  <path d="M35 173Q120 155 205 173L202 181Q120 165 38 181Z" fill={'url(#ap-metal-'+rank+')'}/>
                  {[46,70,170,194].map(x=><g key={x}><rect x={x-8} y="177" width="16" height="37" rx="3" fill={'url(#ap-marble-'+rank+')'} stroke="#dfcfac" strokeOpacity=".5"/><path d={'M'+(x-10)+' 178h20M'+(x-10)+' 211h20'} stroke={'url(#ap-metal-'+rank+')'} strokeWidth="3"/><path d={'M'+(x-4)+' 181v28M'+x+' 181v28M'+(x+4)+' 181v28'} stroke="#191d23" strokeOpacity=".34" strokeWidth="1"/></g>)}
                  <path d="M84 173Q119 182 155 173L164 229Q137 235 123 225Q101 236 77 230Z" fill={'url(#ap-fabric-'+rank+')'} stroke={tint} strokeWidth="1.2" className="ap-royal-drape"/>
                  {rank===1?<g transform="translate(103 187)"><path d="M0 0H34V18Q17 32 0 18Z" fill="#b41d29" stroke="#eacb65" strokeWidth="1.4"/><path d="M7 5H27V17Q17 25 7 17Z" fill="#fff5d5"/>{[[17,7],[11,12],[23,12],[17,12],[17,18]].map(([x,y],i)=><rect key={i} x={x-2} y={y-2} width="4" height="5" rx=".7" fill="#17477f"/>)}</g>:<g transform="translate(120 201)"><path d="M-3 -14H3V-4H13V3H3V14H-3V3H-13V-4H-3Z" fill={rank===2?'#e7f6ff':'#f3bf6d'} stroke="#fff6d4" strokeWidth=".8"/></g>}
                  <path d="M14 234H226" stroke={tint} strokeWidth="2" className="ap-prism-light"/>
                </g>
                <g className="ap-royal-sparks" fill={tint} filter={'url(#ap-gem-'+rank+')'}><path d="M47 48L49 55L56 57L49 59L47 66L45 59L38 57L45 55Z"/><path d="M186 146L188 153L195 155L188 157L186 164L184 157L177 155L184 153Z"/><path d="M65 177L67 183L73 185L67 187L65 193L63 187L57 185L63 183Z"/></g>
              </svg>
              <div className="ap-royal-orbit-trail"/>
            </div>
            <div className="ap-avatar-orbit">
              {p?<UserAvatar playerId={p.uid} src={p.photoURL} name={p.displayName} equippedFrame={p.equippedFrame} rank={rank} size={rank===1?'lg':'md'} className="ap-portrait" isCurrentUser={current} showBadge={false}/>:<div className="ap-empty-portrait"><Shield size={29}/></div>}
            </div>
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

    /* AAA Hall of Glory — ranking content only. */
    .ap-finals{background:radial-gradient(ellipse at 2% 12%,#126b574d,transparent 46%),radial-gradient(ellipse at 100% 50%,#5a236333,transparent 45%),linear-gradient(145deg,#102d37,#07151c 65%,#0a2427);border:1px solid #68e7d486;box-shadow:inset 0 1px 0 #b5fff86b,0 0 20px #28e6bb20,0 16px 38px #0008}
    .ap-finals-head h3{color:#fff9e8;text-shadow:0 2px 0 #53635b,0 0 15px #8cf7d039}
    .ap-kicker,.ap-finals-caption{color:#b4d7d4}
    .ap-finals-unit{background:linear-gradient(145deg,#393019,#10191d);border-color:#eac36e88;box-shadow:inset 0 1px 0 #ffe2a554}
    .ap-finalist,.ap-finalist[data-rank="1"]{--ap-metal-deep:#76501a;border-color:var(--ap-metal);background:radial-gradient(ellipse at 24% 26%,color-mix(in srgb,var(--ap-metal) 20%,transparent),transparent 57%),radial-gradient(ellipse at 100% 95%,#0c8b6555,transparent 48%),linear-gradient(145deg,#15303a,#07151d 63%,#092b2a);box-shadow:inset 0 1px 0 #fff8,inset 0 0 18px color-mix(in srgb,var(--ap-metal) 15%,transparent),0 0 15px color-mix(in srgb,var(--ap-metal) 23%,transparent),0 8px 18px #0008}
    .ap-finalist[data-rank="2"]{--ap-metal-deep:#235c91;background:radial-gradient(ellipse at 24% 26%,#3679be55,transparent 62%),linear-gradient(145deg,#173e51,#081521 70%)}
    .ap-finalist[data-rank="3"]{--ap-metal-deep:#8d3e1a;background:radial-gradient(ellipse at 24% 26%,#b9673155,transparent 62%),linear-gradient(145deg,#382c29,#101720 70%)}
    .ap-finalist-back{z-index:-1;mask-image:none;opacity:.8;background:linear-gradient(125deg,transparent 15%,#7affd31c 29%,transparent 31%,transparent 62%,#ca79f82a 64%,transparent 67%),radial-gradient(circle at 17% 21%,#fff5cd 0 1px,transparent 2px),radial-gradient(circle at 76% 75%,var(--ap-metal) 0 1px,transparent 2px);background-size:auto,53px 61px,79px 87px}
    .ap-finalist::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:-1;background:linear-gradient(112deg,transparent 32%,#ffffff22 48%,transparent 60%);transform:translateX(-105%);animation:apLuxurySweep 8s ease-in-out infinite}
    .ap-finalist[data-rank="2"]::after{animation-delay:-2.7s}.ap-finalist[data-rank="3"]::after{animation-delay:-5.4s}
    .ap-finalist-label{color:var(--ap-metal);text-shadow:0 0 9px color-mix(in srgb,var(--ap-metal) 45%,transparent)}
    .ap-avatar-orbit{border:2px solid var(--ap-metal);background:#091820;box-shadow:0 0 0 4px var(--ap-metal-deep),0 0 0 5px var(--ap-metal),0 0 24px color-mix(in srgb,var(--ap-metal) 55%,transparent),inset 0 0 12px var(--ap-metal)}
    .ap-avatar-orbit::before{inset:-9px;border-width:2px;filter:drop-shadow(0 0 4px var(--ap-metal))}
    .ap-avatar-orbit::after{content:"";position:absolute;inset:-12px;border:1px dashed var(--ap-metal);border-radius:50%;opacity:.6;animation:apOrbit 13s linear infinite reverse;pointer-events:none}
    .ap-laurel{position:absolute;width:min(100%,170px);height:auto;z-index:1;top:3%;color:var(--ap-metal);filter:drop-shadow(0 2px 1px var(--ap-metal-deep)) drop-shadow(0 0 6px var(--ap-metal));pointer-events:none;opacity:.9}
    .ap-finalist[data-rank="1"] .ap-laurel{width:min(115%,230px);top:0}
    .ap-finalist[data-vacant="true"] .ap-laurel{opacity:.2}
    .ap-finalist[data-vacant="true"]::after,.ap-finalist[data-vacant="true"] .ap-avatar-orbit::after{animation:none}
    .ap-prism{filter:drop-shadow(0 8px 5px #000b) drop-shadow(0 0 9px color-mix(in srgb,var(--ap-metal) 60%,transparent))}
    .ap-finalist-score strong{color:#fff9df;text-shadow:0 2px 0 var(--ap-metal-deep),0 0 12px color-mix(in srgb,var(--ap-metal) 52%,transparent)}
    .ap-finalist-foot{border-top-color:color-mix(in srgb,var(--ap-metal) 35%,transparent)}
    .ap-finalist-foot button{border-color:color-mix(in srgb,var(--ap-metal) 55%,transparent);background:linear-gradient(145deg,#254145,#09161d)}
    .${s.arena} .${s.hero}{border:1px solid #ffdb86;box-shadow:inset 0 0 0 2px #e6b95038,inset 0 0 25px #f4bc4c1f,0 0 20px #efc76b30,0 10px 24px #0008}
    .${s.arena} .${s.heroImage}{background:linear-gradient(90deg,#061721ef 0%,#091d24a8 42%,#09262722 100%),url('/images/lobby-armilar-landscape.webp') center/cover}
    .${s.arena} .${s.hero}::before{background:radial-gradient(ellipse at 85% 30%,#ffbe5e70,transparent 45%),linear-gradient(120deg,transparent 25%,#32ffc22d 43%,transparent 47%,#f769ac20 74%,transparent 80%);animation:apLuxuryAura 6s ease-in-out infinite alternate}
    .${s.arena} .${s.hero}::after{width:55%;height:2px;background:linear-gradient(90deg,transparent,#48ffcb,#ffe6a1,transparent);box-shadow:0 0 12px #fff0a0;animation:apLuxuryEdge 5s ease-in-out infinite alternate;pointer-events:none}
    .${s.arena} .${s.hero} h1 em{background:linear-gradient(#fff9dc,#ffe3a1 38%,#e0a13c 72%,#fff0ac);background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 0 9px #f8b84080)}
    .${s.arena} .${s.heroArt} .${s.heroTrophy}{filter:drop-shadow(0 0 18px #ffd36ba0) drop-shadow(0 10px 9px #0009)}
    .${s.arena} .${s.shareAction}{background:linear-gradient(120deg,#4fffc6,#aaff87)!important;border-color:#d1ffb7!important;box-shadow:inset 0 1px 0 #fff9,0 0 15px #42fbc75c!important}
    .${s.arena} .${s.tabs},.${s.arena} .${s.boardCount}{background:linear-gradient(145deg,#153c40,#071820);border-color:#6ce4d56e;box-shadow:inset 0 1px 0 #d9ffec35,0 0 12px #50e8bb1a}
    .${s.arena} .${s.tabActive}{background:radial-gradient(ellipse at 50% 100%,#1bdc8d66,transparent 75%),linear-gradient(145deg,#185947,#07382d);border-color:#74ffcb;box-shadow:inset 0 0 12px #40ffc350,0 0 10px #33ff9d30;color:#e5fff0}
    .${s.arena} .${s.tabActive} svg{color:#85ffcd}
    .${s.arena} .${s.tabActive}::after{background:#a1ffdb;box-shadow:0 0 12px #7bffbe}
    .${s.arena} .${s.personal},.${s.arena} .${s.table},.${s.arena} .${s.districtPreview}{background:radial-gradient(ellipse at 95% 0%,#13734c48,transparent 49%),linear-gradient(145deg,#102e36,#061820 70%);border:1px solid #60d9c67a;box-shadow:inset 0 1px 0 #baffec40,0 0 16px #2bfbb71a,0 10px 24px #0007}
    .${s.arena} .${s.personalIdentity}{background:linear-gradient(105deg,#164759,#0a252f 60%,#16473a);border:1px solid #62e4e6ab;box-shadow:inset 0 1px 0 #c6fffb48,0 0 13px #40d9ea29}
    .${s.arena} .${s.personalIdentity}::before{display:block;animation:apLuxurySweep 6s ease-in-out infinite}
    .${s.arena} .${s.personalStats}>div{background:radial-gradient(ellipse at 50% 100%,var(--tileDeep),transparent 80%),linear-gradient(145deg,#18313b,#081820);border:1px solid var(--tile);box-shadow:inset 0 1px 0 #fff4,0 0 12px color-mix(in srgb,var(--tile) 25%,transparent),0 4px 0 #050d13;min-height:100px}
    .${s.arena} .${s.personalStats}>div::after{display:block}
    .${s.arena} .${s.personalStats}>div svg{animation:gloryFloat 4s ease-in-out infinite;filter:drop-shadow(0 0 6px var(--tile))}
    .${s.arena} .${s.tableTitle}{background:radial-gradient(ellipse at 50% 0%,#b88c3838,transparent 70%),linear-gradient(100deg,#123b3b,#081c24);border-color:#d0ad6666}
    .${s.arena} .${s.tableTitle} strong{color:#fff1c6;text-shadow:0 0 10px #f9d07142}
    .${s.arena} .${s.tableTools},.${s.arena} .${s.tableLegend}{background:#091e27;border-color:#5ad8c52b}
    .${s.arena} .${s.viewButtons},.${s.arena} .${s.search}{background:#08222b;border-color:#68d5e174;box-shadow:inset 0 1px 0 #eafffb17}
    .${s.arena} .${s.viewButtons} button[aria-pressed=true]{background:linear-gradient(125deg,#197b5d,#0c493c);box-shadow:inset 0 0 0 1px #8affca,0 0 9px #37eab750}
    .${s.arena} .${s.rows}{padding:5px 8px 9px;display:grid;gap:7px}
    .${s.arena} .${s.row},.${s.arena} .${s.row}:nth-child(even){isolation:isolate;border:1px solid #cbb57a9c;border-radius:12px;overflow:hidden;background:linear-gradient(125deg,#173b42,#091d26 64%,#16362e);box-shadow:inset 0 1px 0 #ffe7b33d,0 3px 8px #0006}
    .${s.arena} .${s.row}::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(118deg,transparent 28%,#62ffe418 47%,transparent 52%,#de64ff20 70%,transparent 75%);opacity:.8}
    .${s.arena} .${s.row}:hover,.${s.arena} .${s.currentRow},.${s.arena} .${s.currentRow}:nth-child(even){border-color:#72ffd0;background:linear-gradient(110deg,#1d5145,#0b2530);box-shadow:inset 3px 0 #6affc5,0 0 10px #40e9ac33}
    .${s.arena} .${s.rowRank}{border-color:#e2c47a75;background:linear-gradient(145deg,#2c4e51,#0c202a);box-shadow:inset 0 1px 0 #fff4;color:#edf8ec}
    .${s.arena} .${s.rowScore} strong{color:#ffe49d;text-shadow:0 0 8px #e9b64d40}
    .${s.arena} .${s.rowAvatar}{filter:drop-shadow(0 0 3px #63efd275)}
    @keyframes apLuxurySweep{0%,22%{transform:translateX(-105%)}70%,100%{transform:translateX(105%)}}
    @keyframes apLuxuryAura{from{opacity:.55}to{opacity:1}}
    @keyframes apLuxuryEdge{from{transform:translateX(-55%);opacity:.6}to{transform:translateX(15%);opacity:1}}
    @media(max-width:380px){.${s.arena} .${s.rows}{padding-inline:4px}.${s.arena} .${s.row}{gap:6px;padding-inline:6px}.ap-laurel{width:min(100%,145px)}}
    @media(prefers-reduced-motion:reduce){.${s.arena} *, .${s.arena} *::before,.${s.arena} *::after{animation:none!important;transition:none!important}}

    /* Os Imortais — national heritage artwork and composited animated depth. */
    .ap-finals{background:radial-gradient(ellipse at 70% 0%,#07574450,transparent 35%),linear-gradient(145deg,#08272c,#07171e 74%);border-color:#52d3c5a0}
    .ap-finalist,.ap-finalist[data-rank="1"],.ap-finalist[data-rank="2"],.ap-finalist[data-rank="3"]{--ap-energy:#f6c559;position:relative;overflow:hidden;isolation:isolate;border-radius:16px;border:1px solid var(--ap-metal);background:#091820;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ap-metal) 35%,transparent),0 0 13px color-mix(in srgb,var(--ap-metal) 18%,transparent),0 9px 22px #0009;padding:12px 9px 9px;grid-template-rows:auto auto 1fr auto;align-content:stretch;perspective:650px}
    .ap-finalist[data-rank="1"]{--ap-art:url('/images/lobby-armilar-landscape.webp');--ap-energy:#ffcc5e;--ap-scene-position:65% center;grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);grid-template-rows:auto 1fr auto;min-height:242px;gap:6px 6px}
    .ap-finalist[data-rank="2"]{--ap-art:url('/arenas/Caravelas%20do%20Infante.jpg');--ap-energy:#5fcaff;--ap-scene-position:55% center}
    .ap-finalist[data-rank="3"]{--ap-art:url('/arenas/Cidadela%20de%20Guimar%C3%A3es.jpg');--ap-energy:#ff9049;--ap-scene-position:70% center}
    .ap-finalist-back{position:absolute;inset:-5%;z-index:-2;mask-image:none;opacity:1;background-image:linear-gradient(180deg,#07131a38 0%,#08141a15 37%,#07111cd9 80%,#070d14f7 100%),var(--ap-art);background-position:var(--ap-scene-position);background-size:cover;animation:apRoyalCamera 14s ease-in-out infinite alternate;will-change:transform;transform-origin:center}
    .ap-finalist[data-rank="1"] .ap-finalist-back{background-image:linear-gradient(90deg,#08131c3b 0%,#08131c30 42%,#08131c90 58%,#08131c20 100%),linear-gradient(0deg,#070e18d9,transparent 38%,#07141b18),var(--ap-art);background-size:cover}
    .ap-finalist[data-rank="2"] .ap-finalist-back{animation-delay:-4s}
    .ap-finalist[data-rank="3"] .ap-finalist-back{animation-delay:-8s}
    .ap-finalist::before{content:"";position:absolute;inset:-15%;z-index:-1;pointer-events:none;background:radial-gradient(ellipse at 78% 12%,color-mix(in srgb,var(--ap-energy) 32%,transparent),transparent 40%),conic-gradient(from 220deg at 88% 4%,transparent 0deg,color-mix(in srgb,var(--ap-energy) 19%,transparent) 12deg,transparent 18deg,transparent 30deg,color-mix(in srgb,var(--ap-energy) 22%,transparent) 36deg,transparent 45deg);animation:apRoyalRays 7s ease-in-out infinite alternate}
    .ap-finalist[data-rank="1"]::before{background:radial-gradient(ellipse at 80% 6%,#26e8b94f,transparent 45%),conic-gradient(from 208deg at 60% 0%,transparent 0deg,#ffe6a43b 12deg,transparent 18deg,transparent 30deg,#ffcb5b42 38deg,transparent 45deg)}
    .ap-finalist::after{z-index:-1;background:linear-gradient(125deg,transparent 30%,color-mix(in srgb,var(--ap-energy) 22%,transparent) 45%,transparent 55%);animation:apLuxurySweep 9s ease-in-out infinite}
    .ap-finalist-label{position:relative;z-index:3;justify-content:center;text-shadow:0 2px 6px #000,0 0 8px var(--ap-energy);letter-spacing:.045em;font-size:clamp(9px,2.4vw,12px);min-height:19px}
    .ap-finalist[data-rank="1"] .ap-finalist-label{justify-content:flex-start;padding-inline:4px}
    .ap-finalist-label::before,.ap-finalist-label::after{content:"";display:inline-block;width:10px;height:12px;background:linear-gradient(140deg,#fff8dc,var(--ap-metal),#644927);clip-path:polygon(0 95%,15% 50%,35% 58%,38% 18%,65% 35%,100% 0%,78% 48%,100% 45%,56% 80%,52% 100%);opacity:.88}
    .ap-finalist-label::after{transform:scaleX(-1)}
    .ap-portrait-scene,.ap-finalist[data-rank="1"] .ap-portrait-scene{position:relative;display:block;width:100%;max-width:245px;aspect-ratio:240/245;min-height:0;align-self:center;justify-self:center;perspective:650px;isolation:isolate}
    .ap-royal-set{position:absolute;inset:0;transform-style:preserve-3d;pointer-events:none;animation:apRoyalDepth 7s ease-in-out infinite}
    .ap-royal-architecture{width:100%;height:100%;overflow:visible;filter:drop-shadow(0 7px 6px #000b) drop-shadow(0 0 6px color-mix(in srgb,var(--ap-energy) 33%,transparent))}
    .ap-royal-wreath{filter:drop-shadow(0 1px 2px #0009)}
    .ap-royal-orbit-trail{position:absolute;left:5%;right:5%;top:43%;height:35%;border:1.6px solid var(--ap-energy);border-radius:50%;box-shadow:0 0 6px var(--ap-energy),inset 0 0 4px var(--ap-energy);transform:rotateX(58deg) rotateZ(-14deg);animation:apRoyalTrail 5s ease-in-out infinite;mask-image:linear-gradient(100deg,#000,transparent 47%,#000 85%);z-index:4}
    .ap-royal-sparks{animation:apRoyalSparks 5s ease-in-out infinite}
    .ap-stage-ring{animation:apPower 4s ease-in-out infinite}
    .ap-avatar-orbit,.ap-finalist[data-rank="1"] .ap-avatar-orbit{position:absolute;left:50%;top:41.22%;width:48%;height:auto;aspect-ratio:1;margin:0;transform:translate(-50%,-50%);z-index:3;animation:none;border:0;background:#0a1a26;box-shadow:0 0 8px var(--ap-energy);overflow:visible}
    .ap-avatar-orbit .ap-portrait{width:100%;height:100%;min-width:0;min-height:0;z-index:3}
    .ap-avatar-orbit::before{inset:-4%;border:1px solid transparent;border-top-color:#fff8df;border-right-color:var(--ap-metal);animation:apOrbit 8s linear infinite;filter:drop-shadow(0 0 3px var(--ap-energy))}
    .ap-avatar-orbit::after{display:none}
    .ap-finalist-info{position:relative;z-index:3;min-width:0;align-self:center;padding:1px 0;gap:5px;text-shadow:0 2px 5px #000}
    .ap-finalist-name{font-size:clamp(13px,3.7vw,21px);text-shadow:0 2px 5px #000,0 0 9px #000;white-space:normal;overflow-wrap:anywhere;line-height:1.18}
    .ap-finalist[data-rank="1"] .ap-finalist-name{font-size:clamp(17px,5vw,32px)}
    .ap-finalist-meta{color:#e0e7e9;text-shadow:0 1px 4px #000}
    .ap-finalist-score strong{color:#fff7d6;text-shadow:0 2px 1px #543416,0 0 10px var(--ap-energy)}
    .ap-finalist[data-rank="2"] .ap-finalist-score strong{color:#f3faff;text-shadow:0 2px 1px #123b65,0 0 10px #50bfff}
    .ap-finalist[data-rank="3"] .ap-finalist-score strong{color:#fff0d6;text-shadow:0 2px 1px #7f3316,0 0 10px #ff8b42}
    .ap-finalist-foot{border-top:0;min-height:34px;padding-top:4px;position:relative;z-index:3}
    .ap-finalist-foot>span{padding:5px 8px;border:1px solid color-mix(in srgb,var(--ap-metal) 46%,transparent);border-radius:5px;background:#060d16c9;text-shadow:0 0 7px var(--ap-energy)}
    .ap-finalist-foot button{background:#071822c9;border-color:var(--ap-metal)}
    .ap-finalist[data-vacant="true"] .ap-royal-set,.ap-finalist[data-vacant="true"] .ap-royal-orbit-trail,.ap-finalist[data-vacant="true"] .ap-finalist-back,.ap-finalist[data-vacant="true"] .ap-royal-sparks,.ap-finalist[data-vacant="true"]::before{animation:none}
    @keyframes apRoyalCamera{from{transform:scale(1.015) translate3d(-1%,0,0)}to{transform:scale(1.075) translate3d(1%,-1%,0)}}
    @keyframes apRoyalDepth{0%,100%{transform:rotateY(-1deg) translateZ(0)}50%{transform:rotateY(1deg) translateZ(3px)}}
    @keyframes apRoyalRays{from{opacity:.55;transform:rotate(-3deg)}to{opacity:.95;transform:rotate(3deg)}}
    @keyframes apRoyalTrail{0%,100%{opacity:.4;transform:rotateX(58deg) rotateZ(-12deg)}50%{opacity:.95;transform:rotateX(49deg) rotateZ(9deg)}}
    @keyframes apRoyalSparks{0%,100%{opacity:.45}50%{opacity:1}}
    @media(min-width:1000px){.ap-finalist[data-rank="1"]{grid-template-columns:1fr;grid-template-rows:auto auto 1fr auto;min-height:360px}.ap-finalist[data-rank="1"] .ap-finalist-label{justify-content:center}.ap-finalist[data-rank="1"] .ap-finalist-info{align-items:center}}
    @media(max-width:350px){.ap-finalist,.ap-finalist[data-rank="1"]{padding:8px 5px;gap:4px}.ap-finalist-label{font-size:8px}.ap-finalist-label::before,.ap-finalist-label::after{width:6px}.ap-finalist[data-rank="1"]{min-height:210px}.ap-finalist-foot>span{padding:4px}.ap-finalist-name{font-size:12px}}
    @media(prefers-reduced-motion:reduce){.ap-finals *,.ap-finals *::before,.ap-finals *::after,.ap-finalist::before,.ap-finalist::after{animation:none!important;transition:none!important}}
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

export default function RankingsPage() {
  const {user,profile,authResolved}=useAuth()
  const [board,setBoard]=useState<Board|null>(()=>recentBoard())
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
        if(!controller.signal.aborted){lastBoard={data,receivedAt:Date.now()};setBoard(data);setError(false)}
      }catch{if(!controller.signal.aborted){lastBoard=null;setError(true)}}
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
  const list=searching||nearby?filtered:filtered.slice(3)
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
    <main className={s.arena} data-ranking-design="hall-finals-royal-v6"><FinalsStyles/>
      <header className={s.hero}>
        <div className={s.heroImage} aria-hidden="true"/>
        <div className={s.flagRail} aria-hidden="true"/>
        <div className={s.heroContent}>
          <div className={s.eyebrow}><span className={s.liveDot}/> DESAFIO NACIONAL <span className={s.heroDivider}/> CLASSIFICAÇÃO OFICIAL</div>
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
            <div className={s.boardHeader} ref={standingsRef} style={{scrollMarginTop:90}}><div><span className={s.smallCaps}>{mode==='duelos'?'DUELOS HISTÓRICOS':mode==='distrito'?'CLASSIFICAÇÃO DISTRITAL':'CLASSIFICAÇÃO NACIONAL'}</span><h2>{mode==='duelos'?'Mestres do Duelo':mode==='distrito'?district:'Elite Nacional'}</h2></div><div className={s.boardCount}><span className={s.boardCountIcon}><Users size={18}/></span><div><strong>{amount(ranked.length)}</strong><small>Jogadores</small></div></div></div>
            {!searching&&!nearby&&ranked.length>0&&<Podium players={ranked.slice(0,3)} mode={mode} uid={user?.uid} onSelect={selectPlayer}/>}
            <div className={s.personalMobile}><PersonalCard own={own} ownRegional={ownRegional} ownDuel={ownDuel} personal={personal} rival={rival} distance={distance} mode={mode} signedIn={!!user} authResolved={authResolved} onNearby={()=>{setNearby(true);setQuery('');setVisible(12)}} partial={board.partial}/></div>
            <section className={s.table} aria-label="Classificação de jogadores">
              <div className={s.tableTitle}><span><Trophy size={19}/><strong>Classificação</strong></span><small>{amount(list.length)} na lista</small></div>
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
      !own?<div className={s.join}><div><strong>Ainda sem posição disponível</strong><p>Joga uma partida e volta à classificação.</p></div><Link className={s.goldButton} href="/jogar">Jogar <ArrowRight size={15}/></Link></div>:
      <>
        <div className={s.personalIdentity}><UserAvatar playerId={own.uid} src={own.photoURL} name={own.displayName} size="sm" equippedFrame={own.equippedFrame} isCurrentUser showBadge={false}/><div><strong>{own.displayName}</strong><small>{own.district||'Portugal'} · NV. {own.level}</small>{own.title&&<LivingTitle title={own.title}/>}</div><span className={s.yourScore}>{amount(own.xp)} <small>XP</small></span></div>
        <div className={s.personalStats}><div><Trophy size={16}/><span>NACIONAL</span><strong>{formatPosition(own.pos)}</strong></div><div><Flag size={16}/><span>DISTRITO</span><strong>{formatPosition(ownRegional?.pos)}</strong></div><div><Swords size={16}/><span>DUELOS</span><strong>{formatPosition(ownDuel?.pos)}</strong></div></div>
        {personal&&<div className={s.rival}><div>{personal.pos===1?<strong><Crown size={15}/> Lideras esta classificação{partial?' parcial':''}!</strong>:rival&&distance!==null?<><strong>Próximo alvo: {rival.displayName}</strong><small>{amount(distance)} {unit(mode)} para ultrapassar a sua marca atual</small></>:null}</div><button onClick={onNearby} className={s.targetButton} title="Ver jogadores à minha volta" aria-label="Ver jogadores à minha volta"><Target size={18}/></button></div>}
      </>}
  </section>
}
