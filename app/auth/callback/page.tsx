'use client'

import React, { useEffect, useState, useRef, Suspense } from 'react'
import { auth } from '@/lib/firebase'
import { getRedirectResult, signInWithRedirect, signInWithPopup, GoogleAuthProvider, type UserCredential } from 'firebase/auth'
import { encryptNativeCredential, validNativeState } from '@/lib/native-auth-handoff'
import { registerUserSession, registerGoogleUserSession } from '@/lib/session-manager'
import { CheckCircle2, Smartphone, ArrowRight, Loader2, AlertCircle } from 'lucide-react'
import { AppBackground } from '@/components/AppBackground'
import { getGoogleAuthProvider, mapAuthErrorMessage, sanitizeRedirectUrl } from '@/lib/auth-helpers'
import { useSearchParams } from 'next/navigation'

function AuthCallbackContent() {
  const searchParams = useSearchParams()
  const targetParam = sanitizeRedirectUrl(searchParams.get('target'), '/jogar')
  const webFlow = searchParams.get('web') === '1'
  const nativeState = searchParams.get('state') || ''
  const publicKey = searchParams.get('key') || ''
  const autoParam = searchParams.get('auto') === 'true'

  const [status, setStatus] = useState<'checking' | 'requesting_token' | 'redirecting' | 'manual_login' | 'error'>('checking')
  const [deepLinkUrl, setDeepLinkUrl] = useState<string | null>(null)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [errorDetails, setErrorDetails] = useState<string | null>(null)
  const [isSigningIn, setIsSigningIn] = useState(false)
  const initializedRef = useRef(false)
  const signingInRef = useRef(false)

  const showError = (err: unknown) => {
    signingInRef.current = false
    setIsSigningIn(false)
    // Do not log OAuth credentials or the encrypted handoff.
    const safe = err as { code?: string; message?: string }
    setErrorDetails(mapAuthErrorMessage({ code: safe?.code, message: safe?.message }))
    setStatus('error')
  }

  const completeGoogleLogin = async (result: UserCredential) => {
    setStatus('requesting_token')
    if (webFlow) {
      // The global AuthProvider deliberately ignores this callback route.
      // Claim the real device session before a full page navigation.
      await registerGoogleUserSession(result)
      window.location.replace(targetParam.startsWith('/jogar') || targetParam.startsWith('/jogo') ? '/jogar' : targetParam)
      return
    }
    if (!validNativeState(nativeState) || !publicKey) throw new Error('Abre o jogo e tenta iniciar sessão novamente.')
    const credential = GoogleAuthProvider.credentialFromResult(result)
    if (!credential?.idToken && !credential?.accessToken) throw new Error('A Google não devolveu a credencial. Tenta novamente.')
    const payload = await encryptNativeCredential(nativeState, publicKey, {
      idToken: credential.idToken || null,
      accessToken: credential.idToken ? null : credential.accessToken || null,
    })
    const deepLink = `acordaportugal://auth-callback?${new URLSearchParams({ type: 'encrypted_google', state: nativeState, payload })}`
    setUserEmail(result.user.email)
    setDeepLinkUrl(deepLink)
    setStatus('redirecting')
    setIsSigningIn(false)
    signingInRef.current = false
    window.location.href = deepLink
  }

  const handleBrowserGoogleLogin = async (automatic = false) => {
    if (signingInRef.current) return
    signingInRef.current = true
    setIsSigningIn(true)
    setErrorDetails(null)
    setStatus('manual_login')
    try {
      if (!webFlow && (!validNativeState(nativeState) || !publicKey)) throw new Error('Abre o jogo e tenta iniciar sessão novamente.')
      // Remove the auto flag BEFORE leaving, so a cancelled/failed Google
      // return cannot automatically start another OAuth redirect.
      const currentUrl = new URL(window.location.href)
      currentUrl.searchParams.delete('auto')
      window.history.replaceState(window.history.state, '', currentUrl.toString())
      if (!automatic) {
        try {
          const result = await signInWithPopup(auth, getGoogleAuthProvider())
          await completeGoogleLogin(result)
          return
        } catch (error) {
          const code = (error as {code?:string})?.code
          if (code !== 'auth/popup-blocked' && code !== 'auth/operation-not-supported-in-this-environment') throw error
        }
      }
      await signInWithRedirect(auth, getGoogleAuthProvider())
    } catch (err) {
      showError(err)
    }
  }

  useEffect(() => {
    if (initializedRef.current) return
    initializedRef.current = true
    const recover = async () => {
      try {
        if (!webFlow && (!validNativeState(nativeState) || !publicKey)) throw new Error('Abre o jogo e tenta iniciar sessão novamente.')
        const result = await getRedirectResult(auth)
        if (result) {
          await completeGoogleLogin(result)
        } else if (autoParam) {
          await handleBrowserGoogleLogin(true)
        } else {
          setStatus('manual_login')
        }
      } catch (err) {
        showError(err)
      }
    }
    void recover()
  }, []) // exactly once per callback page; OAuth return is a fresh document

  return (
    <div className="relative min-h-screen bg-transparent flex flex-col items-center justify-center p-6 text-center text-white">
      <AppBackground />
      <div className="max-w-md w-full bg-slate-900/90 border border-slate-800 rounded-3xl p-8 shadow-2xl backdrop-blur-xl flex flex-col items-center">
        {status === 'redirecting' ? (
          <>
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center text-3xl mb-4 shadow-inner animate-bounce">
              <CheckCircle2 className="w-10 h-10 text-emerald-400" />
            </div>

            <h2 className="text-xl sm:text-2xl font-black text-white tracking-wide mb-2">
              Login Efetuado com Sucesso!
            </h2>

            <p className="text-xs sm:text-sm text-slate-300 mb-6 leading-relaxed">
              {userEmail && <strong className="text-white block mb-1">{userEmail}</strong>}
              A redirecionar de volta para a aplicação Acorda Portugal... Se a app não abrir automaticamente, clica no botão abaixo.
            </p>

            {deepLinkUrl && (
              <a
                href={deepLinkUrl}
                className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-sm uppercase tracking-wider shadow-lg shadow-emerald-500/30 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2 mb-3 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Abrir na App Acorda Portugal</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            )}

            <button
              onClick={async () => {
                if (!auth.currentUser) { window.location.replace('/entrar'); return }
                try {
                  await registerUserSession(auth.currentUser)
                  window.location.replace('/jogar')
                } catch {
                  window.location.replace('/entrar')
                }
              }}
              className="text-xs font-bold text-slate-400 hover:text-white transition-colors mt-2"
            >
              Continuar no Navegador Web →
            </button>
          </>
        ) : status === 'requesting_token' ? (
          <>
            <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center text-3xl mb-4 animate-pulse">
              🇵🇹
            </div>

            <h2 className="text-xl font-black text-white mb-2">A Preparar Sessão...</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              A confirmar a tua identidade e a preparar a sessão segura.
            </p>
          </>
        ) : status === 'error' ? (
          <>
            <div className="w-16 h-16 rounded-2xl bg-red-500/20 text-red-400 border border-red-500/30 flex items-center justify-center text-3xl mb-4">
              ⚠️
            </div>

            <h2 className="text-xl font-black text-white mb-2">Erro na Autenticação</h2>
            <p className="text-xs text-slate-400 mb-6 leading-relaxed">
              {errorDetails || 'Não foi possível transferir a credencial para a aplicação.'}
            </p>

            <button
              type="button"
              onClick={() => void handleBrowserGoogleLogin()}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-sm uppercase tracking-wider shadow-lg hover:scale-[1.02] active:scale-[0.98] transition cursor-pointer"
            >
              Tentar Novamente
            </button>
          </>
        ) : (
          <>
            <div className="w-16 h-16 rounded-2xl bg-primary/20 text-primary border border-primary/30 flex items-center justify-center text-3xl mb-4 shadow-inner">
              🇵🇹
            </div>

            <h2 className="text-xl sm:text-2xl font-black text-white tracking-wide mb-2">
              Iniciar Sessão com Google
            </h2>

            <p className="text-xs sm:text-sm text-slate-400 mb-6 leading-relaxed">
              Escolhe a tua conta Google para entrar no Acorda Portugal.
            </p>

            {errorDetails && (
              <div className="w-full mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2 text-left">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorDetails}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleBrowserGoogleLogin()}
              disabled={isSigningIn || status === 'checking'}
              className="w-full flex items-center justify-center gap-3 rounded-2xl border border-white/15 bg-white/[0.08] py-3.5 px-4 font-display text-sm font-bold uppercase tracking-wider text-foreground hover:bg-white/15 hover:border-white/30 active:scale-[0.98] transition cursor-pointer shadow-md mb-4"
            >
              {isSigningIn || status === 'checking' ? (
                <div className="flex items-center gap-2">
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
                  <span>A autenticar...</span>
                </div>
              ) : (
                <>
                  <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Continuar com o Google</span>
                </>
              )}
            </button>

            <button
              onClick={async () => {
                if (!auth.currentUser) { window.location.replace('/entrar'); return }
                try {
                  await registerUserSession(auth.currentUser)
                  window.location.replace('/jogar')
                } catch {
                  window.location.replace('/entrar')
                }
              }}
              className="text-xs font-bold text-slate-400 hover:text-white transition-colors mt-2"
            >
              Continuar no Navegador Web →
            </button>
          </>
        )}
      </div>
    </div>
  )
}

export default function AuthCallback() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-transparent" />}>
      <AuthCallbackContent />
    </Suspense>
  )
}
