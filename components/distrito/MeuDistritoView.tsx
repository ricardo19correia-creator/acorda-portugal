'use client'

import { formatPosition } from '@/lib/format-position'
import React, { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Swords,
  Shield,
  Trophy,
  Users,
  Zap,
  Crown,
  MapPin,
  Search,
  Check,
  ChevronRight,
  X,
  Globe,
  Sparkles,
  ArrowRight,
} from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { AuthWallModal } from '@/components/auth-wall-modal'
import { db } from '@/lib/firebase'
import { doc, updateDoc, setDoc, serverTimestamp } from 'firebase/firestore'
import { VALID_DISTRICTS, type ValidDistrict } from '@/data/districts'
import {
  calculateDistrictWarTerritories,
  DISTRICT_METADATA,
  type DistrictWarTerritory,
} from '@/lib/district-war'
import { subscribeRankings, type RankingPlayer } from '@/lib/rankings'
import { cn } from '@/lib/utils'

export interface MeuDistritoViewProps {
  initialDistrict?: string | null
}

export function MeuDistritoView({ initialDistrict }: MeuDistritoViewProps) {
  const router = useRouter()
  const { user, profile, updateProfileLocally } = useAuth()

  // Estado estritamente distrital (zero concelhos)
  const [selectedDistrict, setSelectedDistrict] = useState<string | null>(initialDistrict || null)
  const [isChangingDistrict, setIsChangingDistrict] = useState(false)
  const [districtSearch, setDistrictSearch] = useState('')
  const [authWallOpen, setAuthWallOpen] = useState(false)
  const [authWallTarget, setAuthWallTarget] = useState('/meu-distrito')

  // Dados reais em tempo real da Guerra dos Distritos
  const [players, setPlayers] = useState<RankingPlayer[]>([])
  const [loadingRankings, setLoadingRankings] = useState(true)

  // 1. Inicializar Distrito persistido
  useEffect(() => {
    let dist: string | null = null

    if (profile?.district && profile.district.trim() !== '') {
      dist = profile.district.trim()
    } else if (profile?.representedDistrict && profile.representedDistrict.trim() !== '') {
      dist = profile.representedDistrict.trim()
    } else if (typeof window !== 'undefined') {
      const savedDist = localStorage.getItem('user_district') || localStorage.getItem('user_represented_district')
      if (savedDist && savedDist.trim() !== '') {
        dist = savedDist.trim()
      }
    }

    if (dist && VALID_DISTRICTS.includes(dist as ValidDistrict)) {
      setSelectedDistrict(dist)
    } else if (!selectedDistrict && initialDistrict && VALID_DISTRICTS.includes(initialDistrict as ValidDistrict)) {
      setSelectedDistrict(initialDistrict)
    }
  }, [profile?.district, profile?.representedDistrict, initialDistrict])

  // 2. Subscrição em tempo real aos jogadores para cálculo de poder e soberano
  useEffect(() => {
    setLoadingRankings(true)
    const unsubscribe = subscribeRankings(
      'all',
      'xp',
      (data) => {
        setPlayers(data)
        setLoadingRankings(false)
      },
      100
    )
    return () => unsubscribe()
  }, [])

  // 3. Cálculo autoritativo dos territórios da Guerra dos Distritos a partir de dados reais
  const territories = useMemo(() => {
    return calculateDistrictWarTerritories(players)
  }, [players])

  // Território selecionado
  const currentTerritory = useMemo<DistrictWarTerritory | null>(() => {
    if (!selectedDistrict) return null
    return territories.find((t) => t.name.toLowerCase() === selectedDistrict.toLowerCase()) || null
  }, [territories, selectedDistrict])

  // Metadados táticos do distrito selecionado
  const districtMeta = useMemo(() => {
    if (!selectedDistrict) return null
    return (
      DISTRICT_METADATA[selectedDistrict] || {
        tag: `SETOR // ${selectedDistrict.toUpperCase()}`,
        motto: 'Terra de Honra e Soberania',
        color: '#06b6d4',
      }
    )
  }, [selectedDistrict])

  // Filtrar distritos para pesquisa no seletor
  const filteredDistricts = useMemo(() => {
    if (!districtSearch.trim()) return VALID_DISTRICTS
    const term = districtSearch.toLowerCase().trim()
    return VALID_DISTRICTS.filter((d) => d.toLowerCase().includes(term))
  }, [districtSearch])

  // Persistir seleção de distrito
  const handleSelectDistrict = async (distName: string) => {
    setSelectedDistrict(distName)
    setIsChangingDistrict(false)
    setDistrictSearch('')

    // Atualização local imediata
    if (typeof window !== 'undefined') {
      localStorage.setItem('user_district', distName)
      localStorage.setItem('user_represented_district', distName)
      window.dispatchEvent(new CustomEvent('profile_updated'))
    }

    // Atualização de contexto
    if (updateProfileLocally) {
      updateProfileLocally({
        district: distName,
        representedDistrict: distName,
      })
    }

    // Persistência no Firestore
    if (user?.uid) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          district: distName,
          representedDistrict: distName,
          updatedAt: serverTimestamp(),
        })
        await setDoc(
          doc(db, 'publicProfiles', user.uid),
          {
            district: distName,
            representedDistrict: distName,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        )
      } catch (err) {
        console.warn('[MeuDistrito] Aviso ao persistir distrito no Firestore:', err)
      }
    }
  }

  // Ação Principal: Jogar pelo Distrito
  const handlePlayDistrict = () => {
    if (!selectedDistrict) {
      setIsChangingDistrict(true)
      return
    }

    const target = `/jogar?cat=conquista-do-distrito&dist=${encodeURIComponent(selectedDistrict)}`
    if (!user) {
      setAuthWallTarget(target)
      setAuthWallOpen(true)
      return
    }
    router.push(target)
  }

  return (
    <div className="district-command">
      <style>{`
        .district-command{--gold:#eacb85;--mint:#50f4d0;--cyan:#75e8f3;width:100%;max-width:780px;margin:0 auto;padding:16px 14px 24px;color:#f5f8f6;isolation:isolate}
        .district-command *{box-sizing:border-box}
        .dc-hero,.dc-banner,.dc-stat,.dc-sovereign,.dc-power{position:relative;overflow:hidden;border:1px solid #377f78;border-radius:12px;background:linear-gradient(145deg,#133831f5,#061719fa 60%,#0b2728f5);box-shadow:inset 0 1px 0 #c6fff633,inset 0 -2px 0 #0009,0 6px 16px #0005}
        .dc-hero{padding:16px 16px 14px;border-color:#a88b53;background:radial-gradient(ellipse at 93% 0%,#32796880,transparent 58%),linear-gradient(120deg,#061715fa 15%,#0c2925ee 75%,#401d22ee);min-height:145px}
        .dc-hero:before,.dc-banner:before{content:'';position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(130deg,transparent 0 24px,#83efcc06 25px 26px);mask-image:linear-gradient(90deg,transparent,#000)}
        .dc-hero:after,.dc-banner:after{content:'';position:absolute;width:180px;height:180px;right:-48px;top:-50px;border:1px solid #eacb8540;box-shadow:0 0 0 10px #eacb8510,0 0 0 24px #eacb8510,0 0 0 36px #eacb8508;border-radius:50%;pointer-events:none}
        .dc-hero>*{position:relative;z-index:1}
        .dc-crumb{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:10px;font-weight:800;letter-spacing:.13em;text-transform:uppercase;color:#b5cbc7}
        .dc-crumb a{display:flex;align-items:center;gap:5px}
        .dc-kicker{display:flex;align-items:center;gap:6px;color:var(--mint);font-size:10px;letter-spacing:.11em;font-weight:900;margin-top:12px;text-transform:uppercase}
        .dc-title-row{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin:4px 0 8px;flex-wrap:wrap}
        .dc-title-row h1{font-size:clamp(27px,6.8vw,48px);font-weight:950;line-height:1.04;letter-spacing:-.035em;text-transform:uppercase;color:#fff4d8;text-shadow:0 2px 0 #786039,0 5px 16px #000;margin:0;overflow-wrap:anywhere}
        .dc-change{display:flex;gap:6px;align-items:center;border:1px solid #81c7bb99;border-radius:7px;padding:8px 10px;background:linear-gradient(#1e4c44,#0b2827);color:#abf9ef;font-size:10px;letter-spacing:.05em;font-weight:850;text-transform:uppercase;min-height:36px;cursor:pointer}
        .dc-desc{color:#d0dfda;font-size:12px;line-height:1.45;max-width:44ch;margin:0}
        .dc-board{display:grid;gap:10px;margin-top:10px}
        .dc-banner{display:flex;gap:13px;align-items:center;padding:12px 14px;background:radial-gradient(ellipse at 12% 50%,#1d6e5e88,transparent 55%),linear-gradient(130deg,#102d29,#071b1c);border-color:#5bb7a7}
        .dc-banner>*{position:relative;z-index:1}
        .dc-crest{width:72px;height:82px;flex:none;filter:drop-shadow(0 5px 5px #000b)}
        .dc-banner-copy{min-width:0}
        .dc-tag{font-size:10px;font-weight:850;letter-spacing:.07em;color:var(--cyan);text-transform:uppercase;overflow-wrap:anywhere}
        .dc-banner h2{font-size:clamp(22px,5.5vw,36px);font-weight:950;line-height:1.08;letter-spacing:-.02em;color:#fff0ce;text-transform:uppercase;margin:4px 0;overflow-wrap:anywhere;text-shadow:0 2px 0 #725933}
        .dc-motto{font-size:11px;color:#bbd1cc;line-height:1.35}
        .dc-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
        .dc-stat{padding:10px 6px 9px;text-align:center;min-width:0;border-color:color-mix(in srgb,var(--accent) 50%,#173b35);background:radial-gradient(ellipse at 50% 100%,color-mix(in srgb,var(--accent) 13%,transparent),transparent 80%),linear-gradient(150deg,#12312f,#071719)}
        .dc-stat>svg{margin:0 auto 5px;color:var(--accent);filter:drop-shadow(0 0 5px color-mix(in srgb,var(--accent) 40%,transparent))}
        .dc-stat-label{display:block;font-size:clamp(9px,2.45vw,12px);font-weight:800;text-transform:uppercase;line-height:1.2;color:#d7e4df;min-height:2.4em}
        .dc-stat-value{display:block;font-size:clamp(21px,5.5vw,38px);font-weight:950;font-variant-numeric:tabular-nums;letter-spacing:-.055em;line-height:1.15;margin-top:4px;color:var(--accent);text-shadow:0 2px 1px #000,0 0 15px color-mix(in srgb,var(--accent) 35%,transparent);overflow-wrap:anywhere}
        .dc-sovereign{display:flex;gap:12px;align-items:center;padding:12px;border-color:#ab884c;background:radial-gradient(ellipse at 0% 50%,#70512180,transparent 65%),linear-gradient(120deg,#302619,#111a18 75%);box-shadow:inset 0 1px 0 #ffe2a844,0 5px 14px #0005}
        .dc-crown{width:53px;height:53px;border:1px solid #e4bd70;border-radius:14px;flex:none;display:grid;place-items:center;background:linear-gradient(145deg,#765429,#20180d);color:#ffe0a2;box-shadow:inset 0 1px 0 #ffe9ae88,0 4px 12px #0007}
        .dc-crown svg{filter:drop-shadow(0 2px 2px #000)}
        .dc-king-copy{min-width:0;flex:1}
        .dc-king-copy h3{margin:2px 0;color:#fff8e9;font-size:17px;font-weight:900;line-height:1.2;overflow-wrap:anywhere}
        .dc-king-label{font-size:10px;font-weight:900;color:#f6cb75;letter-spacing:.08em;text-transform:uppercase}
        .dc-king-meta{display:flex;align-items:center;gap:5px 10px;flex-wrap:wrap;font-size:11px;color:#f4d38b;font-weight:750}
        .dc-king-title{border:1px solid #aa874d80;border-radius:4px;background:#a77b2825;padding:2px 6px;overflow-wrap:anywhere}
        .dc-power{padding:11px 12px;border-color:#3a847e}
        .dc-power-head,.dc-power-foot{display:flex;align-items:center;justify-content:space-between;gap:8px}
        .dc-power-head{font-size:11px;font-weight:850;color:#dcece7}
        .dc-power-head span:first-child{display:flex;align-items:center;gap:5px;text-transform:uppercase}
        .dc-power-head strong{color:var(--mint);font-size:11px;text-align:right}
        .dc-track{height:11px;margin:9px 0 6px;background:#020c0d;border:1px solid #367c75;border-radius:5px;padding:2px;box-shadow:inset 0 1px 4px #000}
        .dc-fill{height:100%;border-radius:3px;background:linear-gradient(90deg,#2bdaf3,#a2fff0,#04d69a);box-shadow:0 0 10px #32edc777;transition:width .6s ease}
        .dc-power-foot{font-size:9px;color:#acc4bf;font-variant-numeric:tabular-nums}
        .dc-play{width:100%;display:flex;align-items:center;justify-content:center;gap:10px;padding:14px 10px;min-height:52px;color:#f2ffef;font-weight:950;font-size:clamp(12px,3.8vw,19px);text-transform:uppercase;letter-spacing:.035em;text-shadow:0 2px 3px #003d32;border:2px solid #e1c47f;border-radius:10px;background:linear-gradient(180deg,#238f76 0%,#08765f 45%,#03483b 100%);box-shadow:inset 0 2px 0 #b1ffe5a0,inset 0 -3px 0 #013e34,0 0 16px #29dc9b33,0 5px 13px #0008;cursor:pointer;transition:filter .2s,transform .15s}
        .dc-play:hover,.dc-change:hover{filter:brightness(1.17)}
        .dc-play:active,.dc-change:active{transform:translateY(1px)}
        .dc-play:focus-visible,.dc-change:focus-visible{outline:2px solid white;outline-offset:3px}
        .dc-play svg{flex:none}
        @media(min-width:640px){.district-command{padding:24px}.dc-board{gap:14px}.dc-hero{padding:22px}.dc-banner{padding:18px}.dc-crest{width:96px;height:106px}.dc-stat{padding:17px}.dc-sovereign,.dc-power{padding:16px}.dc-desc{font-size:14px}}
        @media(prefers-reduced-motion:reduce){.district-command *{transition:none!important}}
      `}</style>
      <header className="dc-hero">
        <nav className="dc-crumb" aria-label="Hierarquia territorial">
          <Link href="/"><Globe size={13} color="#50f4d0" /> PORTUGAL</Link>
          <span aria-hidden="true" style={{color:'#50f4d0'}}>//</span>
          <span>{selectedDistrict || 'Seleciona o teu distrito'}</span>
        </nav>
        <div className="dc-kicker"><Shield size={14} /> Soberania distrital</div>
        <div className="dc-title-row">
          <h1>{selectedDistrict || 'Meu distrito'}</h1>
          {selectedDistrict && <button type="button" className="dc-change" onClick={() => setIsChangingDistrict(true)}><MapPin size={14}/> Trocar distrito</button>}
        </div>
        <p className="dc-desc">Responde a perguntas sobre o teu distrito e conquista pontos para a classificação distrital.</p>
      </header>

      {(!selectedDistrict || isChangingDistrict) ? (
        <section
          aria-label="Escolha de Distrito"
          className="relative overflow-hidden rounded-3xl border border-cyan-500/40 bg-gradient-to-b from-slate-900/95 to-slate-950/95 p-6 sm:p-8 backdrop-blur-2xl shadow-2xl my-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/10">
            <div>
              <h2 className="text-xl sm:text-2xl font-black uppercase font-display text-white flex items-center gap-2.5">
                <MapPin className="w-5 h-5 text-cyan-400" />
                <span>Escolhe o Teu Distrito</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Seleciona o distrito oficial que vais representar na Guerra dos Distritos.
              </p>
            </div>

            {selectedDistrict && (
              <button
                type="button"
                onClick={() => setIsChangingDistrict(false)}
                className="self-start sm:self-auto text-xs font-mono font-bold text-slate-400 hover:text-white px-3 py-1.5 rounded-xl border border-white/10 hover:bg-white/5 transition-all cursor-pointer flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Fechar</span>
              </button>
            )}
          </div>

          {/* Barra de Pesquisa Rápida */}
          <div className="relative my-5">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Pesquisar distrito ou região..."
              value={districtSearch}
              onChange={(e) => setDistrictSearch(e.target.value)}
              className="w-full bg-slate-950/90 border border-cyan-500/30 rounded-2xl pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all font-mono"
            />
          </div>

          {/* Grelha dos 20 Distritos Oficiais */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {filteredDistricts.map((dist) => {
              const isCurrent = selectedDistrict === dist
              const tData = territories.find((t) => t.name.toLowerCase() === dist.toLowerCase())
              const meta = DISTRICT_METADATA[dist]

              return (
                <button
                  key={dist}
                  type="button"
                  onClick={() => handleSelectDistrict(dist)}
                  className={cn(
                    'group p-4 rounded-2xl text-left border transition-all cursor-pointer flex flex-col justify-between select-none relative overflow-hidden active:scale-98',
                    isCurrent
                      ? 'bg-cyan-500/20 border-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.35)] ring-1 ring-cyan-400'
                      : 'bg-slate-950/70 border-white/10 hover:border-cyan-500/60 hover:bg-slate-900/90'
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-white/5 text-slate-300">
                        {tData?.pos ? formatPosition(tData.pos) : 'Distrito'}
                      </span>
                      {isCurrent && <Check className="w-4 h-4 text-cyan-400" />}
                    </div>
                    <h3 className="font-display font-black text-sm text-white group-hover:text-cyan-300 transition-colors">
                      {dist}
                    </h3>
                    <p className="text-[10px] text-slate-400 line-clamp-1 mt-1 font-medium">
                      {meta?.motto || 'Território de Portugal'}
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-white/5 text-[10px] font-mono text-emerald-400 flex items-center justify-between">
                    <span>{tData?.power ? tData.power.toLocaleString('pt-PT') : '0'} pts</span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:translate-x-1 group-hover:text-cyan-400 transition-all" />
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      ) : (
        <section className="dc-board" aria-label="Território competitivo">
          <div className="dc-banner">
            <svg className="dc-crest" viewBox="0 0 90 104" aria-hidden="true">
              <defs>
                <linearGradient id="dc-metal" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#fff0b5"/><stop offset=".45" stopColor="#b4863b"/><stop offset=".7" stopColor="#ffe7a4"/><stop offset="1" stopColor="#755021"/></linearGradient>
                <linearGradient id="dc-enamel" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#256f54"/><stop offset="1" stopColor="#071c1b"/></linearGradient>
              </defs>
              <path d="M22 24V9h11v9h7V5h10v13h7V9h11v15z" fill="url(#dc-metal)" stroke="#ffdfa1" strokeWidth="1.5"/>
              <path d="M15 27 45 21 75 27v33c0 18-13 30-30 39C28 90 15 78 15 60Z" fill="#071510" stroke="url(#dc-metal)" strokeWidth="5"/>
              <path d="M21 32 45 27 69 32v28c0 14-9 25-24 32-15-7-24-18-24-32Z" fill="url(#dc-enamel)" stroke="#b48b47" strokeWidth="1.2"/>
              <path d="M45 31 65 35v25c0 12-7 21-20 28Z" fill="#7e3036" opacity=".8"/>
              <path d="M45 38 54 46 62 48 59 59 45 73 31 59 28 48 36 46Z" fill="none" stroke="#f4d495" strokeWidth="1.5" opacity=".85"/>
              <text x="45" y="58" fill="#fff0c1" fontSize="16" textAnchor="middle" fontWeight="900">{selectedDistrict?.split(/\s+/).slice(0,2).map(word => word.charAt(0)).join('').toUpperCase()}</text>
              <path d="M7 57c-2 17 7 31 20 40M83 57c2 17-7 31-20 40" fill="none" stroke="#c4a15b" strokeWidth="2"/>
              <path d="M9 65 3 61 5 72 12 77M15 80 7 78 13 89 22 92M81 65 87 61 85 72 78 77M75 80 83 78 77 89 68 92" fill="url(#dc-metal)"/>
            </svg>
            <div className="dc-banner-copy">
              <div className="dc-tag">{districtMeta?.tag || 'Setor territorial oficial'}</div>
              <h2>{selectedDistrict}</h2>
              <div className="dc-motto">{districtMeta?.motto || 'Terra de Honra'}</div>
            </div>
          </div>
          <div className="dc-stats" aria-busy={loadingRankings}>
            <div className="dc-stat" style={{'--accent':'#f7cd79'} as React.CSSProperties}><Trophy size={21}/><span className="dc-stat-label">Posição distrital</span><strong className="dc-stat-value">{loadingRankings ? '…' : formatPosition(currentTerritory?.pos)}</strong></div>
            <div className="dc-stat" style={{'--accent':'#53f5b5'} as React.CSSProperties}><Zap size={21}/><span className="dc-stat-label">Poder do distrito</span><strong className="dc-stat-value">{loadingRankings ? '…' : (currentTerritory?.power ?? 0).toLocaleString('pt-PT')}</strong></div>
            <div className="dc-stat" style={{'--accent':'#79e5fa'} as React.CSSProperties}><Users size={21}/><span className="dc-stat-label">Defensores ativos</span><strong className="dc-stat-value">{loadingRankings ? '…' : currentTerritory?.activePlayers ?? 0}</strong></div>
          </div>
          <div className="dc-sovereign" aria-busy={loadingRankings}>
            <div className="dc-crown"><Crown size={29} strokeWidth={2}/></div>
            <div className="dc-king-copy">
              <div className="dc-king-label">Soberano atual</div>
              <h3>{loadingRankings ? 'A sincronizar…' : currentTerritory?.king?.displayName || 'Território em disputa'}</h3>
              {!loadingRankings && <div className="dc-king-meta">
                {currentTerritory?.king ? <><span>Lidera com {currentTerritory.king.xp.toLocaleString('pt-PT')} XP</span>{currentTerritory.king.title && <span className="dc-king-title">{currentTerritory.king.title}</span>}</> : <span>Conquista o topo distrital.</span>}
              </div>}
            </div>
          </div>
          <div className="dc-power" aria-busy={loadingRankings}>
            <div className="dc-power-head"><span><Sparkles size={14} color="#75e8f3"/> Poder distrital</span><strong>{loadingRankings ? 'A sincronizar…' : (currentTerritory?.dominancePercentage ?? 0) + '% do domínio nacional'}</strong></div>
            <div className="dc-track" role="progressbar" aria-label="Domínio nacional" aria-valuemin={0} aria-valuemax={100} aria-valuenow={loadingRankings ? undefined : Math.max(0, Math.min(100,currentTerritory?.dominancePercentage ?? 0))}>
              <div className="dc-fill" style={{width: loadingRankings ? '0%' : Math.max(0, Math.min(100,currentTerritory?.dominancePercentage ?? 0)) + '%'}}/>
            </div>
            <div className="dc-power-foot"><span>0 pts</span><span>Guerra dos Distritos</span><span>{loadingRankings ? '—' : (currentTerritory?.power ?? 0).toLocaleString('pt-PT') + ' pts'}</span></div>
          </div>
          <button type="button" className="dc-play" onClick={handlePlayDistrict}><Swords size={23}/><span>Jogar pelo meu distrito</span><ArrowRight size={19}/></button>
        </section>
      )}

      {/* MODAL DE LOGIN OBRIGATÓRIO PARA JOGADORES CONVIDADOS */}
      <AuthWallModal
        isOpen={authWallOpen}
        onClose={() => setAuthWallOpen(false)}
        targetUrl={authWallTarget}
      />
    </div>
  )
}
