'use client'

import React, { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Crown,
  Sparkles,
  Shield,
  Zap,
  Play,
  Check,
  Lock,
  Flame,
  Building2,
  ArrowLeft,
  ExternalLink,
  Coins,
  Compass,
  SlidersHorizontal,
  ChevronRight,
} from 'lucide-react'
import {
  getAllArenas,
  getVipArenas,
  resolveArena,
  type CanonicalArena,
  type ArenaCategoryType,
} from '@/src/data/arenaCatalog'
import { AppBackground } from '@/components/AppBackground'
import { GlobalBackButton } from '@/components/navigation/GlobalBackButton'
import { useAuth } from '@/components/auth-provider'
import { AuthWallModal } from '@/components/auth-wall-modal'
import { cn } from '@/lib/utils'
import { getMeritArena,canUseMeritArena } from '@/lib/merit-arenas'
import { MeritArenaScene } from '@/components/merit-arena-scene'

export default function ArenasPage() {
  const router = useRouter()
  const { user, profile } = useAuth()
  const [authWallOpen, setAuthWallOpen] = useState(false)
  const [authWallTarget, setAuthWallTarget] = useState('/jogar')

  const allArenas = useMemo(() => getAllArenas(), [])
  const vipArenas = useMemo(() => getVipArenas(), [])

  const [selectedArenaId, setSelectedArenaId] = useState<string>(() => allArenas[0]?.id || 'arena_terreiro_dourado')
  const [equippedArenaId, setEquippedArenaId] = useState<string>('')
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'escalao_1' | 'escalao_2' | 'escalao_3' | 'escalao_4' | 'escalao_5' | 'exclusivas'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  // Sincronizar arena equipada e query params
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('equipped_arena')
      if (saved) {
        setEquippedArenaId(saved)
        setSelectedArenaId(saved)
      } else if (allArenas[0]) {
        setSelectedArenaId(allArenas[0].id)
      }
    }
  }, [allArenas])

  const selectedArena = useMemo(() => {
    return resolveArena(selectedArenaId) || allArenas[0]
  }, [selectedArenaId, allArenas])

  const filteredArenas = useMemo(() => {
    return allArenas.filter((arena) => {
      const matchesSearch =
        searchQuery.trim() === '' ||
        arena.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        arena.subtitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        arena.description.toLowerCase().includes(searchQuery.toLowerCase())

      if (!matchesSearch) return false

      if (categoryFilter === 'all') return true
      return arena.category === categoryFilter
    })
  }, [allArenas, categoryFilter, searchQuery])

  const handleEquip = (arena: CanonicalArena) => {
    if(!canUseMeritArena(arena.id,user?profile:null)){router.push('/jornada');return}
    if (typeof window !== 'undefined') {
      localStorage.setItem('equipped_arena', arena.id)
      localStorage.setItem('arena_explicitly_equipped', 'true')
      window.dispatchEvent(new Event('arenaChanged'))
      window.dispatchEvent(new Event('inventory_updated'))
      setEquippedArenaId(arena.id)
      showToast(`Arena «${arena.name}» equipada com sucesso!`)
    }
  }

  const handleResetToAuto = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('equipped_arena')
      localStorage.removeItem('arena_explicitly_equipped')
      window.dispatchEvent(new Event('arenaChanged'))
      window.dispatchEvent(new Event('inventory_updated'))
      setEquippedArenaId('')
      showToast('Modo Automático reativado: a arena mudará com o escalão do jogo.')
    }
  }

  const handlePlayInArena = (arena: CanonicalArena) => {
    if(!canUseMeritArena(arena.id,user?profile:null)){router.push('/jornada');return}
    const target = `/jogar?cat=desafio-nacional&arena=${encodeURIComponent(arena.id)}`
    if (!user) {
      setAuthWallTarget(target)
      setAuthWallOpen(true)
      return
    }
    router.push(target)
  }

  const showToast = (msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(null), 3000)
  }

  const selectedLocked=!canUseMeritArena(selectedArena?.id,user?profile:null)
  const isSelectedEquipped = selectedArena && equippedArenaId === selectedArena.id&&!selectedLocked

  return (
    <div className="relative min-h-screen text-slate-100 font-sans pb-24 overflow-x-hidden selection:bg-amber-500 selection:text-slate-950">
      {/* Background Global Seguro */}
      <AppBackground />

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900/95 border border-amber-500/60 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 animate-fade-in backdrop-blur-xl">
          <Sparkles className="w-5 h-5 text-amber-400 shrink-0" />
          <span className="text-xs sm:text-sm font-bold">{toastMsg}</span>
        </div>
      )}

      {/* HEADER NAVEGAÇÃO */}
      <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-slate-950/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <GlobalBackButton showAlways={true} fallbackUrl="/" variant="header" />
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shadow-[0_0_15px_rgba(245,158,11,0.2)]">
                <Crown className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-black uppercase tracking-tight text-white font-display">
                  Cenários & Arenas
                </h1>
                <span className="text-[10px] sm:text-xs text-amber-400/90 font-mono block -mt-0.5">
                  {allArenas.length} Arenas · 19 por mérito
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/loja"
              className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-slate-900 border border-amber-500/30 text-amber-300 hover:bg-slate-800 text-xs font-bold transition shadow-sm"
            >
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Loja de Arenas</span>
              <span className="sm:hidden">Loja</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        {/* ========================================================= */}
        {/* 1. STATUS & PAINEL DE CONTROLO DE ARENA */}
        {/* ========================================================= */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 border border-white/10 rounded-3xl p-4 sm:p-5 backdrop-blur-xl">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-white">
                  Motor de Cenários Oficiais
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase tracking-widest">
                  Ativo
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-xl leading-relaxed">
                As 50 arenas foram concebidas com fidelidade artística total. Cada cenário adapta-se de forma responsiva ao teu ecrã sem cortes, sem margens vazias e sem distorção.
              </p>
            </div>
          </div>

          {/* Status do Modo Atual */}
          <div className="flex items-center gap-3 self-start sm:self-auto shrink-0">
            {equippedArenaId ? (
              <button
                onClick={handleResetToAuto}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-amber-500/40 text-amber-300 text-xs font-bold transition cursor-pointer shadow-lg"
                title="Voltar a alternar arenas automaticamente conforme o escalão"
              >
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>Modo Fixo Ativo (Repor Auto)</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span>Modo Automático: Por Escalão</span>
              </div>
            )}

            <Link
              href="/loja"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg transition cursor-pointer"
            >
              <span>Loja VIP</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 2. SHOWCASE HERO PRINCIPAL: ENQUADRAMENTO RESPONSIVO 100% */}
        {/* ========================================================= */}
        <section className="mb-10 rounded-4xl border border-white/15 bg-slate-950/90 p-4 sm:p-6 backdrop-blur-2xl shadow-2xl relative overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Visual da Arena em Enquadramento Responsivo Perfeito (100% Visível, 0% Corte, 0% Barras) */}
            <div className="lg:col-span-7 w-full flex items-center justify-center">
              <div
                className="relative w-full rounded-3xl overflow-hidden border border-white/15 shadow-2xl bg-slate-950 max-h-[65vh] sm:max-h-[72vh] flex items-center justify-center"
                style={{
                  aspectRatio: selectedArena.aspectRatio || 1.7917,
                }}
              >
                {getMeritArena(selectedArena.id)?<MeritArenaScene arena={selectedArena.id} label={false}/>:<img
                  src={encodeURI(selectedArena.assetPath)}
                  alt={selectedArena.name}
                  className="w-full h-full object-cover object-center pointer-events-none select-none block"
                  loading="eager"
                />}

                {/* Badge HUD da Arena Selecionada */}
                <div className="absolute top-4 left-4 z-20 pointer-events-none">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/80 border border-white/20 backdrop-blur-md shadow-lg">
                    <Crown className="w-3.5 h-3.5 text-amber-400" />
                    <span className="text-[10px] font-black uppercase tracking-wider text-white">
                      {selectedArena.name}
                    </span>
                    <span className="text-[9px] font-bold text-amber-300/80 uppercase">
                      {'//'} {selectedArena.rarity}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Informações e Ações da Arena Selecionada */}
            <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    {selectedArena.rarity}
                  </span>
                  <span className="text-xs text-slate-400 font-mono uppercase">
                    {selectedArena.category.replace('_', ' ')}
                  </span>
                </div>

                <h2 className="text-2xl sm:text-3xl font-black text-white font-display tracking-tight">
                  {selectedArena.name}
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
                  {selectedArena.description}
                </p>

                {selectedArena.quote && (
                  <blockquote className="mt-3 text-xs italic text-slate-400 border-l-2 border-amber-500/50 pl-3">
                    {selectedArena.quote}
                  </blockquote>
                )}
              </div>

              {/* Botões de Ação Imediata */}
              <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => handlePlayInArena(selectedArena)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-sm uppercase tracking-wider shadow-xl shadow-emerald-500/25 transition cursor-pointer hover:scale-[1.02] active:scale-95"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{selectedLocked?'Ver desafio de mérito':'Jogar Nesta Arena'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleEquip(selectedArena)}
                  disabled={selectedLocked}
                  className={cn(
                    'inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl font-bold text-xs uppercase tracking-wider transition cursor-pointer border',
                    isSelectedEquipped
                      ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-300 pointer-events-none'
                      : 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
                  )}
                >
                  <Shield className="w-4 h-4" />
                  <span>{selectedLocked?'Por mérito':isSelectedEquipped ? 'Equipada' : 'Equipar'}</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* 3. FILTROS & BARRA DE PESQUISA */}
        {/* ========================================================= */}
        <div className="mb-6 flex flex-col md:flex-row items-center justify-between gap-4">
          {/* Categorias dos Escalões */}
          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-2 md:pb-0 scrollbar-none">
            {[
              { id: 'all', label: `Todas as Arenas (${allArenas.length})` },
              { id: 'escalao_1', label: 'Escalão 1 (10)' },
              { id: 'escalao_2', label: 'Escalão 2 (10)' },
              { id: 'escalao_3', label: 'Escalão 3 (10)' },
              { id: 'escalao_4', label: 'Escalão 4 (10)' },
              { id: 'escalao_5', label: 'Escalão 5 — VIP (10)' },
              { id: 'exclusivas', label: 'Mérito (19)' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setCategoryFilter(tab.id as any)}
                className={cn(
                  'px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition whitespace-nowrap cursor-pointer',
                  categoryFilter === tab.id
                    ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20'
                    : 'bg-slate-900/60 hover:bg-slate-800 text-slate-400 hover:text-white border border-white/10'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Campo de Pesquisa */}
          <div className="w-full md:w-64 relative">
            <input
              type="text"
              placeholder="Pesquisar arena..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500 transition"
            />
          </div>
        </div>

        {/* ========================================================= */}
        {/* 4. GRELHA DAS 50 ARENAS */}
        {/* ========================================================= */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredArenas.map((arena) => {
            const isCurrent = arena.id === selectedArena.id
            const isEquipped = arena.id === equippedArenaId

            return (
              <div
                key={arena.id}
                onClick={() => setSelectedArenaId(arena.id)}
                className={cn(
                  'group relative flex flex-col rounded-3xl border p-3.5 transition-all duration-300 cursor-pointer overflow-hidden backdrop-blur-xl',
                  isCurrent
                    ? 'bg-slate-900/95 border-amber-500 shadow-xl shadow-amber-500/10 ring-2 ring-amber-500/40 scale-[1.02]'
                    : 'bg-slate-950/60 hover:bg-slate-900/80 border-white/10 hover:border-white/20'
                )}
              >
                {/* Thumbnail com Proporção Real da Imagem (100% Arte Visível, Zero Barras, Zero Distorção) */}
                <div
                  className="relative w-full rounded-2xl bg-slate-950 border border-white/10 overflow-hidden mb-3"
                  style={{
                    aspectRatio: arena.aspectRatio || 1.7917,
                  }}
                >
                  {getMeritArena(arena.id)?<MeritArenaScene arena={arena.id} label={false}/>:<img
                    src={encodeURI(arena.thumbnail || arena.assetPath)}
                    alt={arena.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 block"
                    loading="lazy"
                  />}

                  {/* Badge de Raridade */}
                  <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/80 border border-white/15 text-[9px] font-black uppercase tracking-wider text-amber-300 backdrop-blur-sm">
                    {arena.rarity}
                  </div>

                  {/* Badge Equipada */}
                  {isEquipped && (
                    <div className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-emerald-500 text-slate-950 text-[9px] font-black uppercase tracking-wider shadow-md flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      Equipada
                    </div>
                  )}
                </div>

                {/* Identificação */}
                <div className="flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-tight text-white group-hover:text-amber-300 transition-colors line-clamp-1">
                      {arena.name}
                    </h3>
                    <p className="text-[11px] text-slate-400 line-clamp-1 italic mt-0.5">
                      {arena.subtitle}
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-[10px] text-slate-400">
                    <span className="font-mono uppercase">{arena.category.replace('_', ' ')}</span>
                    <span className="font-bold text-amber-400 flex items-center gap-1">
                      Ver Detalhes
                      <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {filteredArenas.length === 0 && (
          <div className="py-16 text-center text-slate-500">
            <p className="text-sm font-mono">Nenhuma arena encontrada com o filtro selecionado.</p>
          </div>
        )}
      </main>

      {/* 🔒 MODAL DE BLOQUEIO DE CONVIDADO / LOGIN OBRIGATÓRIO */}
      <AuthWallModal
        isOpen={authWallOpen}
        onClose={() => setAuthWallOpen(false)}
        targetUrl={authWallTarget}
      />
    </div>
  )
}
