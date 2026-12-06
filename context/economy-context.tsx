'use client'

import React, { createContext, useContext, useState, useEffect, useRef, useMemo, useCallback, type ReactNode } from 'react'
import { doc, onSnapshot, runTransaction, serverTimestamp, collection, getDocFromServer } from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import { useAuth } from '@/components/auth-provider'
import { extractUserCoins, getCanonicalBalancePayload, safeSyncLog } from '@/lib/economy-helpers'
import { walletSessionUid, walletView, walletScopeIsCurrent, clearLegacyWalletCache, type WalletScope, type WalletState } from '@/lib/wallet-session'

export interface EconomyContextType {
  coins: number
  formattedCoins: string
  isBalancePulsing: boolean
  isLoaded: boolean
  addCoins: (amount: number, reason?: string) => Promise<number>
  deductCoins: (amount: number, reason?: string) => Promise<boolean>
  refreshBalance: () => Promise<number>
}

const EconomyContext = createContext<EconomyContextType | null>(null)

export function EconomyProvider({ children }: { children: ReactNode }) {
  const { user, authResolved } = useAuth()
  const uid = walletSessionUid(authResolved, user, auth.currentUser?.uid ?? null)
  // Scope identity changes even when A logs out and later logs back into A.
  const scope = useMemo<WalletScope>(() => ({ uid }), [uid])
  const scopeRef = useRef(scope)
  scopeRef.current = scope
  const [wallet, setWallet] = useState<WalletState | null>(null)
  const [pulsingScope, setPulsingScope] = useState<WalletScope | null>(null)
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const view = walletView(scope, wallet)
  const coins = view.coins
  const isLoaded = authResolved && view.loaded

  const isCurrent = useCallback((candidate: WalletScope) =>
    walletScopeIsCurrent(candidate, scopeRef.current, auth.currentUser?.uid ?? null), [])

  const publish = useCallback((candidate: WalletScope, balance: number) => {
    if (!isCurrent(candidate)) return
    setWallet(previous => {
      if (!isCurrent(candidate)) return previous
      return { scope: candidate, coins: balance, loaded: true }
    })
  }, [isCurrent])

  const lastSnapshot = useRef<WalletState | null>(null)
  useEffect(() => {
    // Migrate old installations. Neither legacy storage nor its cross-tab events
    // are read, and only the active Firebase user may subscribe to a real wallet.
    try { clearLegacyWalletCache(window.localStorage) } catch {}
    lastSnapshot.current = null
    if (pulseTimer.current) clearTimeout(pulseTimer.current)
    setPulsingScope(null)
    if (!uid || !isCurrent(scope)) return

    let active = true
    let unsubscribe: (() => void) | undefined
    try {
      unsubscribe = onSnapshot(doc(db, 'users', uid), { includeMetadataChanges: true }, snapshot => {
        if (!active || !isCurrent(scope) || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return
        // Never show a cached, optimistic or previous-session balance as confirmed.
        const balance = snapshot.exists() ? extractUserCoins(snapshot.data()) : 0
        safeSyncLog('ECONOMY_SNAPSHOT', { uid, coins: balance, fromCache: false })
        const previous = lastSnapshot.current
        if (previous?.scope === scope && previous.coins !== balance) {
          setPulsingScope(scope)
          if (pulseTimer.current) clearTimeout(pulseTimer.current)
          pulseTimer.current = setTimeout(() => setPulsingScope(null), 1600)
        }
        lastSnapshot.current = { scope, coins: balance, loaded: true }
        publish(scope, balance)
      }, err => {
        if (active && isCurrent(scope)) console.warn('[ECONOMY] Saldo temporariamente indisponível:', err)
      })
    } catch (err) {
      console.warn('[ECONOMY] Erro ao subscrever saldo:', err)
    }
    return () => {
      active = false
      unsubscribe?.()
      if (pulseTimer.current) clearTimeout(pulseTimer.current)
    }
  }, [uid, scope, isCurrent, publish])

  // Legacy mutation API for in-game purchases: transaction uses the *server's*
  // balance, not a local number, and never grants funds without authentication.
  const changeBalance = useCallback(async (amount: number, reason: string): Promise<number | null> => {
    if (!uid || !isCurrent(scope) || !Number.isSafeInteger(amount) || !amount) return null
    try {
      const userRef = doc(db, 'users', uid)
      const txRef = doc(collection(db, 'users', uid, 'walletTransactions'))
      const balance = await runTransaction(db, async tx => {
        if (!isCurrent(scope)) throw new Error('Sessão alterada')
        const snap = await tx.get(userRef)
        if (!isCurrent(scope) || !snap.exists()) throw new Error('Saldo indisponível')
        const next = extractUserCoins(snap.data()) + amount
        if (!Number.isSafeInteger(next) || next < 0) return null
        tx.update(userRef, getCanonicalBalancePayload(next, serverTimestamp))
        tx.set(txRef, { userId: uid, type: amount > 0 ? 'earn' : 'spend', amount: Math.abs(amount), reason, createdAt: serverTimestamp() })
        return next
      })
      // The confirmed realtime snapshot is the sole source of visible balances.
      return isCurrent(scope) ? balance : null
    } catch (err) {
      if (isCurrent(scope)) console.warn('[ECONOMY] Operação de saldo não confirmada:', err)
      return null
    }
  }, [uid, scope, isCurrent])

  const addCoins = useCallback(async (amount: number, reason = 'Recompensa de Jogo') => {
    if (!isCurrent(scope)) return 0
    if (amount <= 0) return coins
    return (await changeBalance(amount, reason)) ?? (isCurrent(scope) ? walletView(scope, lastSnapshot.current).coins : 0)
  }, [scope, isCurrent, coins, changeBalance])

  const deductCoins = useCallback(async (amount: number, reason = 'Compra na Loja') => {
    if (!isCurrent(scope) || !Number.isSafeInteger(amount) || amount < 0) return false
    if (!amount) return true
    return (await changeBalance(-amount, reason)) !== null
  }, [scope, isCurrent, changeBalance])

  const refreshBalance = useCallback(async () => {
    if (!uid || !isCurrent(scope)) return 0
    try {
      const snap = await getDocFromServer(doc(db, 'users', uid))
      if (!isCurrent(scope)) return 0
      return snap.exists() ? extractUserCoins(snap.data()) : 0
    } catch {
      return isCurrent(scope) ? walletView(scope, lastSnapshot.current).coins : 0
    }
  }, [uid, scope, isCurrent])

  const formattedCoins = useMemo(() => new Intl.NumberFormat('pt-PT').format(coins), [coins])
  return (
    <EconomyContext.Provider value={{ coins, formattedCoins, isLoaded, isBalancePulsing: !!uid && pulsingScope === scope, addCoins, deductCoins, refreshBalance }}>
      {children}
    </EconomyContext.Provider>
  )
}

const fallbackEconomy: EconomyContextType = {
  coins: 0, formattedCoins: '0', isBalancePulsing: false, isLoaded: false,
  addCoins: async () => 0, deductCoins: async () => false, refreshBalance: async () => 0,
}

export function useEconomy(): EconomyContextType {
  return useContext(EconomyContext) || fallbackEconomy
}
