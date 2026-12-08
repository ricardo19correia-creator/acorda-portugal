'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, CheckCircle2, Loader2, LockKeyhole, Mail, Smartphone } from 'lucide-react'
import styles from './closed-test.module.css'

export function Signup() {
  const [email, setEmail] = useState('')
  const [android, setAndroid] = useState(false)
  const [commitment, setCommitment] = useState(false)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const data = new FormData(event.currentTarget)
    try {
      const res = await fetch('/api/teste-fechado', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, android, commitment, consent, website: data.get('website') }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) throw new Error(json.error || 'Não foi possível enviar a inscrição.')
      setSuccess(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível enviar a inscrição. Tenta novamente.')
    } finally { setBusy(false) }
  }

  return (
    <section className={styles.formCard} id="inscricao" aria-labelledby="signup-title">
      <div className={styles.cardTop}>
        <span className={styles.formTag}><span /> RECRUTAMENTO ABERTO</span>
        <Smartphone size={22} aria-hidden="true" />
      </div>
      {success ? (
        <div className={styles.success} role="status" aria-live="polite">
          <div className={styles.successIcon}><CheckCircle2 size={39} /></div>
          <p className={styles.eyebrow}>PRIMEIRO PASSO CONCLUÍDO</p>
          <h2 id="signup-title">Estás na lista!</h2>
          <p>Recebemos o teu pedido. Guarda o email de inscrição: será o que usaremos para te convidar quando o teste estiver disponível.</p>
          <div className={styles.nextBox}><strong>O que acontece agora?</strong><p>Aguarda o convite oficial. Depois, aceita participar através da Google Play e mantém-te no teste durante, pelo menos, 14 dias. A inscrição por si só ainda não te torna testador oficial.</p></div>
          <Link className={styles.submit} href="/jogar">Conhecer o jogo <ArrowRight size={19} /></Link>
        </div>
      ) : (
        <>
          <h2 id="signup-title">Entra na equipa.</h2>
          <p className={styles.formIntro}>Deixa o email da conta Google que utilizas na Play Store do teu Android.</p>
          <form onSubmit={submit} className={styles.form}>
            <label htmlFor="tester-email" className={styles.inputLabel}>Email da tua conta Google</label>
            <div className={styles.inputWrap}><Mail size={18} aria-hidden="true" /><input name="email" id="tester-email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} placeholder="exemplo@gmail.com" /></div>
            <div className={styles.honeypot} aria-hidden="true"><label htmlFor="website">Website</label><input id="website" name="website" tabIndex={-1} autoComplete="off" /></div>
            <div className={styles.checks}>
              <label className={styles.check}><input type="checkbox" required checked={android} onChange={e => setAndroid(e.target.checked)} /><span className={styles.checkMark}><Check size={14} /></span><span>Tenho um dispositivo <strong>Android</strong> com Google Play.</span></label>
              <label className={styles.check}><input type="checkbox" required checked={commitment} onChange={e => setCommitment(e.target.checked)} /><span className={styles.checkMark}><Check size={14} /></span><span>Comprometo-me a experimentar o jogo e a permanecer no teste durante <strong>14 dias consecutivos.</strong></span></label>
              <label className={styles.check}><input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)} /><span className={styles.checkMark}><Check size={14} /></span><span>Autorizo o contacto e a utilização do meu email para gerir o teste na Google Play, conforme a <Link href="/privacidade" target="_blank" rel="noopener noreferrer">política de privacidade</Link>.</span></label>
            </div>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button type="submit" className={styles.submit} disabled={busy}>{busy ? <><Loader2 className={styles.spinner} size={19} /> A inscrever…</> : <>Quero ser testador <ArrowRight size={20} aria-hidden="true" /></>}</button>
            <div className={styles.secure}><LockKeyhole size={13} aria-hidden="true" /> Email privado. Sem pagamentos. Sem spam.</div>
          </form>
        </>
      )}
    </section>
  )
}
