'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/components/auth-provider'
import { auth } from '@/lib/firebase'
import { formatOfficialQuestionPrice, type OfficialQuestionPreview, type OfficialQuestionState } from '@/lib/official-question'
import { googlePlayBillingService } from '@/lib/google-play-billing'
import styles from './storefront.module.css'

type Vote = { chosen: number; right: number; explanation: string; source: string }
type PublicQuestion = Pick<OfficialQuestionPreview, 'question' | 'options' | 'imagePath'> & { id: string; alias: string; answer: Vote | null }
type Entry = { id: string; idea: string; status: OfficialQuestionState; preview: OfficialQuestionPreview | null; price: number;
  needsNewRevision: boolean; revision: string | null; alias: string; reason: string | null; responses: number | null; correct: number | null }
type Data = { price: number; checkoutAvailable: boolean; items: Entry[]; round: PublicQuestion[] }
const names = { submitted:'Em revisão', quoted:'Prévia pronta', checkout:'A aguardar confirmação do pagamento', rejected:'Não aprovada', published:'Publicada', cancelled:'Cancelada' }
const button = 'rounded-lg border border-emerald-500/35 bg-emerald-900/50 px-3 py-2 text-sm font-bold text-emerald-50 disabled:opacity-50'
const field = 'w-full rounded-lg border border-white/20 bg-black/30 px-3 py-2 text-sm text-white'
const fmt = (n: number) => n.toLocaleString('pt-PT')

