'use client'

import { parseUsername } from '@/lib/username-policy'
import { requestUsername, UsernameRequestError } from '@/lib/username-client'
import { withExclusiveLogin } from '@/lib/session-manager'

import { Suspense, useState, useEffect, type ReactNode, type InputHTMLAttributes } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth'
import { ArrowRight, User, LockKeyhole, Mail, MapPin, CheckCircle2, AlertCircle, ShieldCheck, Loader2, Gift, Building2, Eye, EyeOff, ChevronDown } from 'lucide-react'
import { auth } from '@/lib/firebase'
import { requestPasswordRecovery, PASSWORD_RECOVERY_MESSAGE, sendRegistrationVerification } from '@/lib/password-recovery'
import { useAuth } from '@/components/auth-provider'
import { GlobalBackButton } from '@/components/navigation/GlobalBackButton'
import GoogleAuthButton from '@/components/google-auth-button'
import {
  useCheckRedirectLogin,
  getPostLoginRedirectTarget,
  sanitizeRedirectUrl,
  mapAuthErrorMessage,
  createNewUserDocument,
} from '@/lib/auth'
import { PORTUGAL_DISTRICTS, getDistrictCities, isValidCityForDistrict } from '@/data/districts'
import { ArenaAccessArt } from '@/components/auth-wall-modal'
import styles from '@/components/auth-premium.module.css'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function Field({label,icon,id,help,children,...props}:InputHTMLAttributes<HTMLInputElement>&{label:string;icon:ReactNode;id:string;help?:ReactNode;children?:ReactNode}) {
  return <div className={styles.field}><div className={styles.labelRow}><label htmlFor={id}>{label}</label>{help}</div><div className={styles.inputWrap}>{icon}<input id={id} {...props}/>{children}</div></div>
}
function PasswordField({label,id,help,...props}:InputHTMLAttributes<HTMLInputElement>&{label:string;id:string;help?:ReactNode}) {
  const [visible,setVisible]=useState(false)
  return <Field label={label} id={id} help={help} icon={<LockKeyhole size={18}/>} {...props} type={visible?'text':'password'}><button className={styles.reveal} type="button" aria-label={visible?'Ocultar palavra-passe':'Mostrar palavra-passe'} aria-pressed={visible} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button></Field>
}
function FormSubmit({loading,children,loadingText}:{loading:boolean;children:ReactNode;loadingText:string}) {
  return <button type="submit" className={styles.primary} disabled={loading}>{loading?<><Loader2 size={18} className={styles.spin}/>{loadingText}</>:<>{children}<ArrowRight size={19}/></>}</button>
}

