'use client'

import React, { useState, useEffect } from 'react'
import {
  Search,
  Users,
  ShieldAlert,
  ShieldCheck,
  Ban,
  Edit3,
  RefreshCw,
  Trophy,
  Filter,
  CheckCircle2,
  X,
  AlertTriangle,
} from 'lucide-react'
import { VALID_DISTRICTS } from '@/data/districts'
import { cn } from '@/lib/utils'

interface JogadoresViewProps {
  getIdToken: () => Promise<string | null>
}

export function JogadoresView({ getIdToken }: JogadoresViewProps) {
  const [players, setPlayers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [nextCursor,setNextCursor]=useState<string|null>(null)
  const [listError,setListError]=useState<string|null>(null)
  const [dossier,setDossier]=useState<any>(null)
  const [detailError,setDetailError]=useState<string|null>(null)
  const [detailLoading,setDetailLoading]=useState(false)
  const [editDistrict,setEditDistrict]=useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [districtFilter, setDistrictFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  // Modais de Ação
  const [selectedPlayer, setSelectedPlayer] = useState<any | null>(null)
  const [actionModalType, setActionModalType] = useState<'ban' | 'suspend' | 'coins' | 'edit' | 'disconnect' | null>(null)
  const [modalReason, setModalReason] = useState('')
  const [coinAmount, setCoinAmount] = useState<number>(0)
  const [coinMode, setCoinMode] = useState<'credit' | 'debit'>('credit')
  const [editLevel, setEditLevel] = useState<number>(1)
  const [editXp, setEditXp] = useState<number>(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3500)
  }

  const loadPlayers = async (cursor?:string) => {
    setListError(null)
    setLoading(true)
    try {
      const token = await getIdToken()
      if (!token) return

      const params = new URLSearchParams()
      if(cursor)params.set('cursor',cursor)
      if (searchQuery) params.set('q', searchQuery)
      if (districtFilter !== 'all') params.set('district', districtFilter)
      if (statusFilter !== 'all') params.set('status', statusFilter)

      const res = await fetch(`/api/admin/players?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (!data.success) throw new Error(data.error||'Erro na consulta.')
      setPlayers(old=>cursor?[...old,...data.players]:data.players||[])
      setNextCursor(data.nextCursor||null)
    } catch (e) {
      setListError(e instanceof Error?e.message:'Erro de comunicação.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPlayers()
  }, [districtFilter, statusFilter])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    loadPlayers()
  }

  const coinBalance = Number(selectedPlayer?.coins ?? 0)
  const coinDelta = coinMode === 'credit' ? coinAmount : -coinAmount
  const validCoinAmount = Number.isSafeInteger(coinAmount) && coinAmount > 0 && coinAmount <= 1000000000 && Number.isSafeInteger(coinBalance + coinDelta) && coinBalance + coinDelta >= 0
  const openCoinAction = (player: any, mode: 'credit' | 'debit') => {
    setSelectedPlayer(player)
    setCoinMode(mode)
    setCoinAmount(0)
    setModalReason('')
    setActionModalType('coins')
  }

  const handleExecuteAction = async () => {
    if (!selectedPlayer || !actionModalType || isSubmitting) return
    if (actionModalType === 'coins' && (!validCoinAmount || !modalReason.trim())) return
    setIsSubmitting(true)

    try {
      const token = await getIdToken()
      if (!token) return

      let payload: any = {
        action: actionModalType,
        targetUid: selectedPlayer.uid,
        data: {},
      }

      if (actionModalType === 'ban') {
        payload.data.reason = modalReason || 'Violou as regras da comunidade.'
      } else if(actionModalType==='disconnect'){
        payload.data.reason=modalReason||'Encerramento administrativo de sessão.'
      } else if (actionModalType === 'suspend') {
        payload.data.reason = modalReason || 'Suspensão preventiva temporária.'
      } else if (actionModalType === 'coins') {
        payload.action = 'adjust_coins'
        payload.data.amount = coinDelta
        payload.data.reason = modalReason.trim()
      } else if (actionModalType === 'edit') {
        payload.action = 'update_stats'
        payload.data.xp = editXp
        if(editDistrict)payload.data.district=editDistrict
      }

      const res = await fetch('/api/admin/players', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (data.success) {
        showToast(data.message || 'Ação executada com sucesso!')
        setActionModalType(null)
        setSelectedPlayer(null)
        loadPlayers()
      } else {
        alert(data.error || 'Erro ao executar ação.')
      }
    } catch (e: any) {
      alert(e.message || 'Erro ao comunicar com o servidor.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteOrphan = async (player: any) => {
    if(isSubmitting || player.registrationStatus!=='missing')return
    if(!confirm(`Eliminar definitivamente o perfil órfão de ${player.displayName || player.uid}? Esta ação elimina os dados restantes e não pode ser desfeita.`))return
    setIsSubmitting(true)
    try{
      const token=await getIdToken()
      if(!token)throw new Error('Sessão administrativa inválida.')
      const res=await fetch('/api/admin/players',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({action:'delete_orphan',targetUid:player.uid,data:{confirmation:player.uid}})})
      const data=await res.json()
      if(!res.ok||!data.success)throw new Error(data.error||'Não foi possível eliminar o perfil.')
      showToast(data.message)
      await loadPlayers()
    }catch(e){alert(e instanceof Error?e.message:'Falha na eliminação.')}
    finally{setIsSubmitting(false)}
  }

  const handleRestore = async (player: any) => {
    if (!confirm(`Restaurar a conta do jogador ${player.displayName || player.uid}?`)) return

    try {
      const token = await getIdToken()
      if (!token) return

      const res = await fetch('/api/admin/players', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'restore',
          targetUid: player.uid,
        }),
      })

      const data = await res.json()
      if (data.success) {
        showToast('Conta do jogador restaurada com sucesso!')
        loadPlayers()
      }
    } catch (e) {
      console.error(e)
    }
  }

  const openDossier=async(p:any)=>{
    setDossier({player:p});setDetailLoading(true);setDetailError(null)
    try{
      const token=await getIdToken()
      if(!token)throw new Error('Sessão expirada.')
      const res=await fetch('/api/admin/players?uid='+encodeURIComponent(p.uid),{headers:{Authorization:'Bearer '+token},cache:'no-store'})
      const json=await res.json();if(!res.ok||!json.success)throw new Error(json.error||'Erro ao consultar ficha.')
      setDossier(json)
    }catch(e){setDetailError(e instanceof Error?e.message:'Erro de comunicação.')}finally{setDetailLoading(false)}
  }
  const formatDate=(v:any)=>v?new Date(v).toLocaleString('pt-PT',{timeZone:'Europe/Lisbon'}):'—'
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/30 p-4"><h2 className="text-xl font-black text-white">Gestão de jogadores</h2><p className="text-xs text-slate-300 mt-1">Consulta fichas individuais, saldos reais, atividade, partidas, transações e moderação. As operações de alteração ficam registadas.</p></div>
      {listError&&<div role="alert" className="rounded-xl bg-red-950 p-3 text-red-200 text-sm">{listError}</div>}

      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed bottom-10 right-10 z-50 rounded-2xl border border-emerald-500/40 bg-slate-950 px-5 py-3 text-xs font-black text-emerald-300 shadow-2xl backdrop-blur-xl animate-in zoom-in-95">
          {toastMessage}
        </div>
      )}

      {/* Barra de Filtros e Pesquisa */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/80 p-4 shadow-xl backdrop-blur-md">
        <form onSubmit={handleSearchSubmit} className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar por nome, username, email ou UID..."
            className="w-full rounded-2xl border border-white/15 bg-slate-950 pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-emerald-400"
          />
        </form>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Filtro por Distrito */}
          <select
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className="rounded-2xl border border-white/15 bg-slate-950 px-3 py-2 text-xs font-bold text-slate-300 outline-none focus:border-emerald-400 cursor-pointer"
          >
            <option value="all">📍 Todos os Distritos</option>
            {VALID_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          {/* Filtro por Estado */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-2xl border border-white/15 bg-slate-950 px-3 py-2 text-xs font-bold text-slate-300 outline-none focus:border-emerald-400 cursor-pointer"
          >
            <option value="all">🛡️ Todos os Estados</option>
            <option value="ACTIVE">✅ Ativos</option>
            <option value="SUSPENDED">⏳ Suspensos</option>
            <option value="BANNED">🚫 Banidos</option>
            <option value="ORPHANED">Perfis órfãos</option>
          </select>

          <button
            type="button"
            onClick={()=>loadPlayers()}
            className="flex h-9 w-9 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 transition-colors cursor-pointer"
            title="Recarregar"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-emerald-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Tabela de Jogadores */}
      <div className="overflow-hidden rounded-3xl border border-white/10 bg-slate-900/80 shadow-2xl backdrop-blur-md">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="border-b border-white/10 bg-slate-950/60 font-display text-[10px] font-black uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-3.5">Jogador</th>
                <th className="px-4 py-3.5">Distrito</th>
                <th className="px-4 py-3.5">Nível / XP</th>
                <th className="px-4 py-3.5">Acordas</th>
                <th className="px-4 py-3.5">V / D</th>
                <th className="px-4 py-3.5">Rating</th>
                <th className="px-4 py-3.5">Estado</th>
                <th className="px-5 py-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-emerald-400" />
                    <span>A carregar jogadores...</span>
                  </td>
                </tr>
              ) : players.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Nenhum jogador encontrado com os filtros selecionados.
                  </td>
                </tr>
              ) : (
                players.map((p) => {
                  const isOrphan = p.registrationStatus === 'missing'
                  const authUnavailable = !p.registrationStatus || p.registrationStatus === 'unavailable'
                  const isBanned = p.banned || p.accountStatus === 'BANNED'
                  const isSuspended = p.suspended || p.accountStatus === 'SUSPENDED'

                  return (
                    <tr key={p.uid} className="hover:bg-white/5 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/30">
                            {p.displayName?.[0]?.toUpperCase() || 'J'}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <button type="button" onClick={()=>openDossier(p)} className="font-bold text-emerald-300 underline text-left truncate">{p.displayName || 'Jogador'}</button>
                            <span className="text-[10px] text-slate-400 font-mono">@{p.username || p.uid?.slice(0, 8)}</span>
                            <span className="text-[10px] text-slate-300">Firebase: {({google:'Google',password:'Email',both:'Google + email',federated:'Conta federada',missing:'Conta inexistente',disabled:'Desativada',unsupported:'Não elegível',unavailable:'Indisponível'} as Record<string,string>)[p.registrationStatus] || 'Por verificar'}</span>
                            <span className={p.rankingStatus==='INCLUDED'?'text-[10px] text-emerald-300':'text-[10px] text-amber-300'}>{p.rankingStatus==='INCLUDED'?'No ranking':p.rankingStatus==='EXCLUDED'?'Fora do ranking':'Ranking por verificar'}</span>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="font-bold text-slate-300">📍 {p.district || 'Não def.'}</span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-col">
                          <span className="font-bold text-emerald-400">Nível {p.level || 1}</span>
                          <span className="text-[10px] text-slate-400 font-mono">{(p.xp || 0).toLocaleString()} XP</span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 font-bold font-mono text-amber-400">
                        {(p.coins || 0).toLocaleString('pt-PT')}
                      </td>

                      <td className="px-4 py-3.5 font-mono text-[11px]">
                        <span className="text-emerald-400">{p.wins || p.stats?.wins || 0}V</span> /{' '}
                        <span className="text-red-400">{p.losses || p.stats?.losses || 0}D</span>
                      </td>

                      <td className="px-4 py-3.5 font-bold text-white font-mono">
                        {p.rating || p.elo || 1000}
                      </td>

                      <td className="px-4 py-3.5">
                        {isOrphan ? (
                          <span className="text-[10px] font-black uppercase text-amber-300">Perfil órfão</span>
                        ) : authUnavailable ? (
                          <span className="text-[10px] font-black uppercase text-slate-400">Por verificar</span>
                        ) : isBanned ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-500/20 text-red-400 border border-red-500/40">
                            Banido
                          </span>
                        ) : isSuspended ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-400 border border-amber-500/40">
                            Suspenso
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                            Ativo
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button type="button" onClick={()=>openDossier(p)} className="p-1.5 rounded-lg border border-emerald-500/30 text-emerald-300" title="Ficha do jogador">Ficha</button>
                          {isOrphan ? <button type="button" disabled={isSubmitting} onClick={()=>handleDeleteOrphan(p)} className="whitespace-nowrap px-2 py-1.5 rounded-lg border border-red-500/40 text-red-300">Eliminar órfão</button> : !authUnavailable && <>
                          <button type="button" onClick={()=>{setSelectedPlayer(p);setModalReason('');setActionModalType('disconnect')}} className="p-1.5 rounded-lg border border-white/10" title="Desligar sessão">Sair</button>
                          {!isBanned&&!isSuspended&&<button type="button" onClick={()=>{setSelectedPlayer(p);setModalReason('');setActionModalType('suspend')}} className="p-1.5 rounded-lg border border-amber-500/30 text-amber-300" title="Suspender conta">Susp.</button>}
                          <button type="button" onClick={()=>openCoinAction(p,'credit')} className="whitespace-nowrap px-2 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 font-bold">+ Acordas</button>
                          <button type="button" onClick={()=>openCoinAction(p,'debit')} className="whitespace-nowrap px-2 py-1.5 rounded-lg border border-red-500/40 bg-red-500/10 text-red-300 font-bold">− Acordas</button>

                          {/* Editar Stats */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPlayer(p)
                              setEditLevel(p.level || 1)
                              setEditXp(p.xp || 0)
                              setEditDistrict(p.district||'')
                              setActionModalType('edit')
                            }}
                            className="p-1.5 rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 transition-all cursor-pointer"
                            title="Editar Nível/XP"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>

                          {/* Banir / Suspender / Restaurar */}
                          {isBanned || isSuspended ? (
                            <button
                              type="button"
                              onClick={() => handleRestore(p)}
                              className="px-2 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] font-bold hover:bg-emerald-500/20 transition-all cursor-pointer"
                            >
                              Restaurar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPlayer(p)
                                setActionModalType('ban')
                              }}
                              className="p-1.5 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-all cursor-pointer"
                              title="Banir Jogador"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          )}
                          </>}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {nextCursor&&<button type="button" disabled={loading} onClick={()=>loadPlayers(nextCursor)} className="w-full border border-white/10 rounded-xl p-3 text-sm text-emerald-300 font-bold">Carregar mais jogadores</button>}
      {dossier&&<div role="dialog" aria-modal="true" aria-label="Ficha do jogador" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3">
        <section className="w-full max-w-3xl max-h-[88dvh] overflow-y-auto rounded-3xl bg-slate-950 border border-emerald-400/30 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-black text-white">{dossier.player.displayName}</h2><p className="text-xs text-slate-400 break-all">{dossier.player.uid}</p></div><button onClick={()=>setDossier(null)} className="text-slate-200 text-sm border border-white/10 rounded-xl p-2">Fechar</button></div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            {Object.entries({'Email Firebase':dossier.authAccount?.email||(dossier.authAccount?'Sem email':'Indisponível'),'Email verificado':dossier.authAccount?.verified===true?'Sim':dossier.authAccount?.verified===false?'Não':'Não determinado','Método de registo':({google:'Google',password:'Email e palavra-passe',both:'Google + email',federated:'Conta social Firebase',missing:'—',disabled:'—',unsupported:'Outro'} as Record<string,string>)[dossier.authAccount?.status]||'Indisponível','Conta Firebase':!dossier.authAccount?'Indisponível':dossier.authAccount.status==='missing'?'Inexistente':dossier.authAccount.status==='disabled'?'Desativada':'Existente','Email no perfil':dossier.player.email||'Por sincronizar',Distrito:dossier.player.district||'—',Localidade:dossier.player.city||'—',Estado:dossier.player.accountStatus,Acordas:dossier.player.coins?.toLocaleString('pt-PT'),XP:dossier.player.xp,Nível:dossier.player.level,Jogos:dossier.player.gamesPlayed,Acertos:dossier.player.correctAnswers,Registo:formatDate(dossier.player.createdAt),'Último jogo':dossier.player.lastPlayedDate||'—',Conquistas:dossier.player.unlockedAchievements?.length||0}).map(([label,value])=><div key={label} className="bg-white/5 rounded-xl p-3 min-w-0"><span className="text-slate-400 block">{label}</span><b className="text-white break-words">{String(value??'—')}</b></div>)}
          </div>
          {detailLoading?<p>A consultar atividade e histórico…</p>:detailError?<p role="alert" className="text-red-300">{detailError}</p>:<>
            <div className="rounded-xl bg-emerald-950/40 p-3"><b className="text-emerald-300 text-sm">{dossier.presence?'Online · '+({playing:'A jogar',duel:'Em duelo',browsing:'A navegar'} as any)[dossier.presence.activity]:'Sem presença ativa'}</b><p className="text-xs text-slate-400">{dossier.presence?formatDate(dossier.presence.lastSeen):''} · Evento Coroa: {dossier.event?.points||0} pontos / {dossier.event?.matches||0} partidas</p></div>
            <h3 className="font-bold text-white">Últimas recompensas de partidas</h3>
            {dossier.games?.length?dossier.games.map((g:any)=><div key={g.id} className="border-b border-white/10 py-2 text-xs text-slate-300">{g.category||'Partida'} · {g.correctAnswers}/{g.totalQuestions} · +{g.xpEarned} XP · +{g.coinsEarned} Acordas · {formatDate(g.date)}</div>):<p className="text-xs text-slate-400">Sem partidas registadas.</p>}
            <h3 className="font-bold text-white">Últimas transações do jogador</h3>
            {dossier.transactions?.length?dossier.transactions.map((t:any)=><div key={t.id} className="border-b border-white/10 py-2 text-xs text-slate-300">{t.type} · {t.amount.toLocaleString('pt-PT')} Acordas · {t.reason} · {formatDate(t.date)}</div>):<p className="text-xs text-slate-400">Sem transações registadas.</p>}
          </>}
        </section></div>}
      {/* Modal de Ação Administrativa */}
      {actionModalType && selectedPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-150">
          <div className="w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-3xl border border-white/15 bg-slate-900 p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-display text-sm font-black uppercase tracking-wider text-white">
                {actionModalType === 'ban' && '🚫 Banir Jogador'}
                {actionModalType === 'suspend' && '⏳ Suspender Jogador'}
                {actionModalType === 'coins' && (coinMode === 'credit' ? 'Adicionar acordas' : 'Retirar acordas')}
                {actionModalType === 'edit' && 'Editar XP e distrito'}
                {actionModalType === 'disconnect' && 'Encerrar sessão ativa'}
              </h3>
              <button
                type="button"
                onClick={() => setActionModalType(null)}
                disabled={isSubmitting}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-xs text-slate-300 space-y-3">
              <p>
                Alvo:{' '}
                <strong className="text-emerald-400">
                  {selectedPlayer.displayName || selectedPlayer.uid}
                </strong>
              </p>

              {actionModalType === 'coins' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" disabled={isSubmitting} aria-pressed={coinMode==='credit'} onClick={()=>{setCoinMode('credit');setCoinAmount(0);setModalReason('')}} className={cn('rounded-xl border p-3 font-bold',coinMode==='credit'?'border-emerald-400 bg-emerald-500/20 text-emerald-300':'border-white/10 text-slate-300')}>+ Adicionar</button>
                    <button type="button" disabled={isSubmitting} aria-pressed={coinMode==='debit'} onClick={()=>{setCoinMode('debit');setCoinAmount(0);setModalReason('')}} className={cn('rounded-xl border p-3 font-bold',coinMode==='debit'?'border-red-400 bg-red-500/20 text-red-300':'border-white/10 text-slate-300')}>− Retirar</button>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-slate-950 p-3 space-y-2">
                    <div className="flex justify-between gap-2"><span>Saldo atual (última consulta)</span><b className="text-amber-300">{coinBalance.toLocaleString('pt-PT')} acordas</b></div>
                    <div className="flex justify-between gap-2"><span>Saldo previsto</span><b className={coinMode==='debit'?'text-red-300':'text-emerald-300'}>{validCoinAmount?(coinBalance+coinDelta).toLocaleString('pt-PT'):'—'} acordas</b></div>
                  </div>
                  <label htmlFor="admin-coin-amount" className="font-bold text-slate-400">Quantidade de acordas a {coinMode==='credit'?'adicionar':'retirar'}</label>
                  <input id="admin-coin-amount" type="number" inputMode="numeric" min={1} max={coinMode==='debit'?Math.min(coinBalance,1000000000):1000000000} step={1} disabled={isSubmitting} value={coinAmount || ''} placeholder="0" onChange={e=>setCoinAmount(Number(e.target.value))} className="w-full rounded-xl border border-white/15 bg-slate-950 p-3 text-base text-white font-mono" />
                  <div className="flex flex-wrap gap-2">
                    {[1000,10000,100000,1000000].map(n=><button key={n} type="button" disabled={isSubmitting||(coinMode==='debit'&&n>coinBalance)} onClick={()=>setCoinAmount(n)} className="rounded-lg border border-white/10 px-2 py-2 text-slate-200 disabled:opacity-30">{n.toLocaleString('pt-PT')}</button>)}
                    {coinMode==='debit'&&<button type="button" disabled={isSubmitting||coinBalance<=0||coinBalance>1000000000} onClick={()=>setCoinAmount(coinBalance)} className="rounded-lg border border-red-500/30 px-2 py-2 text-red-300 disabled:opacity-30">Retirar tudo (saldo consultado)</button>}
                  </div>
                  {coinAmount!==0&&!validCoinAmount&&<p role="alert" className="text-red-300">{coinMode==='debit'&&coinAmount>coinBalance?'Saldo insuficiente.':'Indica uma quantidade inteira válida (até 1 000 000 000).'}</p>}
                  <p className="text-slate-400">O servidor confirma o saldo real antes de executar a operação. O motivo é obrigatório.</p>
                </div>
              )}

              {actionModalType === 'edit' && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">Distrito:</label><select value={editDistrict} onChange={e=>setEditDistrict(e.target.value)} className="w-full rounded-xl border border-white/15 bg-slate-950 p-2 text-xs text-white"><option value="">Manter</option>{VALID_DISTRICTS.map(d=><option key={d}>{d}</option>)}</select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-400">XP Total:</label>
                    <input
                      type="number"
                      value={editXp}
                      onChange={(e) => setEditXp(Number(e.target.value))}
                      className="w-full rounded-xl border border-white/15 bg-slate-950 p-2 text-xs text-white font-mono"
                    />
                  </div>
                </div>
              )}

              {(actionModalType === 'ban' || actionModalType === 'suspend' || actionModalType === 'coins' || actionModalType === 'disconnect') && (
                <div className="space-y-1">
                  <label className="font-bold text-slate-400">Motivo da Ação (Audit Log):</label>
                  <input
                    type="text"
                    value={modalReason}
                    onChange={(e) => setModalReason(e.target.value)}
                    placeholder={actionModalType==='coins'?'Ex.: recompensa de evento ou correção de saldo':'Ex.: violação das regras da comunidade'}
                    maxLength={300}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-white/15 bg-slate-950 p-2.5 text-xs text-white"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setActionModalType(null)}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:bg-white/5"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleExecuteAction}
                disabled={isSubmitting || (actionModalType==='coins' && (!validCoinAmount || !modalReason.trim()))}
                className={cn('px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider disabled:opacity-50',actionModalType==='coins'&&coinMode==='debit'?'bg-red-600 hover:bg-red-500 text-white':'bg-emerald-500 hover:bg-emerald-400 text-slate-950')}
              >
                {isSubmitting ? 'A processar...' : actionModalType==='coins' ? (coinMode==='credit'?'Confirmar adição':'Confirmar retirada') : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
