'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { auth } from '@/lib/firebase'
import { onIdTokenChanged, signInWithEmailAndPassword, sendEmailVerification, type User as FirebaseUser } from 'firebase/auth'
import { withExclusiveLogin } from '@/lib/session-manager'
import { requestPasswordRecovery, PASSWORD_RECOVERY_MESSAGE } from '@/lib/password-recovery'
import { AdminSidebar, type AdminModuleId, ADMIN_NAV_ITEMS } from '@/components/admin/AdminSidebar'
import { AdminHeader } from '@/components/admin/AdminHeader'
import type { AdminUserRecord } from '@/lib/admin-auth'

// 18 Views dos Módulos
import { DashboardView } from '@/components/admin/views/DashboardView'
import { IdentityAuditView } from '@/components/admin/views/IdentityAuditView'
import { JogadoresView } from '@/components/admin/views/JogadoresView'
import { ComunidadeView } from '@/components/admin/views/ComunidadeView'
import { ClosedTestView } from '@/components/admin/views/ClosedTestView'
import { FeedbackView } from '@/components/admin/views/FeedbackView'
import { MultiplayerView } from '@/components/admin/views/MultiplayerView'
import { PerguntasView } from '@/components/admin/views/PerguntasView'
import { RankingsView } from '@/components/admin/views/RankingsView'
import { DistritosView } from '@/components/admin/views/DistritosView'
import { MissoesView } from '@/components/admin/views/MissoesView'
import { EventosView } from '@/components/admin/views/EventosView'
import { ConquistasView } from '@/components/admin/views/ConquistasView'
import { EconomiaView } from '@/components/admin/views/EconomiaView'
import { MonetizacaoView } from '@/components/admin/views/MonetizacaoView'
import { EstatisticasView } from '@/components/admin/views/EstatisticasView'
import { AlertasView } from '@/components/admin/views/AlertasView'
import { SegurancaView } from '@/components/admin/views/SegurancaView'
import { AuditoriaView } from '@/components/admin/views/AuditoriaView'
import { ConfiguracaoView } from '@/components/admin/views/ConfiguracaoView'
import { EmergenciaView } from '@/components/admin/views/EmergenciaView'

import { Lock, RefreshCw, Mail, KeyRound } from 'lucide-react'
import { GlobalBackButton } from '@/components/navigation/GlobalBackButton'

