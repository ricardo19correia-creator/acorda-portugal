'use client'

import { formatOfficialQuestionPrice } from '@/lib/official-question'

import { useState } from 'react'
import type { OfficialQuestionPreview } from '@/lib/official-question'

type Row = { id: string; idea: string; alias: string; source: string; status: 'submitted' | 'quoted' | 'checkout'; revision: string | null; preview: OfficialQuestionPreview | null }
type Token = () => Promise<string | null | undefined>
const control = 'w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-sm text-white'
const button = 'rounded-lg border border-emerald-500/35 bg-emerald-900/50 px-3 py-2 text-sm font-bold text-emerald-50 disabled:opacity-50'

export function OfficialQuestionReview({ getIdToken }: { getIdToken: Token }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [selected, setSelected] = useState<Row | null>(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [price, setPrice] = useState(0)
  async function send(body?: Record<string, unknown>) {
    const token = await getIdToken()
    if (!token) throw new Error('Inicia sessão com a conta proprietária.')
    const res = await fetch('/api/admin/official-questions', { headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      cache: 'no-store', ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Não foi possível concluir.')
    return data
  }
  async function run(body?: Record<string, unknown>) {
    setBusy(true); setNotice('')
    try {
      if (body) { await send(body); setSelected(null); setNotice(body.action === 'quote' ? 'Prévia enviada. Não houve débito.' : 'Proposta recusada. Não houve débito.') }
      const result = await send()
      setRows(result.items); setPrice(result.price)
      if (!body) setSelected(null)
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Tenta novamente.') }
    finally { setBusy(false) }
  }
  return <details className="space-y-3 rounded-2xl border border-white/10 bg-slate-900 p-4">
    <summary className="cursor-pointer font-bold text-emerald-200">A Tua Pergunta Oficial — revisão da comunidade</summary>
    <div className="space-y-3 pt-3">
      <button type="button" className={button} disabled={busy} onClick={() => void run()}>Carregar propostas</button>
      {notice && <p role="status">{notice}</p>}
      {rows?.length === 0 && <p>Não há propostas em revisão.</p>}
      {rows?.map(row => <button key={row.id} type="button" className={control+' text-left'} disabled={busy}
        onClick={() => setSelected(row)}>{row.status === 'checkout' ? 'Pagamento em curso' : row.status === 'quoted' ? 'Prévia enviada' : 'Por rever'} · {row.idea}</button>)}
      {selected?.status === 'checkout' && <p>Esta revisão está bloqueada enquanto o pagamento estiver em curso.</p>}
      {selected && selected.status !== 'checkout' && <div className="space-y-4 rounded-lg border border-white/10 p-3" key={selected.id}>
        <p><strong>Proposta:</strong> {selected.idea}</p>
        <p>Nome público proposto: {selected.alias || 'Sem nome'}. Confirma que não imita outra pessoa.</p>
        {selected.source && <p className="break-all">Fonte indicada pelo jogador: {selected.source}</p>}
        <form className="space-y-2" onSubmit={event => {
          event.preventDefault()
          const fields = new FormData(event.currentTarget)
          void run({ action:'quote', id:selected.id, revision:selected.revision, question:fields.get('question'),
            options:[0,1,2,3].map(i => fields.get('option'+i)), correctIndex:Number(fields.get('correctIndex')),
            explanation:fields.get('explanation'), source:fields.get('source'), imagePath:fields.get('imagePath') })
        }}>
          <label>Pergunta<input className={control} name="question" minLength={12} maxLength={180} required defaultValue={selected.preview?.question} /></label>
          {[0,1,2,3].map(i => <label key={i}>Opção {'ABCD'[i]}<input className={control} name={'option'+i} maxLength={96} required defaultValue={selected.preview?.options[i]} /></label>)}
          <label>Resposta certa<select className={control} name="correctIndex" defaultValue={selected.preview?.correctIndex ?? 0}>
            {[0,1,2,3].map(i => <option value={i} key={i}>{'ABCD'[i]}</option>)}
          </select></label>
          <label>Explicação após responder<textarea className={control} name="explanation" minLength={12} maxLength={400} rows={3} required defaultValue={selected.preview?.explanation} /></label>
          <label>Ligação HTTPS da fonte que confirmaste<input className={control} type="url" name="source" maxLength={400} required defaultValue={selected.preview?.source ?? selected.source} /></label>
          <label>Imagem de jogo já existente (opcional)<input className={control} name="imagePath" placeholder="/images/hero-portugal.jpg" defaultValue={selected.preview?.imagePath} /></label>
          <p>Confirma o facto e a fonte antes de aprovar. O preço proposto é de {formatOfficialQuestionPrice(price)}, cobrado só quando o autor confirmar a compra.</p>
          <button type="submit" className={button} disabled={busy}>Enviar prévia validada</button>
        </form>
        <form className="space-y-2" onSubmit={event => {
          event.preventDefault()
          void run({ action:'reject', id:selected.id, revision:selected.revision, reason:new FormData(event.currentTarget).get('reason') })
        }}>
          <label>Motivo da recusa<input className={control} name="reason" minLength={8} maxLength={250} required /></label>
          <button type="submit" className="rounded-lg border border-red-500/35 px-3 py-2 text-sm text-red-200" disabled={busy}>Recusar sem cobrar</button>
        </form>
      </div>}
    </div>
  </details>
}
