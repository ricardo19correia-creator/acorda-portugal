'use client'
import { withExclusiveLogin } from '@/lib/session-manager'

import { useEffect } from 'react'
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth'
import { openNativeCredential, finishNativeAuth } from '@/lib/native-auth-handoff'
import { sanitizeRedirectUrl } from '@/lib/auth-helpers'
import { auth } from '@/lib/firebase'
import { useRouter } from 'next/navigation'

const processingStates = new Set<string>()

export default function DeepLinkHandler() {
  const router = useRouter()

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
        const { credential, target } = await openNativeCredential(state, payload)
        const google = GoogleAuthProvider.credential(credential.idToken, credential.accessToken)
        await withExclusiveLogin(() => signInWithCredential(auth, google), google)
        finishNativeAuth(state)
        try {
          const { Browser } = await import('@capacitor/browser')
          await Browser.close()
        } catch {}
        router.replace(sanitizeRedirectUrl(target))
      } catch {
        // Never log deep-link contents or OAuth credentials.
        console.warn('[AUTH] Não foi possível confirmar o início de sessão Android.')
        if (ownsAttempt && !disposed) {
          try { const { Browser } = await import('@capacitor/browser'); await Browser.close() } catch {}
          router.replace('/entrar?auth=android')
        }
      } finally {
        if (ownsAttempt) processingStates.delete(state)
      }
    }

    const initCapacitorAppListener = async () => {
      try {
        const { App } = await import('@capacitor/app')

        // 1. Tratar URL inicial de lançamento do APK (Cold Start / Resume)
        try {
          const launchUrlData = await App.getLaunchUrl()
          if (launchUrlData?.url) {
            await processDeepLinkUrl(launchUrlData.url)
          }
        } catch (launchErr) {
          console.warn('[DEEP LINK] Não foi possível obter getLaunchUrl:', launchErr)
        }

        // 2. Tratar eventos de abertura de URL enquanto a aplicação está ativa / em background
        const urlHandle = await App.addListener('appUrlOpen', async (event) => {
          await processDeepLinkUrl(event.url)
        })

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

  return null
}