export function OfficialQuestionPanel() {
  const { user, authResolved } = useAuth()
  const uid = !user?.isAnonymous ? user?.uid : undefined
  const [state, setState] = useState<{ uid: string; data: Data } | null>(null)
  const data = state?.uid === uid ? state?.data : null
  const [idea, setIdea] = useState('')
  const [source, setSource] = useState('')
  const [alias, setAlias] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef(uid)
  active.current = uid
  const request = useCallback(async (body?: Record<string, unknown>, signal?: AbortSignal) => {
    const current = auth.currentUser
    if (!uid || current?.uid !== uid || current.isAnonymous) throw new Error('Inicia sessão para continuar.')
    const token = await current.getIdToken()
    if (auth.currentUser?.uid !== uid || active.current !== uid) throw new Error('A conta mudou.')
    const res = await fetch('/api/official-questions', { headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'X-Acorda-Native': googlePlayBillingService.isNativeAndroid() ? '1' : '0' },
      cache: 'no-store', credentials: 'same-origin', signal, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) })
    const payload = await res.json()
    if (!res.ok) throw new Error(payload.error || 'Ocorreu um erro. Tenta novamente.')
    return payload
  }, [uid])
  useEffect(() => {
    setIdea(''); setSource(''); setAlias(''); setConfirm(''); setError(''); setNotice(''); setBusy(false)
    if (!uid) return
    const cancel = new AbortController()
    request(undefined, cancel.signal).then(result => { if (!cancel.signal.aborted) setState({ uid, data: result }) })
      .catch(e => { if (!cancel.signal.aborted) setError(e.message) })
    return () => cancel.abort()
  }, [request, uid])
  async function act(payload?: Record<string, unknown>) {
    if (!uid || busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      if (payload) {
        const result = await request(payload)
        if (active.current !== uid) return
        setConfirm('')
        if (payload.action === 'submit') { setIdea(''); setSource(''); setAlias(''); setNotice('Proposta enviada. Não foi feita nenhuma cobrança.') }
        if (payload.action === 'checkout') {
          const url = new URL(result.url)
          if (url.origin !== 'https://checkout.stripe.com') throw new Error('Não foi possível abrir o pagamento.')
          window.location.assign(url.href)
          return
        }
        if (payload.action === 'cancel') setNotice('Proposta cancelada.')
        if (payload.action === 'answer') setState(old => old?.uid === uid ? { uid, data: { ...old.data, round: old.data.round.map(q => q.id === payload.id ? { ...q, answer: result.answer } : q) } } : old)
      }
      const result = await request()
      if (active.current === uid) setState({ uid, data: result })
    } catch (e) { if (active.current === uid) setError(e instanceof Error ? e.message : 'Tenta novamente.') }
    finally { if (active.current === uid) setBusy(false) }
  }
  if (!authResolved) return <p>A verificar a sessão…</p>
  if (!uid) return <Link className={button} href="/entrar?redirect=/loja/pergunta-oficial">Iniciar sessão</Link>
  return <div className="space-y-5">
    {error && <p role="alert" className="text-sm text-red-200">{error} <button type="button" className="underline" disabled={busy} onClick={() => void act()}>Atualizar</button></p>}
    {notice && <p role="status" className="text-sm text-emerald-200">{notice}</p>}
    {!data && !error && <p>A carregar as perguntas…</p>}
    {data && <>
      {!data.items.some(e => e.status === 'submitted' || e.status === 'quoted' || e.status === 'checkout') &&
        <form className={`${styles.catalogCard} space-y-3`} onSubmit={e => { e.preventDefault(); void act({ action:'submit', idea, source, alias }) }}>
          <h2 className="font-bold">Enviar uma ideia</h2>
          <p>Enviar a ideia e ver a prévia é grátis. A publicação custa {formatOfficialQuestionPrice(data.price)} e só avança após a confirmação do pagamento.</p>
          <label className="space-y-1">A tua curiosidade<textarea className={field} rows={4} minLength={20} maxLength={600} required value={idea} onChange={e => setIdea(e.target.value)} placeholder="Conta-nos uma curiosidade sobre Portugal, sem dados pessoais." /></label>
          <label className="space-y-1">Fonte (opcional)<input className={field} type="url" maxLength={400} value={source} onChange={e => setSource(e.target.value)} placeholder="https://…" /></label>
          <label className="space-y-1">Nome de jogador a publicar (opcional)<input className={field} maxLength={24} value={alias} onChange={e => setAlias(e.target.value)} placeholder="Em branco para publicar sem nome" /></label>
          <button type="submit" className={button} disabled={busy}>Enviar ideia</button>
        </form>}
      <section className="space-y-3" aria-labelledby="official-mine">
        <h2 className="font-bold" id="official-mine">As minhas perguntas</h2>
        {!data.items.length && <p>Ainda não enviaste propostas.</p>}
        {data.items.map(e => <article key={e.id} className={`${styles.catalogCard} space-y-2`}>
          <p><strong>{names[e.status]}</strong></p><p>{e.idea}</p>
          {e.reason && <p>{e.reason}</p>}
          {e.preview && <>
            <img className="h-36 w-full rounded-lg object-cover" src={e.preview.imagePath} alt="" />
            <h3>{e.preview.question}</h3>
            <ol className="list-decimal space-y-1 ps-5">{e.preview.options.map((o,i) => <li key={i}>{o}{i === e.preview?.correctIndex && ' ✓'}</li>)}</ol>
            <p>{e.preview.explanation}</p><p>Autoria: {e.alias || 'Sem nome público'}</p>
          </>}
          {e.status === 'published' && e.responses !== null && <p><strong>{fmt(e.responses)}</strong> respostas · <strong>{e.responses ? Math.round((e.correct ?? 0) * 100 / e.responses) : 0}%</strong> certas</p>}
          {(e.status === 'quoted' || e.status === 'checkout') && (!data.checkoutAvailable ?
            <p>Pagamento ainda indisponível nesta plataforma. Não será feita nenhuma cobrança.</p> :
            e.needsNewRevision ? <p>O pagamento anterior expirou. Estamos a preparar uma nova prévia.</p> :
            confirm === e.id || e.status === 'checkout' ?
            <div className="space-y-2"><p>Pagamento único de {formatOfficialQuestionPrice(e.price)}. A publicação só é feita quando o pagamento for confirmado.</p>
              <button className={button} disabled={busy} onClick={() => void act({ action:'checkout', id:e.id, revision:e.revision, price:e.price })}>{e.status === 'checkout' ? 'Consultar ou retomar pagamento' : 'Continuar para o pagamento'}</button>
              {e.status === 'checkout' ? <button className="ms-3 underline" disabled={busy} onClick={() => void act()}>Atualizar estado</button> :
                <button className="ms-3 underline" disabled={busy} onClick={() => setConfirm('')}>Voltar</button>}</div> :
            <button type="button" className={button} disabled={busy} onClick={() => setConfirm(e.id)}>
              Publicar por {formatOfficialQuestionPrice(e.price)}</button>)}
          {(e.status === 'submitted' || e.status === 'quoted') && <button className="text-left text-sm underline" disabled={busy} onClick={() => void act({ action:'cancel', id:e.id })}>Cancelar proposta</button>}
        </article>)}
      </section>
      <section className="space-y-3" aria-labelledby="official-round">
        <h2 className="font-bold" id="official-round">Ronda da comunidade</h2>
        <p>Grátis. Cada jogador responde uma vez por pergunta. Não altera o ranking nem dá prémios.</p>
        {!data.round.length && <p>Ainda não há perguntas de outros jogadores para jogar.</p>}
        {data.round.map(q => <article className={`${styles.catalogCard} space-y-2`} key={q.id}>
          <img className="h-36 w-full rounded-lg object-cover" src={q.imagePath} alt="" />
          <h3>{q.question}</h3>{q.alias && <p>Por {q.alias}</p>}
          <div className="grid gap-2 sm:grid-cols-2">{q.options.map((option, i) =>
            <button className={button} disabled={busy || !!q.answer} key={i}
              onClick={() => void act({ action:'answer', id:q.id, pick:i })}>{option}{q.answer?.right === i && ' ✓'}</button>)}</div>
          {q.answer && <p role="status">{q.answer.chosen === q.answer.right ? 'Acertaste! ' : 'Não foi desta. '}{q.answer.explanation}{' '}
            <a className="underline" href={q.answer.source} target="_blank" rel="noopener noreferrer">Fonte</a></p>}
        </article>)}
      </section>
    </>}
  </div>
}