export function EntrarPageContent({ defaultMode = 'login' }: { defaultMode?: 'login' | 'register' | 'reset' }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const redirectTarget = sanitizeRedirectUrl(searchParams.get('redirect'), '/jogar')
  const { user, profile, authResolved, needsDistrictSelection } = useAuth()
  const initialMode =
    searchParams.get('mode') === 'register'
      ? 'register'
      : searchParams.get('mode') === 'reset'
      ? 'reset'
      : defaultMode
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>(initialMode)

  // Form fields
  const [name, setName] = useState('')
  const [district, setDistrict] = useState<string>('')
  const [city, setCity] = useState<string>('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // State
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(searchParams.get('auth') === 'android' ? 'Não foi possível concluir o início de sessão na app. Tenta novamente.' : searchParams.get('session') === 'changed' ? 'Não foi possível confirmar a sessão deste dispositivo. Inicia sessão novamente.' : null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [verificationResult, setVerificationResult] = useState<'sent' | 'failed' | null>(null)

  // Hook que processa retorno do redirecionamento do Google de forma resiliente
  useCheckRedirectLogin(redirectTarget, (err) => setError(err))

  // Redirecionar apenas quando o utilizador estiver autenticado E já tiver distrito confirmado
  useEffect(() => {
    // Do not unmount the email registration form before its Firestore transaction commits.
    if (mode === 'register' && (loading || error || verificationResult)) return
    if (authResolved && user && profile) {
      const destination = needsDistrictSelection ? '/jogar' : getPostLoginRedirectTarget(redirectTarget)
      router.push(destination)
    }
  }, [user, profile, authResolved, needsDistrictSelection, redirectTarget, router, mode, loading, error, verificationResult])

  // Email / Password Login
  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccessMessage(null)

    const cleanEmail = typeof email === 'string' ? email.trim() : ''
    const cleanPassword = typeof password === 'string' ? password : ''

    if (!cleanEmail || !cleanPassword) {
      setError('Por favor, preenche todos os campos.')
      return
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Por favor, introduz um endereço de email válido.')
      return
    }

    if (!auth) {
      setError('Serviço de autenticação temporariamente indisponível.')
      return
    }

    setLoading(true)
    try {
      await withExclusiveLogin(() => signInWithEmailAndPassword(auth, cleanEmail, cleanPassword))
      // O useEffect acima irá verificar se precisa de onboarding ou redirecionar
    } catch (err: any) {
      setError(mapAuthErrorMessage(err))
      setLoading(false)
    }
  }

  // Create Account
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccessMessage(null)

    let cleanName: string
    try { cleanName = parseUsername(name).name } catch (error) {
      setError(error instanceof Error ? error.message : 'Escolhe um nome de utilizador válido.')
      return
    }
    const cleanEmail = typeof email === 'string' ? email.trim() : ''
    const cleanPassword = typeof password === 'string' ? password : ''
    const cleanConfirmPassword = typeof confirmPassword === 'string' ? confirmPassword : ''
    const cleanDistrict = typeof district === 'string' ? district.trim() : ''
    const cleanCity = typeof city === 'string' ? city.trim() : ''

    if (!cleanName) {
      setError('Por favor, escolhe um nome ou nickname.')
      return
    }
    if (!cleanDistrict) {
      setError('Por favor, escolhe obrigatoriamente o teu Distrito de representação.')
      return
    }
    if (!cleanCity) {
      setError('Por favor, escolhe obrigatoriamente a tua Cidade de representação.')
      return
    }
    if (!isValidCityForDistrict(cleanDistrict, cleanCity)) {
      setError('A cidade selecionada não pertence ao distrito escolhido.')
      return
    }
    if (!cleanEmail || !cleanPassword) {
      setError('Por favor, preenche o email e a palavra-passe.')
      return
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Por favor, introduz um endereço de email válido.')
      return
    }
    if (cleanPassword.length < 6) {
      setError('A palavra-passe deve conter pelo menos 6 caracteres.')
      return
    }
    if (cleanPassword !== cleanConfirmPassword) {
      setError('As palavras-passe não coincidem.')
      return
    }

    if (!auth) {
      setError('Serviço de autenticação temporariamente indisponível.')
      return
    }

    setLoading(true)
    try {
      let sent = false
      await withExclusiveLogin(async () => {
        const credential = await createUserWithEmailAndPassword(auth, cleanEmail, cleanPassword)
        sent = await sendRegistrationVerification(auth, credential.user)
        await updateProfile(credential.user, { displayName: cleanName })
        return credential
      })
      const registeredUser = auth.currentUser
      if (!registeredUser) throw new Error('Não foi possível confirmar a nova conta.')
      // Territory remains independent of the chosen name. If a simultaneous signup
      // grabbed the name, continue into the first-name dialog without recreating Auth.
      await createNewUserDocument(registeredUser, cleanDistrict, cleanCity, cleanName)
      try {
        await requestUsername(registeredUser,{name:cleanName,initial:true})
      } catch (error) {
        if (!(error instanceof UsernameRequestError && error.reason === 'inactive')) {
          router.replace(error instanceof UsernameRequestError && error.reason === 'taken' ? '/jogar?nome=ocupado' : '/jogar')
          setLoading(false)
          return
        }
      }
      setVerificationResult(sent ? 'sent' : 'failed')
      setLoading(false)
    } catch (err: any) {
      setError(mapAuthErrorMessage(err))
      setLoading(false)
    }
  }

  // Reset Password
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccessMessage(null)

    const cleanEmail = typeof email === 'string' ? email.trim() : ''

    if (!cleanEmail) {
      setError('Insere o teu email para recuperar a palavra-passe.')
      return
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Por favor, introduz um endereço de email válido.')
      return
    }

    if (!auth) {
      setError('Serviço de autenticação temporariamente indisponível.')
      return
    }

    setLoading(true)
    try {
      await requestPasswordRecovery(auth, cleanEmail)
      setSuccessMessage(PASSWORD_RECOVERY_MESSAGE)
      setLoading(false)
    } catch (err: any) {
      setError(mapAuthErrorMessage(err))
      setLoading(false)
    }
  }

  const changeMode=(next:'login'|'register'|'reset')=>{
    if(loading || verificationResult)return
    setMode(next)
    setError(null)
    setSuccessMessage(null)
  }

  return (
    <main className={styles.screen} data-auth-screen="premium-v1" data-mode={mode}>
      <header className={styles.pageHeader}>
        <GlobalBackButton showAlways fallbackUrl="/" variant="inline" className={styles.pageBack}/>
        <span className={styles.headerLabel}><ShieldCheck size={15}/> PORTAL DE JOGADOR</span>
      </header>
      <div className={styles.loginShell}>
        <ArenaAccessArt/>
        <section className={styles.formPanel} aria-labelledby="auth-title">
          <div className={styles.kicker}><ShieldCheck size={14}/> IDENTIDADE DIGITAL <span>{mode==='login'?'01':mode==='register'?'02':'03'}</span></div>
          <div className={styles.formHeading}>
            <h1 id="auth-title">{mode==='login'?'Bem-vindo de volta.':mode==='register'?'Cria o teu legado.':'Recupera o acesso.'}</h1>
            <p>{mode==='login'?'Inicia sessão para voltares à arena.':mode==='register'?'Cria a tua conta e representa Portugal.':'Introduz o email associado à tua conta.'}</p>
          </div>
          {verificationResult&&<div className={styles.form}>
            <div className={verificationResult==='sent'?styles.success:styles.alert} role="status"><Mail size={18}/><span>{verificationResult==='sent'?'Conta criada! O Firebase aceitou o envio do email de confirmação. Verifica a caixa de entrada e o spam.':'Conta criada, mas não foi possível confirmar o envio do email. Podes tentar novamente.'}</span></div>
            <button type="button" className={styles.primary} onClick={()=>router.push(getPostLoginRedirectTarget(redirectTarget))}>Continuar para o jogo <ArrowRight size={19}/></button>
            <button type="button" className={styles.backLink} disabled={loading} onClick={async()=>{const current=auth.currentUser;if(!current)return;setLoading(true);try{const sent=await sendRegistrationVerification(auth,current);setVerificationResult(sent?'sent':'failed')}finally{setLoading(false)}}}>{loading?'A enviar…':'Reenviar email de confirmação'}</button>
          </div>}
          {!verificationResult&&mode!=='reset'&&<>
            <div className={styles.tabs} role="group" aria-label="Tipo de acesso">
              <button type="button" aria-pressed={mode==='login'} disabled={loading} onClick={()=>changeMode('login')}>Iniciar sessão</button>
              <button type="button" aria-pressed={mode==='register'} disabled={loading} onClick={()=>changeMode('register')}>Criar conta</button>
            </div>
            {mode==='register'&&<div className={styles.reward}><Gift size={19}/><span><b>OFERTA DE ENTRADA</b><small>50 moedas + avatar oficial</small></span></div>}
            <GoogleAuthButton text={mode==='register'?'Criar conta com Google':'Continuar com Google'} redirectTarget={redirectTarget} onError={setError} className={styles.google}/>
            <div className={styles.divider}><span>ou com email</span></div>
          </>}
          {error&&<div className={styles.alert} role="alert"><AlertCircle size={18}/><span>{error}</span></div>}
          {successMessage&&<div className={styles.success} role="status"><CheckCircle2 size={18}/><span>{successMessage}</span></div>}
          {mode==='login'&&<form className={styles.form} onSubmit={handleEmailLogin}>
            <Field label="Email" id="login-email" icon={<Mail size={18}/>} type="email" autoComplete="email" inputMode="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="teu.email@exemplo.pt"/>
            <PasswordField label="Palavra-passe" id="login-password" help={<button className={styles.textButton} type="button" disabled={loading} onClick={()=>changeMode('reset')}>Esqueceste-te?</button>} autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="A tua palavra-passe"/>
            <FormSubmit loading={loading} loadingText="A autenticar…">Entrar no jogo</FormSubmit>
          </form>}
          {!verificationResult&&mode==='register'&&<form className={styles.form} onSubmit={handleRegister}>
            <div className={styles.formSection}><span>01</span> PERFIL DE JOGADOR</div>
            <Field label="Nome de utilizador" id="register-name" maxLength={24} icon={<User size={18}/>} type="text" autoComplete="nickname" required value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Viriato_PT"/>
            <div className={styles.twoFields}>
              <div className={styles.field}><label htmlFor="register-district">Distrito / arquipélago <span>*</span></label><div className={styles.inputWrap}><MapPin size={18}/><select id="register-district" required value={district} onChange={e=>{const next=e.target.value;setDistrict(next);setCity(getDistrictCities(next)[0]||next)}}><option value="" disabled>Escolher distrito</option>{PORTUGAL_DISTRICTS.map(d=><option key={d} value={d}>{d}</option>)}</select><ChevronDown size={16} className={styles.chevron}/></div></div>
              <div className={styles.field}><label htmlFor="register-city">Cidade / município <span>*</span></label><div className={styles.inputWrap}><Building2 size={18}/><select id="register-city" required disabled={!district} value={city} onChange={e=>setCity(e.target.value)}><option value="" disabled>{district?'Escolher município':'Escolhe o distrito'}</option>{district&&getDistrictCities(district).map(c=><option key={c} value={c}>{c}</option>)}</select><ChevronDown size={16} className={styles.chevron}/></div></div>
            </div>
            <p className={styles.territoryNote}><MapPin size={16}/> O distrito e município ficam permanentemente associados à tua conta para os rankings e desafios territoriais.</p>
            <div className={styles.formSection}><span>02</span> CREDENCIAIS DE ACESSO</div>
            <Field label="Email" id="register-email" icon={<Mail size={18}/>} type="email" autoComplete="email" inputMode="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="teu.email@exemplo.pt"/>
            <PasswordField label="Palavra-passe" id="register-password" autoComplete="new-password" minLength={6} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Mínimo 6 caracteres"/>
            <PasswordField label="Confirmar palavra-passe" id="register-confirm" autoComplete="new-password" minLength={6} required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Repete a palavra-passe"/>
            <p className={styles.territoryNote}><Mail size={16}/> Receberás um email de confirmação. Podes jogar imediatamente e confirmar ou reenviar o email nas definições do perfil.</p>
            <FormSubmit loading={loading} loadingText="A criar conta…">Criar conta e começar</FormSubmit>
          </form>}
          {mode==='reset'&&<form className={styles.form} onSubmit={handleResetPassword}>
            <Field label="Email da conta" id="reset-email" icon={<Mail size={18}/>} type="email" inputMode="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="teu.email@exemplo.pt"/>
            <FormSubmit loading={loading} loadingText="A enviar…">Enviar email de recuperação</FormSubmit>
            <button type="button" disabled={loading} className={styles.backLink} onClick={()=>changeMode('login')}>Voltar a iniciar sessão</button>
          </form>}
          {mode==='login'&&<Link href="/admin/controlo" className={styles.backLink}>Acesso privado · Centro de Comando</Link>}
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
