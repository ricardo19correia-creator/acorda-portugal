'use client'

import React, { useState, useEffect } from 'react'
import { VirtualOpponentsPanel } from './VirtualOpponentsPanel'
import {
  Swords,
  Users,
  RefreshCw,
  Clock,
  Ban,
  Radio,
  CheckCircle2,
  AlertTriangle,
  Flame,
} from 'lucide-react'

interface MultiplayerViewProps {
  getIdToken: () => Promise<string | null>
}

export function MultiplayerView({ getIdToken }: MultiplayerViewProps) {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [selectedDuel, setSelectedDuel] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3500)
  }

  const loadDuels = async () => {
    setLoading(true)
    try {
      const token = await getIdToken()
      if (!token) throw new Error('Sessão administrativa expirada.')
      const res = await fetch('/api/admin/duels', {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.error || 'Não foi possível consultar os duelos.')
      setData(json); setError(null); setLastUpdated(Date.now())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro de comunicação.'); setData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDuels()
    const interval = setInterval(() => { if (!document.hidden) void loadDuels() }, 3000)
    const clock = setInterval(() => setNow(Date.now()), 250)
    return () => { clearInterval(interval); clearInterval(clock) }
  }, [getIdToken])

  const handleForceCancel = async (duelId: string, royale = false) => {
    if (!confirm(`Tem a certeza que deseja terminar forçadamente o duelo ${duelId}?`)) return

    try {
      const token = await getIdToken()
      if (!token) return

      const res = await fetch('/api/admin/duels', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: royale ? 'terminate_royale' : 'terminate_duel',
          duelId,
          reason: 'Terminado pelo Administrador no Centro de Controlo.',
        }),
      })

      const json = await res.json()
      if (json.success) {
        showToast(json.message || 'Duelo cancelado com sucesso.')
        loadDuels()
      } else setError(json.error || 'Não foi possível cancelar a partida.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível cancelar a partida.')
    }
  }

  const royaleRooms = data?.royaleRooms || []
  const activeDuels = data?.activeDuels || []
  const queueTickets = data?.queueTickets || []
  const watched = activeDuels.find((d: any) => d.id === selectedDuel)
  const round = watched?.roundIndex ?? watched?.playerA?.currentQuestionIndex ?? watched?.player1?.currentQuestionIndex
  const question = Number.isInteger(round) ? watched?.questions?.[round] : null
  const participants = watched ? [watched.playerA || watched.player1, watched.playerB || watched.player2].filter(Boolean) : []

  return (
    <div className="space-y-6">
      <VirtualOpponentsPanel getIdToken={getIdToken}/>
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-10 right-10 z-50 rounded-2xl border border-emerald-500/40 bg-slate-950 px-5 py-3 text-xs font-black text-emerald-300 shadow-2xl backdrop-blur-xl animate-in zoom-in-95">
          {toastMessage}
        </div>
      )}

      {/* Banner Multiplayer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/80 p-5 shadow-xl backdrop-blur-md">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/30 flex items-center gap-1.5">
              <Radio className="h-3 w-3 animate-pulse text-red-500" />
              Salas 1v1 em Tempo Real
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Monitorização de duelos ativos, progresso de perguntas, jogadores humanos vs bots e fila de matchmaking.
          </p>
        </div>

        <button
          type="button"
          onClick={loadDuels}
          className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-bold text-slate-300 transition-colors cursor-pointer"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          <span>Atualizar Duelos</span>
        </button>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-500/40 bg-red-950/40 p-4 text-sm text-red-200">{error}</div>}
      <p className="text-xs text-slate-400">{lastUpdated ? 'Última leitura: '+new Date(lastUpdated).toLocaleTimeString('pt-PT')+' · atualização automática de 3 em 3 segundos' : 'A aguardar dados do servidor.'}</p>
      {selectedDuel && <section className="rounded-3xl border border-emerald-500/40 bg-slate-900 p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2"><h3 className="font-black text-emerald-300 flex items-center gap-2"><Radio size={18}/> Modo espectador · leitura privada</h3><button type="button" onClick={()=>setSelectedDuel(null)} className="rounded-xl border border-white/15 p-2 text-xs">Fechar</button></div>
        {!watched ? <p className="text-sm text-slate-400">A partida já não está na lista ativa ou os dados estão indisponíveis.</p> : <>
          <div className="text-xs text-slate-400">Sala {watched.code || watched.id} · {watched.status} · {watched.arenaName || 'Arena não indicada'}</div>
          {question ? <div className="rounded-2xl bg-slate-950 border border-amber-500/25 p-4 space-y-3"><p className="text-xs font-bold text-amber-300">Pergunta {round+1} de {watched.questions.length} · {question.category}</p><p className="font-black text-white">{question.question}</p><div className="grid gap-2 sm:grid-cols-2">{(question.options||[]).map((o:any)=><div key={o.key} className="rounded-xl border border-white/10 p-3 text-sm"><b className="text-amber-300">{o.key}</b> {o.text}</div>)}</div></div> : <p className="text-xs text-slate-400">Sem pergunta ativa disponível.</p>}
          <div className="grid gap-3 md:grid-cols-2">{participants.map((player:any,i:number)=>{
            const answer=player.answers?.find((a:any)=>a.questionIndex===round)
            const deadline=typeof player.questionDeadline==='number'?player.questionDeadline:null
            return <article key={player.uid||i} className="rounded-2xl bg-slate-950 border border-white/10 p-4 space-y-2"><div className="flex justify-between gap-2"><b>{player.displayName||'Jogador'}</b><b className="text-emerald-300">{typeof player.score==='number'?player.score+' pts':'—'}</b></div><p className="text-xs text-slate-400">{player.district||'Distrito não indicado'} · {player.finished?'Terminou':deadline!==null?Math.max(0,Math.ceil((deadline-now)/1000))+' s restantes (estimativa)':'Sem cronómetro'}</p><p className="text-sm">{answer ? 'Resposta: '+(answer.selectedOption||'Sem resposta')+' · '+(answer.status||'Registada') : 'Ainda sem resposta registada nesta ronda'}</p><div className="flex flex-wrap gap-1">{(player.answers||[]).map((a:any)=><span key={a.questionIndex} className={'rounded-md border px-2 py-1 text-[10px] '+(a.status==='CORRECT'?'border-emerald-500/40 text-emerald-300':a.status==='WRONG'?'border-red-500/40 text-red-300':'border-white/10 text-slate-400')} title={'Pergunta '+(a.questionIndex+1)+': '+a.status}>{a.questionIndex+1} · {a.selectedOption||'—'}</span>)}</div></article>
          })}</div>
        </>}
        <p className="text-xs text-slate-500">Observação de dados do jogo, sem acesso ao ecrã, microfone ou dispositivo do jogador. Não altera a partida.</p>
      </section>}
      <section className="space-y-3"><h3 className="font-black text-amber-300 uppercase text-sm">Battle Royale e Grande Desafio Nacional ({royaleRooms.length})</h3>{royaleRooms.length===0?<p className="text-sm text-slate-400">{error?'Consulta indisponível.':'Sem arenas de eliminação ativas.'}</p>:royaleRooms.map((r:any)=><details key={r.id} className="rounded-2xl border border-white/10 bg-slate-900 p-4"><summary className="cursor-pointer font-bold">{r.mode==='weekly'?'Grande Desafio Nacional':'Battle Royale '+r.mode} · {r.state} · {r.players?.length||0}/{r.capacity} · Ronda {r.round+1}</summary><div className="mt-4 space-y-3"><p className="text-xs text-slate-400">Sala {r.id} · {r.state==='waiting'?'À espera de início':Math.max(0,Math.ceil((r.deadline-now)/1000))+' s restantes'}</p>{r.question&&<div className="rounded-xl bg-slate-950 p-3"><p className="font-bold">{r.question.question}</p><div className="grid gap-1 sm:grid-cols-2">{r.question.options?.map((q:string,i:number)=><p key={i} className="text-xs">{'ABCD'[i]} · {q}</p>)}</div></div>}<div className="grid gap-2 sm:grid-cols-2">{r.players?.map((p:any)=><div key={p.uid} className="rounded-xl border border-white/10 p-2 text-sm"><b>{p.name}</b> <span className="text-slate-400">{p.district} · {p.status}</span><p className="text-xs">{p.score} certas · {p.answered?'Já respondeu':'Sem resposta nesta ronda'}</p></div>)}</div><button type="button" className="rounded-xl border border-red-500/40 text-red-300 p-3 text-xs font-bold" onClick={()=>void handleForceCancel(r.id,true)}>Cancelar arena</button></div></details>)}</section>
      {/* Grade de Duelos Ativos */}
      <div className="space-y-4">
        <h3 className="font-display text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
          <Swords className="h-4 w-4 text-amber-400" />
          <span>Duelos em Curso ({activeDuels.length})</span>
        </h3>

        {activeDuels.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-8 text-center text-xs text-slate-400">
            <Swords className="h-8 w-8 text-slate-600 mx-auto mb-2" />
            <span>{error?'Consulta indisponível.':!data?'A carregar partidas...':'Nenhuma partida 1v1 ativa na lista consultada.'}</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeDuels.map((duel: any) => {
              const p1 = duel.playerA || duel.player1 || {}
              const p2 = duel.playerB || duel.player2 || {}

              return (
                <div
                  key={duel.id}
                  className="rounded-3xl border border-white/10 bg-slate-900/80 p-5 shadow-xl backdrop-blur-md space-y-4 hover:border-amber-500/30 transition-all"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <span className="font-mono text-xs font-black text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded-lg border border-amber-500/20">
                      ID: {duel.id?.slice(0, 8)}
                    </span>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                      {duel.status || 'PLAYING'}
                    </span>
                  </div>

                  {/* Confronto */}
                  <div className="grid grid-cols-11 items-center gap-2 text-center text-xs">
                    {/* Jogador 1 */}
                    <div className="col-span-5 flex flex-col items-center p-3 rounded-2xl bg-slate-950/60 border border-white/5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/30 mb-1">
                        <Users className="h-5 w-5" />
                      </div>
                      <span className="font-bold text-white truncate max-w-full">{p1.displayName || 'Jogador 1'}{p1.isNpc?' · IA':' · Humano'}</span>
                      <span className="text-[10px] text-slate-400">📍 {p1.district || '—'}</span>
                      <span className="text-emerald-400 font-mono font-bold mt-1">{p1.score ?? '—'} pts</span>
                    </div>

                    {/* VS */}
                    <div className="col-span-1 font-display font-black text-amber-400 text-sm">
                      VS
                    </div>

                    {/* Jogador 2 */}
                    <div className="col-span-5 flex flex-col items-center p-3 rounded-2xl bg-slate-950/60 border border-white/5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-400 font-bold border border-cyan-500/30 mb-1">
                        <Users className="h-5 w-5" />
                      </div>
                      <span className="font-bold text-white truncate max-w-full">
                        {p2.displayName || 'Jogador 2'}{p2.uid?(p2.isNpc?' · IA':' · Humano'):''}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        📍 {p2.district || '—'}
                      </span>
                      <span className="text-cyan-400 font-mono font-bold mt-1">{p2.score ?? '—'} pts</span>
                    </div>
                  </div>

                  {/* Informações da Sala */}
                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-white/10">
                    <span>
                      Progresso: <strong className="text-white">{(duel.roundIndex ?? p1.currentQuestionIndex ?? 0) + 1}/{duel.questions?.length ?? '—'}</strong>
                    </span>

                    <button type="button" onClick={()=>setSelectedDuel(duel.id)} className="rounded-lg border border-emerald-500/40 px-2 py-1 text-emerald-300 font-bold">Assistir</button>
                    <button
                      type="button"
                      onClick={() => handleForceCancel(duel.id)}
                      className="text-red-400 hover:text-red-300 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Ban className="h-3 w-3" />
                      <span>Terminar Duelo</span>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Fila de Matchmaking */}
      <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 shadow-xl backdrop-blur-md space-y-4">
        <h3 className="font-display text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
          <Clock className="h-4 w-4 text-emerald-400" />
          <span>Fila de Espera de Matchmaking ({queueTickets.length})</span>
        </h3>

        {queueTickets.length === 0 ? (
          <p className="text-xs text-slate-400">A fila de espera está vazia no momento.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {queueTickets.map((t: any) => (
              <div key={t.id} className="p-3 rounded-2xl border border-white/5 bg-slate-950/60 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{t.displayName || t.playerName || t.userId?.slice(0, 8)}</span>
                  <span className="text-[10px] text-amber-400 font-mono">Rating: {t.rating ?? '—'}</span>
                </div>
                <span className="text-[10px] text-slate-400 block">📍 {t.district || '—'}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