export default function CentroDeControloPage() {
  const router = useRouter()
  const [user, setUser] = useState<FirebaseUser | null>(null)
  const [authResolved, setAuthResolved] = useState(false)
  const authGeneration = useRef(0)
  useEffect(() => onIdTokenChanged(auth, current => {
    setUser(current)
    setAuthResolved(true)
  }), [])

  const [isMounted, setIsMounted] = useState(false)
  const [activeModule, setActiveModule] = useState<AdminModuleId>('dashboard')
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true)

  // Estado de Autorização do Servidor
  const [adminUser, setAdminUser] = useState<AdminUserRecord | null>(null)
  const [founderBalanceStatus,setFounderBalanceStatus]=useState<{uid:string;message:string;error:boolean}|null>(null)
  const [founderBalanceRetry,setFounderBalanceRetry]=useState(0)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true)
  const [authError, setAuthError] = useState<string | null>(null)
  const [authStatusCode, setAuthStatusCode] = useState(401)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)
  const [loginError, setLoginError] = useState<string | null>(null)
  const [loginNotice, setLoginNotice] = useState<string | null>(null)
  const [authAttempt, setAuthAttempt] = useState(0)

  async function loginOwner(e: React.FormEvent) {
    e.preventDefault()
    if (loginBusy) return
    setLoginBusy(true)
    setLoginError(null)
    setLoginNotice(null)
    try {
      await withExclusiveLogin(() => signInWithEmailAndPassword(auth, email.trim(), password))
      setPassword('')
      setAuthAttempt(n => n + 1)
    } catch (error) {
      const code = (error as { code?: string })?.code
      setLoginError(code === 'auth/too-many-requests' ? 'Demasiadas tentativas. Tenta mais tarde.' :
        code === 'auth/network-request-failed' ? 'Sem ligação. Verifica a internet.' :
        'Não foi possível iniciar sessão. Confirma os dados ou recupera a palavra-passe.')
    } finally { setLoginBusy(false) }
  }

  async function recoverOwnerPassword() {
    if (loginBusy) return
    setLoginError(null)
    setLoginNotice(null)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setLoginError('Introduz o email para recuperar a palavra-passe.')
      return
    }
    setLoginBusy(true)
    try {
      await requestPasswordRecovery(auth, email)
      setLoginNotice(PASSWORD_RECOVERY_MESSAGE)
    } catch { setLoginError('Não foi possível enviar a ligação. Tenta novamente mais tarde.') }
    finally { setLoginBusy(false) }
  }

  async function confirmOwnerEmail() {
    if (loginBusy || !auth.currentUser?.email) return
    setLoginBusy(true)
    setLoginError(null)
    setLoginNotice(null)
    try {
      await sendEmailVerification(auth.currentUser)
      setLoginNotice('Enviámos uma ligação para confirmares o teu email. Depois de a abrires, volta e confirma a validação.')
    } catch { setLoginError('Não foi possível enviar a confirmação. Tenta mais tarde.') }
    finally { setLoginBusy(false) }
  }

  // Dados Globais do Dashboard
  const [dashboardData, setDashboardData] = useState<any>(null)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [dashboardError, setDashboardError] = useState<string|null>(null)

  useEffect(() => {
    setIsMounted(true)
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search)
        const tab = params.get('tab') || params.get('module')
        if (tab && ADMIN_NAV_ITEMS.some((n) => n.id === tab)) {
          setActiveModule(tab as AdminModuleId)
        }
      }
    } catch {}
  }, [])

  // Obter Token de Autenticação Atual
  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    const currentUser = auth.currentUser
    if (!currentUser || currentUser.uid !== user?.uid || currentUser.isAnonymous) return null
    try {
      return await currentUser.getIdToken(forceRefresh)
    } catch {
      return null
    }
  }, [user])

  // Bind every result to the current Firebase account. Ignore stale responses after account switching.
  const verifyServerAuth = useCallback(async () => {
    const generation = ++authGeneration.current
    const uid = user?.uid
    const isCurrent = () => generation === authGeneration.current && (auth.currentUser?.uid || undefined) === uid
    setAdminUser(null)
    setDashboardData(null)
    setIsCheckingAuth(true)
    setAuthError(null)
    setAuthStatusCode(401)
    if (!user || user.isAnonymous) {
      setIsCheckingAuth(false)
      setAuthError('Sala privada do proprietário. Inicia sessão com email e palavra-passe.')
      return
    }
    try {
      const missingIdentity = !user.email || !user.emailVerified
      if (missingIdentity) {
        try { await user.reload() } catch { /* authoritative server verification still runs */ }
        if (!isCurrent()) return
      }
      const token = await getIdToken(missingIdentity)
      if (!isCurrent()) return
      if (!token) throw new Error('Não foi possível obter uma sessão válida.')
      const request = async (idToken: string) => {
        const res = await fetch('/api/admin/auth', {
          headers: { Authorization: `Bearer ${idToken}` }, cache: 'no-store',
          signal: AbortSignal.timeout(15000),
        })
        return { res, data: await res.json().catch(() => ({})) }
      }
      let result = await request(token)
      if (!isCurrent()) return
      if (result.res.status === 401 || (result.res.status === 403 && !missingIdentity)) {
        const renewed = await getIdToken(true)
        if (!isCurrent()) return
        if (renewed) result = await request(renewed)
      }
      if (!isCurrent()) return
      setAuthStatusCode(result.res.status)
      if (result.res.ok && result.data.authorized === true && result.data.uid === uid && result.data.adminUser?.uid === uid && result.data.adminUser?.role === 'owner') {
        setAdminUser(result.data.adminUser)
      } else {
        setAuthError(result.res.status === 403 && !user.email ? 'Inicia sessão com o email e a palavra-passe da conta proprietária.' : result.data.error || 'Não foi possível validar esta conta como proprietária.')
      }
    } catch (e: any) {
      if (!isCurrent()) return
      setAuthStatusCode(503)
      setAuthError(e?.name === 'TimeoutError' ? 'A verificação excedeu o tempo limite. Tenta novamente.' : 'Não foi possível validar a sessão. Tenta novamente.')
    } finally {
      if (isCurrent()) setIsCheckingAuth(false)
    }
  }, [getIdToken, user])

  // Carregar Dados do Dashboard
  const refreshDashboardData = useCallback(async () => {
    const token = await getIdToken()
    if (!token) return

    setIsRefreshing(true)
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (res.status===401||res.status===403) {setAdminUser(null);setAuthError('Sessão administrativa expirada.');setDashboardData(null);return}
      if (!res.ok||!json.success) throw new Error(json.error||'Erro na atualização.')
      setDashboardData(json.data);setDashboardError(null)
    } catch (e) {
      setDashboardError(e instanceof Error?e.message:'Falha ao carregar dados.')
    } finally {
      setIsRefreshing(false)
    }
  }, [getIdToken])

  useEffect(() => {
    if (authResolved) {
      void verifyServerAuth()
    }
    return () => { authGeneration.current++ }
  }, [authResolved, verifyServerAuth, authAttempt])

  useEffect(() => {
    if (adminUser) {
      refreshDashboardData()
      const timer=window.setInterval(()=>{if(!document.hidden)void refreshDashboardData()},15000)
      return ()=>window.clearInterval(timer)
    }
  }, [adminUser, refreshDashboardData])

  useEffect(()=>{
    if(!adminUser||adminUser.role!=='owner'||adminUser.uid!==user?.uid)return
    const uid=adminUser.uid,controller=new AbortController()
    void (async()=>{
      try{
        const token=await getIdToken()
        if(!token||controller.signal.aborted||auth.currentUser?.uid!==uid)return
        const res=await fetch('/api/admin/players',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'restore_founder_balance',targetUid:uid}),signal:controller.signal,cache:'no-store'})
        const result=await res.json()
        if(!res.ok||!result.success)throw new Error(result.error||'Não foi possível repor o saldo.')
        if(!controller.signal.aborted&&auth.currentUser?.uid===uid)setFounderBalanceStatus({uid,message:result.message,error:false})
      }catch(e){
        if(!controller.signal.aborted&&auth.currentUser?.uid===uid)setFounderBalanceStatus({uid,message:e instanceof Error?e.message:'Falha na reposição.',error:true})
      }
    })()
    return()=>controller.abort()
  },[adminUser,user?.uid,getIdToken,founderBalanceRetry])

  if (!isMounted || !authResolved || isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="h-8 w-8 animate-spin text-emerald-400" />
          <span className="font-display text-xs font-black uppercase tracking-widest text-slate-400">
            A autenticar Centro de Controlo Máximo...
          </span>
        </div>
      </div>
    )
  }

  // Dedicated owner login. All dashboard APIs still require server-verified ownership.
  if (!adminUser || adminUser.uid !== user?.uid || authError) {
    const canVerifyEmail = !!user?.email && !user.emailVerified && !user.isAnonymous
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4 text-white">
        <section className="w-full max-w-md rounded-3xl border border-emerald-500/25 bg-slate-900 p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            <Lock className="h-8 w-8" />
          </div>
          <div className="text-center space-y-2">
            <p className="text-[11px] font-black uppercase tracking-widest text-emerald-400">Acesso privado · Proprietário</p>
            <h1 className="font-display text-2xl font-black uppercase">Centro de Comando</h1>
            <p className="text-sm text-slate-400">Inicia sessão com o teu email e palavra-passe.</p>
          </div>
          {(loginError || (authStatusCode !== 401 && authError)) && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{loginError || authError}</p>}
          {loginNotice && <p role="status" className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-300">{loginNotice}</p>}
          <form onSubmit={loginOwner} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="owner-email" className="flex items-center gap-2 text-sm font-bold text-slate-300"><Mail size={16}/> Email</label>
              <input id="owner-email" type="email" autoComplete="username" inputMode="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="O teu email" className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-base outline-none focus:border-emerald-400" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="owner-password" className="flex items-center gap-2 text-sm font-bold text-slate-300"><KeyRound size={16}/> Palavra-passe</label>
              <input id="owner-password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="A tua palavra-passe" className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-base outline-none focus:border-emerald-400" />
            </div>
            <button type="submit" disabled={loginBusy} className="w-full rounded-xl bg-emerald-400 py-3.5 font-black text-slate-950 disabled:opacity-60">{loginBusy ? 'A processar…' : 'Entrar no Centro de Comando'}</button>
            <button type="button" disabled={loginBusy} onClick={recoverOwnerPassword} className="w-full text-center text-sm font-semibold text-emerald-300 disabled:opacity-60">Recuperar palavra-passe</button>
          </form>
          {canVerifyEmail && <div className="space-y-2 rounded-xl border border-slate-700 p-3">
            <p className="text-sm text-slate-300">Se esta é a tua conta proprietária, confirma o email antes de entrar.</p>
            <button type="button" disabled={loginBusy} onClick={confirmOwnerEmail} className="w-full rounded-lg bg-slate-800 p-2 text-sm font-semibold">Enviar confirmação de email</button>
            <button type="button" disabled={loginBusy} onClick={async () => { setLoginError(null); await verifyServerAuth() }} className="w-full rounded-lg bg-slate-800 p-2 text-sm font-semibold">Já confirmei o email</button>
          </div>}
          {authStatusCode === 503 && <button type="button" onClick={() => verifyServerAuth()} className="w-full text-sm text-slate-300">Repetir verificação do servidor</button>}
          <GlobalBackButton showAlways fallbackUrl="/" variant="standalone" className="w-full py-3 justify-center" />
        </section>
      </div>
    )
  }

  const currentNav = ADMIN_NAV_ITEMS.find((n) => n.id === activeModule)

  return (
    <div className="flex min-h-screen bg-[#070e14] text-zinc-100 antialiased font-sans" style={{backgroundImage:"radial-gradient(ellipse at 70% 0%, #163b32 0%, transparent 42%), linear-gradient(135deg,#070e14,#0b1720)"}}>
      {/* Barra Lateral com os 17 Módulos */}
      <AdminSidebar
        activeModule={activeModule}
        onSelectModule={(id)=>{setActiveModule(id);if(window.innerWidth<768)setIsSidebarCollapsed(true)}}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        onExitAdmin={() => router.push('/')}
      />

      {/* Conteúdo Principal */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Barra Superior do Cockpit */}
        <AdminHeader
          adminUser={adminUser}
          onToggleSidebar={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          onRefreshData={refreshDashboardData}
          isRefreshing={isRefreshing}
          isEmergencyActive={dashboardData?.settings?.maintenanceMode || false}
          activeModuleName={currentNav?.label || 'Centro de Controlo'}
        />

        {/* Ecrã Ativo */}
        <main className="flex-1 p-3 sm:p-6 lg:p-8 overflow-y-auto max-w-7xl w-full mx-auto">
          {activeModule==='dashboard'&&founderBalanceStatus?.uid===adminUser.uid&&<div role="status" className="mb-4 rounded-xl border border-amber-400/30 bg-amber-950/30 p-3 text-sm text-amber-100">
            <strong>Saldo do perfil de jogador: </strong>{founderBalanceStatus.message}
            {founderBalanceStatus.error&&<button type="button" className="ml-2 underline" onClick={()=>setFounderBalanceRetry(n=>n+1)}>Repetir reposição</button>}
          </div>}
          {activeModule === 'dashboard' && (
            <DashboardView
              data={dashboardData}
              onNavigateToModule={(mod: string) => setActiveModule(mod as AdminModuleId)}
              error={dashboardError} isRefreshing={isRefreshing} onRefresh={refreshDashboardData}
            />
          )}

          {activeModule === 'jogadores' && <JogadoresView getIdToken={getIdToken} />}
          {activeModule === 'identidades' && <IdentityAuditView getIdToken={getIdToken} />}

          {activeModule === 'teste-fechado' && <ClosedTestView getIdToken={getIdToken} />}

          {activeModule === 'feedback' && (
            <FeedbackView getIdToken={getIdToken} adminUser={adminUser} />
          )}

          {activeModule === 'comunidade' && (
            <ComunidadeView getIdToken={getIdToken} adminUser={adminUser} />
          )}

          {activeModule === 'multiplayer' && <MultiplayerView getIdToken={getIdToken} />}

          {activeModule === 'perguntas' && <PerguntasView getIdToken={getIdToken} />}

          {activeModule === 'rankings' && <RankingsView getIdToken={getIdToken} />}

          {activeModule === 'distritos' && <DashboardView mode="distritos" data={dashboardData} error={dashboardError} onNavigateToModule={m=>setActiveModule(m as AdminModuleId)} onRefresh={refreshDashboardData} isRefreshing={isRefreshing}/>}

          {activeModule === 'missoes' && <MissoesView />}

          {activeModule === 'eventos' && <EventosView />}

          {activeModule === 'conquistas' && <ConquistasView />}

          {activeModule === 'economia' && <EconomiaView getIdToken={getIdToken} />}

          {activeModule === 'monetizacao' && <MonetizacaoView getIdToken={getIdToken} />}

          {activeModule === 'estatisticas' && <DashboardView mode="estatisticas" data={dashboardData} error={dashboardError} onNavigateToModule={m=>setActiveModule(m as AdminModuleId)} onRefresh={refreshDashboardData} isRefreshing={isRefreshing}/>}

          {activeModule === 'alertas' && <DashboardView mode="alertas" data={dashboardData} error={dashboardError} onNavigateToModule={m=>setActiveModule(m as AdminModuleId)} onRefresh={refreshDashboardData} isRefreshing={isRefreshing}/>}

          {activeModule === 'seguranca' && <SegurancaView adminUser={adminUser} />}

          {activeModule === 'auditoria' && <AuditoriaView getIdToken={getIdToken} />}

          {activeModule === 'configuracao' && <ConfiguracaoView getIdToken={getIdToken} />}

          {activeModule === 'emergencia' && <EmergenciaView getIdToken={getIdToken} />}
        </main>
      </div>
    </div>
  )
}
