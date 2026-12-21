'use client'

import { useEffect } from 'react'
import { Capacitor, SystemBars } from '@capacitor/core'
import type { PluginListenerHandle } from '@capacitor/core'

/** The official Capacitor 8 Android APK already includes SystemBars.
 * Hide both Android system bars via the existing native bridge, not CSS.
 * The system's edge gestures remain available, and regular browsers are untouched.
 */
export function AndroidImmersiveMode() {
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android' || !Capacitor.isPluginAvailable('SystemBars')) return

    let disposed = false
    let listener: PluginListenerHandle | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let lastHide = 0

    const isEditing = () => {
      const active = document.activeElement
      return active instanceof HTMLElement && (
        active.isContentEditable || active.matches('input:not([type=button]):not([type=checkbox]):not([type=radio]), textarea, select')
      )
    }

    const hideBars = (force = false) => {
      if (disposed || document.visibilityState === 'hidden' || isEditing()) return
      const now = Date.now()
      if (!force && now - lastHide < 650) return
      lastHide = now
      // An omitted bar selector means both StatusBar and NavigationBar.
      void SystemBars.hide().catch(() => { /* Keep the game usable if the OS declines. */ })
    }

    const onResume = () => hideBars(true)
    const onVisibility = () => { if (!document.hidden) onResume() }
    const onGameTap = () => hideBars()
    const onViewportChange = () => {
      clearTimeout(timer)
      timer = setTimeout(() => hideBars(true), 500)
    }
    const onFocusOut = () => {
      clearTimeout(timer)
      timer = setTimeout(() => hideBars(true), 350)
    }

    onResume()
    window.addEventListener('focus', onResume)
    window.addEventListener('resize', onViewportChange)
    window.visualViewport?.addEventListener('resize', onViewportChange)
    document.addEventListener('visibilitychange', onVisibility)
    document.addEventListener('click', onGameTap)
    document.addEventListener('focusout', onFocusOut)

    if (Capacitor.isPluginAvailable('App')) {
      void import('@capacitor/app').then(async ({ App }) => {
        const handle = await App.addListener('appStateChange', ({ isActive }) => {
          if (isActive) onResume()
        })
        if (disposed) await handle.remove()
        else listener = handle
      }).catch(() => {})
    }

    return () => {
      disposed = true
      clearTimeout(timer)
      window.removeEventListener('focus', onResume)
      window.removeEventListener('resize', onViewportChange)
      window.visualViewport?.removeEventListener('resize', onViewportChange)
      document.removeEventListener('visibilitychange', onVisibility)
      document.removeEventListener('click', onGameTap)
      document.removeEventListener('focusout', onFocusOut)
      void listener?.remove()
    }
  }, [])

  return null
}
