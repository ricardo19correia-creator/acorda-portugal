'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Check, Clipboard, Download, RefreshCw, Search, Trash2, Users } from 'lucide-react'
import { CLOSED_TEST_STATES, type ClosedTestApplicant, type ClosedTestState } from '@/lib/closed-test'

const statuses: Record<ClosedTestState, { label: string; tone: string }> = {
  pending: { label: 'Por convidar', tone: 'text-amber-300 bg-amber-500/10 border-amber-500/20' },
  invited: { label: 'Convidado', tone: 'text-sky-300 bg-sky-500/10 border-sky-500/20' },
  opted_in: { label: 'Adesão confirmada', tone: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20' },
  completed: { label: 'Teste concluído', tone: 'text-violet-300 bg-violet-500/10 border-violet-500/20' },
}

export function ClosedTestView({ getIdToken }: { getIdToken: () => Promise<string | null> }) {
  const [applicants, setApplicants] = useState<ClosedTestApplicant[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ClosedTestState | 'all'>('all')
  const [busy, setBusy] = useState<string | null>(null)

  const request = useCallback(async (url: string, method = 'GET', body?: object) => {
    const token = await getIdToken()
    if (!token) throw new Error('Sessão expirada. Entra novamente.')
    const res = await fetch(url, { method, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
    const json = await res.json()
    if (!res.ok) throw new Error(json.error || 'Não foi possível efetuar o pedido.')
    return json
  }, [getIdToken])

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await request('/api/admin/teste-fechado')
      setApplicants(result.applicants)
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro ao carregar inscrições.') }
    finally { setLoading(false) }
  }, [request])

  useEffect(() => { void refresh() }, [refresh])

  const shown = useMemo(() => applicants.filter(a => (filter === 'all' || a.status === filter) && a.email.toLowerCase().includes(query.trim().toLowerCase())), [applicants, filter, query])
  const counts = useMemo(() => ({
    pending: applicants.filter(a => a.status === 'pending').length,
    invited: applicants.filter(a => a.status === 'invited').length,
    opted_in: applicants.filter(a => a.status === 'opted_in' || a.status === 'completed').length,
    completed: applicants.filter(a => a.status === 'completed').length,
  }), [applicants])

  async function changeStatus(id: string, status: ClosedTestState) {
    setBusy(id); setError(''); setNotice('')
    try {
      await request('/api/admin/teste-fechado', 'PATCH', { id, status })
      setApplicants(prev => prev.map(a => a.id === id ? { ...a, status, updatedAt: new Date().toISOString() } : a))
      setNotice('Estado atualizado (registo manual).')
    } catch (e) { setError(e instanceof Error ? e.message : 'Erro ao atualizar estado.') }
    finally { setBusy(null) }
  }

  async function remove(applicant: ClosedTestApplicant) {
    if (!window.confirm('Eliminar definitivamente a inscrição de ' + applicant.email + '? Isto não retira automaticamente o acesso na Google Play Console.')) return
    setBusy(applicant.id); setError(''); setNotice('')
    try {
      await request('/api/admin/teste-fechado?id=' + encodeURIComponent(applicant.id), 'DELETE')
      setApplicants(prev => prev.filter(a => a.id !== applicant.id))
      setNotice('Inscrição removida.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível remover.') }
    finally { setBusy(null) }
  }

  async function copyEmails() {
    try {
      await navigator.clipboard.writeText(applicants.map(a => a.email).join(', '))
      setNotice('Lista completa copiada. Cola-a na lista de testadores da Play Console.')
    } catch { setError('Não foi possível copiar. Podes usar a exportação CSV.') }
  }

  function downloadCsv() {
    const blob = new Blob([applicants.map(a => a.email).join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url; link.download = 'acorda-portugal-testadores.csv'
    document.body.appendChild(link); link.click(); link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice('CSV da lista completa exportado.')
  }

  const statCards = [
    { label: 'Candidaturas', value: applicants.length, subtitle: 'Meta de recrutamento: 30', className: 'text-white' },
    { label: 'Por convidar', value: counts.pending, subtitle: 'Aguardam convite', className: 'text-amber-300' },
    { label: 'Adesões confirmadas', value: counts.opted_in, subtitle: 'Registo manual, não Google', className: 'text-emerald-300' },
    { label: 'Teste concluído', value: counts.completed, subtitle: 'Confirmado manualmente', className: 'text-violet-300' },
  ]

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-emerald-400/20 bg-linear-to-br from-emerald-950 via-slate-950 to-slate-900 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-md border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-emerald-300"><Users className="h-4 w-4" /> Google Play · Android</div>
            <h1 className="font-display text-2xl font-black tracking-tight text-white sm:text-3xl">Testadores do desafio nacional</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">Acompanha o recrutamento, prepara convites e exporta emails para o teste fechado. A Google Play Console é a fonte oficial dos números de adesão e dos 14 dias.</p>
          </div>
          <Link href="/teste-fechado" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-400/20">Página pública <ArrowUpRight size={15} /></Link>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {statCards.map(card => <div key={card.label} className="rounded-xl border border-white/10 bg-slate-950/70 p-4"><p className="text-xs font-semibold text-slate-300">{card.label}</p><p className={'font-display mt-2 text-3xl font-black ' + card.className}>{loading ? '—' : card.value}</p><p className="mt-1 text-[11px] leading-snug text-slate-400">{card.subtitle}</p></div>)}
      </div>
      <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-100">
        <strong className="text-amber-300">Importante:</strong> inscrições não contam automaticamente para os 12 testadores da Google. Exporta os emails, adiciona-os à lista na Play Console e partilha o link oficial de adesão. O CSV inclui todas as candidaturas; importar um CSV substitui a lista existente, por isso preserva quaisquer testadores adicionados fora desta página.
      </div>
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950/70">
        <div className="space-y-4 border-b border-white/10 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-display text-lg font-bold text-white">Lista privada de inscrições</h2><p className="mt-1 text-xs text-slate-400">Só administradores autorizados · {shown.length} de {applicants.length}</p></div>
            <div className="flex flex-wrap gap-2">
              <button onClick={refresh} disabled={loading || busy !== null} className="rounded-lg border border-white/15 p-2.5 text-slate-300 hover:bg-white/5 disabled:opacity-40" aria-label="Atualizar inscrições"><RefreshCw size={17} className={loading ? 'animate-spin' : ''} /></button>
              <button onClick={copyEmails} disabled={loading || !applicants.length} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/5 disabled:opacity-40"><Clipboard size={15} /> Copiar emails</button>
              <button onClick={downloadCsv} disabled={loading || !applicants.length} className="inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-black text-emerald-950 hover:bg-emerald-300 disabled:opacity-40"><Download size={15} /> Exportar CSV</button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="flex min-w-[180px] flex-1 items-center gap-2 rounded-lg border border-white/15 bg-slate-900 px-3"><Search size={16} className="text-slate-400" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Pesquisar email…" aria-label="Pesquisar email" className="w-full bg-transparent py-2.5 text-sm text-white outline-none" /></label>
            <select aria-label="Filtrar por estado" value={filter} onChange={e => setFilter(e.target.value as ClosedTestState | 'all')} className="rounded-lg border border-white/15 bg-slate-900 px-3 py-2.5 text-xs text-white"><option value="all">Todos os estados</option>{CLOSED_TEST_STATES.map(s => <option key={s} value={s}>{statuses[s].label}</option>)}</select>
          </div>
          {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">{error}</p>}
          {notice && <p role="status" className="flex items-center gap-2 text-xs text-emerald-300"><Check size={15} />{notice}</p>}
        </div>
        {loading ? <div className="p-10 text-center text-sm text-slate-400">A carregar inscrições…</div> : shown.length === 0 ? <div className="p-10 text-center"><Users className="mx-auto mb-4 h-10 w-10 text-slate-600" /><p className="font-bold text-white">{applicants.length ? 'Não foram encontrados resultados.' : 'Ainda não existem candidaturas.'}</p><p className="mt-2 text-sm text-slate-400">{applicants.length ? 'Experimenta alterar a pesquisa.' : 'Partilha a página pública para começar a recrutar testadores.'}</p></div> : (
          <ul className="divide-y divide-white/8">
            {shown.map(a => <li key={a.id} className="flex flex-wrap items-center gap-3 p-4 sm:gap-4 sm:px-5">
              <div className="min-w-[170px] flex-1"><p className="break-all text-sm font-bold text-white">{a.email}</p><p className="mt-1 text-[11px] text-slate-400">{new Date(a.createdAt).toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon' })}</p></div>
              <select aria-label={'Estado de ' + a.email} value={a.status} disabled={busy !== null} onChange={e => void changeStatus(a.id, e.target.value as ClosedTestState)} className={'max-w-full rounded-lg border px-2.5 py-2 text-xs font-semibold ' + statuses[a.status].tone}><option className="bg-slate-950 text-white" value="pending">{statuses.pending.label}</option><option className="bg-slate-950 text-white" value="invited">{statuses.invited.label}</option><option className="bg-slate-950 text-white" value="opted_in">{statuses.opted_in.label}</option><option className="bg-slate-950 text-white" value="completed">{statuses.completed.label}</option></select>
              <button onClick={() => void remove(a)} disabled={busy !== null} aria-label={'Apagar inscrição de ' + a.email} className="rounded-lg p-2 text-slate-400 hover:bg-red-500/10 hover:text-red-300"><Trash2 size={16} /></button>
            </li>)}
          </ul>
        )}
      </section>
    </div>
  )
}
