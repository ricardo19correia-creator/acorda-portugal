'use client'
import { withExclusiveLogin } from '@/lib/session-manager'

import { useEffect, useState } from 'react'
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth'
import { openNativeCredential, finishNativeAuth, hasPendingNativeAuth } from '@/lib/native-auth-handoff'
import { sanitizeRedirectUrl } from '@/lib/auth-helpers'
import { auth } from '@/lib/firebase'
import { useRouter } from 'next/navigation'

const processingStates = new Set<string>()
const completedStates = new Set<string>()

export default function DeepLinkHandler() {
  const router = useRouter()
  const [authError, setAuthError] = useState<string | null>(null)

  useEffect(() => {
    let removeListener: (() => void) | undefined
    let disposed = false

    const processDeepLinkUrl = async (urlStr: string | null | undefined, replay = false) => {
      if (!urlStr) return
      let state = ''
      let ownsAttempt = false
      let stage: 'handoff' | 'google' | 'session' = 'handoff'
      try {
        const parsed = new URL(urlStr)
        if (parsed.protocol !== 'acordaportugal:' || parsed.hostname !== 'auth-callback' || parsed.searchParams.get('type') !== 'encrypted_google') return
        state = parsed.searchParams.get('state') || ''
        const payload = parsed.searchParams.get('payload') || ''
        if (!state || !payload || (processingStates.has(state) || completedStates.has(state))) return
        if (replay && !hasPendingNativeAuth(state)) return
        processingStates.add(state)
        ownsAttempt = true
        setAuthError(null)
        const { credential, target } = await openNativeCredential(state, payload)
        const google = GoogleAuthProvider.credential(credential.idToken, credential.accessToken)
        stage = 'google'
        await withExclusiveLogin(async () => {
          const result = await signInWithCredential(auth, google)
          stage = 'session'
          return result
        }, google)
        finishNativeAuth(state)
        completedStates.add(state)
        if (completedStates.size > 16) completedStates.delete(completedStates.values().next().value!)
        // Closing the Android Custom Tab is optional. It must not delay
        // navigation after successful server-side session activation.
        router.replace(sanitizeRedirectUrl(target))
        void import('@capacitor/browser').then(({ Browser }) => Browser.close()).catch(() => {})
      } catch {
        // Never log deep-link contents or OAuth credentials.
        console.warn('[AUTH] Android login failed at stage:', stage)
        if (ownsAttempt) setAuthError(stage === 'handoff'
          ? 'O regresso do Google à aplicação não foi concluído. Volta a iniciar sessão.'
          : stage === 'google'
          ? 'Não foi possível confirmar a credencial Google no Android.'
          : 'A conta Google foi confirmada, mas o servidor não conseguiu ativar a sessão. Tenta novamente.')
      } finally {
        if (ownsAttempt) processingStates.delete(state)
      }
    }

    const initCapacitorAppListener = async () => {
      try {
        const { App } = await import('@capacitor/app')

        // Register the listener before checking the cold-start URL so a
        // returning Chrome tab cannot race past the listener registration.
        const urlHandle = await App.addListener('appUrlOpen', async (event) => {
          await processDeepLinkUrl(event.url)
        })
        if (disposed) { void urlHandle.remove(); return }
        try {
          const launchUrlData = await App.getLaunchUrl()
          if (launchUrlData?.url) void processDeepLinkUrl(launchUrlData.url, true)
        } catch {
          console.warn('[DEEP LINK] Não foi possível obter o URL inicial.')
        }

        // Some Android wrappers deliver a launch URL only after resuming.
        const resumeHandle = await App.addListener('appStateChange', ({ isActive }) => {
          if (!isActive || disposed || processingStates.size) return
          void App.getLaunchUrl().then(result => {
            if (result?.url) void processDeepLinkUrl(result.url, true)
          }).catch(() => {})
        })
        if (disposed) { void urlHandle.remove(); void resumeHandle.remove(); return }
        // 3. Tratar botão físico / gestual de voltar (Android Back Button)
        const backHandle = await App.addListener('backButton', ({ canGoBack }) => {
          if (typeof window !== 'undefined') {
            // A physical Back first dismisses the player drawer (or its avatar
            // preview) instead of navigating away or minimising the app.
            const menu = document.querySelector<HTMLDialogElement>('dialog[data-ap-player-menu][open]')
            if (menu) {
              const activeDialog = document.activeElement?.closest<HTMLDialogElement>('dialog[open]') || menu
              if (activeDialog.dispatchEvent(new Event('cancel', { cancelable: true }))) activeDialog.close()
              return
            }
            const path = window.location.pathname
            if (path === '/' || path === '') {
              App.minimizeApp().catch(() => App.exitApp())
            } else {
              if (window.history.length > 1) {
                window.history.back()
              } else {
                router.push('/')
              }
            }
          }
        })

        removeListener = () => {
          void urlHandle.remove()
          void resumeHandle.remove()
          void backHandle.remove()
        }
        if (disposed) removeListener()
      } catch (err) {
        // Não está em ambiente Capacitor ou plugin indisponível
      }
    }

    initCapacitorAppListener()

    return () => {
      disposed = true
      if (removeListener) removeListener()
    }
  }, [router])

  if (!authError) return null
  return <div role="alert" className="fixed top-4 inset-x-4 z-[99999] mx-auto max-w-md rounded-xl border border-red-500/60 bg-slate-950 p-4 text-sm text-white shadow-xl">
    <strong>Não foi possível iniciar sessão.</strong>
    <p className="mt-1 text-slate-300">{authError}</p>
    <button type="button" className="mt-3 rounded-lg bg-white/10 px-4 py-2 font-bold" onClick={() => { setAuthError(null); router.push('/entrar') }}>Tentar novamente</button>
    <button type="button" className="ml-3 text-slate-300" onClick={() => setAuthError(null)}>Fechar</button>
  </div>
}
