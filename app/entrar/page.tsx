'use client'

import { Suspense, useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertCircle, ShieldCheck, Loader2 } from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { GlobalBackButton } from '@/components/navigation/GlobalBackButton'
import GoogleAuthButton from '@/components/google-auth-button'
import { getPostLoginRedirectTarget, sanitizeRedirectUrl } from '@/lib/auth'
import { ArenaAccessArt } from '@/components/auth-wall-modal'
import styles from '@/components/auth-premium.module.css'

export function EntrarPageContent({ defaultMode = 'login' }: { defaultMode?: 'login' | 'register' | 'reset' }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirectTarget = sanitizeRedirectUrl(searchParams.get('redirect'), '/jogar')
  const { user, authResolved } = useAuth()
  const [error, setError] = useState<string | null>(searchParams.get('session') === 'changed' ? 'A sessão anterior terminou. Escolhe novamente a tua conta Google para entrares neste dispositivo.' : null)
  useEffect(() => {
    if (authResolved && user) router.replace(getPostLoginRedirectTarget(redirectTarget))
  }, [user, authResolved, redirectTarget, router])
  return (
    <main className={styles.screen} data-auth-screen="premium-v1" data-mode={defaultMode}>
      <header className={styles.pageHeader}>
        <GlobalBackButton showAlways fallbackUrl="/" variant="inline" className={styles.pageBack}/>
        <span className={styles.headerLabel}><ShieldCheck size={15}/> PORTAL DE JOGADOR</span>
      </header>
      <div className={styles.loginShell}>
        <ArenaAccessArt/>
        <section className={styles.formPanel} aria-labelledby="auth-title">
          <div className={styles.kicker}><ShieldCheck size={14}/> IDENTIDADE DIGITAL <span>01</span></div>
          <div className={styles.formHeading}>
            <h1 id="auth-title">O teu desafio começa aqui.</h1>
            <p>Entra ou cria a tua conta com o Google.</p>
          </div>
          {error&&<div className={styles.alert} role="alert"><AlertCircle size={18}/><span>{error}</span></div>}
          <GoogleAuthButton text="Continuar com Google" redirectTarget={redirectTarget} onError={setError} className={styles.google}/>
          <p className={styles.terms}>Se ainda não tens conta, será criada no primeiro acesso. O teu progresso fica associado à tua conta Google.</p>
          <Link href="/admin/controlo" className={styles.backLink}>Acesso privado · Centro de Comando</Link>
          <p className={styles.terms}>Ao continuares, aceitas os <Link href="/termos">Termos e Privacidade</Link> do Acorda Portugal.</p>
        </section>
      </div>
      <footer className={styles.pageFooter}><span>© 2026 Acorda Portugal</span><Link href="/ajuda">Central de ajuda</Link><span>Feito em Portugal <i className={styles.flag}/></span></footer>
    </main>
  )
}

export default function EntrarPage() {
  return <Suspense fallback={<div className={styles.loadingScreen} role="status"><Loader2 size={26} className={styles.spin}/><span>A preparar acesso…</span></div>}><EntrarPageContent/></Suspense>
}
