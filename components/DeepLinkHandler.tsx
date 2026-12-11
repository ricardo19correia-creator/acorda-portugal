'use client'
import { withExclusiveLogin } from '@/lib/session-manager'

import { useEffect, useState } from 'react'
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth'
import { openNativeCredential, finishNativeAuth } from '@/lib/native-auth-handoff'
import { sanitizeRedirectUrl } from '@/lib/auth-helpers'
import { auth } from '@/lib/firebase'
import { useRouter } from 'next/navigation'

const processingStates = new Set<string>()

export default function DeepLinkHandler() {
  const router = useRouter()
  const [authError, setAuthError] = useState(false)

  useEffect(() => {
    let removeListener: (() => void) | undefined
    let disposed = false

    const processDeepLinkUrl = async (urlStr: string | null | undefined) => {
      if (!urlStr) return
      let state = ''
      let ownsAttempt = false
      try {
        const parsed = new URL(urlStr)
        if (parsed.protocol !== 'acordaportugal:' || parsed.hostname !== 'auth-callback' || parsed.searchParams.get('type') !== 'encrypted_google') return
        state = parsed.searchParams.get('state') || ''
        const payload = parsed.searchParams.get('payload') || ''
        if (!state || !payload || processingStates.has(state)) return
        processingStates.add(state)
        ownsAttempt = true
        setAuthError(false)
        const { credential, target } = await openNativeCredential(state, payload)
        const google = GoogleAuthProvider.credential(credential.idToken, credential.accessToken)
        await withExclusiveLogin(() => signInWithCredential(auth, google))
        finishNativeAuth(state)
        try {
          const { Browser } = await import('@capacitor/browser')
          await Browser.close()
        } catch {}
        router.replace(sanitizeRedirectUrl(target))
      } catch {
        // Never log deep-link contents or OAuth credentials.
        console.warn('[AUTH] Não foi possível confirmar o início de sessão Android.')
        if (ownsAttempt) setAuthError(true)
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
          if (launchUrlData?.url) void processDeepLinkUrl(launchUrlData.url)
        } catch {
          console.warn('[DEEP LINK] Não foi possível obter o URL inicial.')
        }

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
    <p className="mt-1 text-slate-300">Volta a escolher a tua conta Google para tentar novamente.</p>
    <button type="button" className="mt-3 rounded-lg bg-white/10 px-4 py-2 font-bold" onClick={() => { setAuthError(false); router.push('/entrar') }}>Tentar novamente</button>
    <button type="button" className="ml-3 text-slate-300" onClick={() => setAuthError(false)}>Fechar</button>
  </div>
}
