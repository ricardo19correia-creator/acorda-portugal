'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Menu,
  X,
  Gamepad2,
  Trophy,
  LayoutGrid,
  User,
  ShoppingBag,
  Sparkles,
  Flag,
  LogIn,
  UserPlus,
  LogOut,
  ChevronRight,
  Smartphone,
  Calendar,
  Users,
  Lock,
  Award,
  Settings,
} from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'
import { UserAvatar } from '@/components/user-avatar'
import { useAuth } from '@/components/auth-provider'
import { hasVaultSession } from '@/components/vault/VaultSessionOnly'
import { performLogout } from '@/lib/auth-helpers'
import { calculateLevelProgress } from '@/lib/progression'
import { getPlayerDisplayTitle } from '@/lib/cosmetics'
import { useEconomy } from '@/context/economy-context'
import { HeaderOnlineBadge } from '@/components/header-online-badge'
import { GlobalBackButton } from '@/components/navigation/GlobalBackButton'
import { DEFAULT_AVATAR } from '@/lib/avatars'
import { cn } from '@/lib/utils'
import { MAIN_NAVIGATION, currentMainSection, isMainDestination } from '@/lib/main-navigation'
import styles from './SiteHeader.module.css'

export function SiteHeader() {
  const pathname = usePathname()
  const isMain = isMainDestination(pathname)
  const { user, profile, authResolved } = useAuth()
  const canSeeVault = hasVaultSession({ user, authResolved })
  const { formattedCoins, isBalancePulsing, isLoaded: isEconomyLoaded } = useEconomy()
  const [open, setOpen] = useState(false)

  const effectiveXp = typeof profile?.xp === 'number' && !isNaN(profile.xp) ? Math.max(0, profile.xp) : 0
  const progressInfo = calculateLevelProgress(effectiveXp)
  const userLevel = progressInfo.currentLevel.level
  const userTier = getPlayerDisplayTitle(profile, progressInfo.currentLevel.cleanTitle)

  const handleLogout = async () => {
    setOpen(false)
    await performLogout('/')
  }

  const handleNavClick = (_e: React.MouseEvent, href: string) => {
    setOpen(false)
  }

  // Desktop uses the same primary destinations as the mobile dock.
  const primaryIcons = { home: Flag, play: Gamepad2, ranking: Trophy, events: Calendar, shop: ShoppingBag }
  const NAV = [
    ...MAIN_NAVIGATION.filter(item => item.id !== 'home').map(item => ({ label: item.label, href: item.href, icon: primaryIcons[item.id] })),
    ...(canSeeVault ? [{ label: 'Cofre', href: '/cofre', icon: Lock }] : []),
    { label: 'Comunidade', href: '/comunidade', icon: Users },
    { label: 'Perfil', href: '/perfil', icon: User },
    { label: 'Beta', href: '/beta', icon: Sparkles },
    { label: 'App', href: '/download', icon: Smartphone },
  ]

  // The drawer is a secondary menu, not a second version of the dock.
  const MOBILE_NAV = [
    ...(canSeeVault ? [{ label: 'Cofre Diário', href: '/cofre', icon: Lock }] : []),
    { label: 'Meu Distrito', href: '/meu-distrito', icon: Flag },
    { label: 'Categorias', href: '/categorias', icon: LayoutGrid },
    { label: 'Comunidade', href: '/comunidade', icon: Users },
    { label: 'Conquistas', href: '/conquistas', icon: Award },
    { label: 'Definições', href: '/definicoes', icon: Settings },
    { label: 'Beta', href: '/beta', icon: Sparkles },
    { label: 'App Android', href: '/download', icon: Smartphone },
  ]

  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20)
    }
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useEffect(() => {
    if (!open) return
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [open])

  const handleLogoClick = () => {
    setOpen(false)
    if (typeof window !== 'undefined' && window.location.pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  return (
    <header className={cn(styles.header, isMain && styles.mainHeader, scrolled && styles.scrolled)} data-arena-header="true" data-main-hud={isMain ? 'true' : undefined}>
      <div className={styles.frame}>
        <div className={cn(styles.identity, !isMain && styles.secondary)}>
          {!isMain && <GlobalBackButton variant="header" iconOnly className={styles.back} />}
          <Link
            href="/"
            onClick={handleLogoClick}
            aria-label="Acorda Portugal — Desafio Nacional"
            className={styles.brand}
          >
            <BrandLogo markOnly size="md" className={styles.crest} />
            <span className={styles.brandWordmark} aria-hidden="true">
              <span>ACORDA</span>
              <strong>PORTUGAL</strong>
              <i className={styles.flagLine} />
            </span>
          </Link>
        </div>

        <nav aria-label="Navegação principal" className={styles.desktopNav}>
          {NAV.map((item) => {
            const Icon = item.icon
            const primary = MAIN_NAVIGATION.find(entry => entry.href === item.href)
            const active = primary ? currentMainSection(pathname) === primary.id : pathname === item.href || pathname?.startsWith(item.href + '/')
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.href)}
                aria-current={active ? 'page' : undefined}
                title={item.label}
                className={cn(styles.desktopLink, active && styles.desktopActive)}
              >
                <Icon aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className={styles.controls}>
          <HeaderOnlineBadge />
          {canSeeVault && <Link
            href="/loja"
            title="O teu saldo de € Acorda — abrir a loja"
            aria-label={user && !isEconomyLoaded ? 'A carregar saldo' : `Saldo virtual: € ${formattedCoins}. Abrir loja`}
            className={cn(styles.balance, styles.control, isBalancePulsing && styles.balancePulse)}
          >
            <span className={styles.coin} aria-hidden="true">€</span>
            <span className={styles.balanceDetail}>
              <span className={styles.caption}>SALDO VIRTUAL</span>
              <span className={styles.amount}>
                {user && !isEconomyLoaded ? (
                  <span className={styles.skeleton} />
                ) : (
                  formattedCoins
                )}
              </span>
            </span>
          </Link>}
          {authResolved && !canSeeVault && (
            <Link href="/entrar" className={cn(styles.control, styles.guestLogin)} aria-label="Iniciar sessão">
              <LogIn aria-hidden="true" size={17} />
              <span>ENTRAR</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            className={cn(styles.menuButton, styles.control, open && styles.menuOpen)}
          >
            {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            <span aria-hidden="true">MENU</span>
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {open && (
        <nav id="mobile-menu" className={cn(styles.menuPanel, "px-4 py-4 overflow-y-auto safe-area-bottom")}>
          {canSeeVault && <div className="mb-3 flex flex-col gap-2">
            <Link
              href="/loja"
              onClick={() => setOpen(false)}
              className={styles.menuBalance}
            >
              <span className="text-muted-foreground uppercase tracking-wider text-[11px]">O Teu Saldo Virtual:</span>
              <span className="flex items-center gap-1 text-sm text-amber-200 font-black">
                <span className="text-amber-300 font-extrabold">€</span> {isEconomyLoaded ? formattedCoins : "A carregar…"}
              </span>
            </Link>
          </div>}

          {!authResolved ? (
            <div className="mb-4 flex items-center justify-center gap-2 rounded-xl border border-white/5 bg-white/[0.03] py-3 text-xs text-muted-foreground animate-pulse">
              <div className="h-4 w-4 rounded-full bg-white/10" />
              <span>A verificar sessão...</span>
            </div>
          ) : user ? (
            <div className="mb-4 flex flex-col gap-2.5">
              {/* Mini-cartão do Utilizador Autenticado */}
              <Link
                href="/perfil"
                onClick={() => setOpen(false)}
                className="group flex items-center gap-3.5 rounded-2xl border border-white/10 bg-card/90 p-3.5 text-sm font-semibold text-foreground transition-all hover:border-emerald-500/40 hover:bg-card shadow-lg"
              >
                <UserAvatar
                  avatarUrl={profile?.photoURL || DEFAULT_AVATAR.image}
                  isCurrentUser={true}
                  size="md"
                />
                <div className="flex flex-col min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-bold text-white group-hover:text-emerald-300 transition-colors">
                      {user.displayName || profile?.displayName || 'Jogador'}
                    </span>
                    <span className="shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-400 border border-amber-500/30">
                      Nível {userLevel}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5">
                    <span className="text-emerald-400 font-medium truncate">{userTier}</span>
                    <span>•</span>
                    <span className="text-muted-foreground">{profile?.district || 'Portugal'}</span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-500 group-hover:text-emerald-400 transition-transform group-hover:translate-x-0.5" />
              </Link>

              {/* Botão de Destaque Vermelho: Terminar Sessão (Logout) */}
              <button
                type="button"
                onClick={handleLogout}
                className="cursor-pointer flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 py-2.5 text-xs font-bold text-rose-300 transition-all hover:bg-rose-600 hover:text-white hover:border-rose-600 shadow-sm active:scale-98"
              >
                <LogOut className="h-4 w-4 text-rose-400" />
                <span>Terminar Sessão</span>
              </button>
            </div>
          ) : (
            <div className="mb-4 flex flex-col sm:flex-row gap-2">
              <Link
                href="/entrar"
                onClick={() => setOpen(false)}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 py-3 text-xs font-black uppercase tracking-wider text-emerald-300 transition-all hover:bg-emerald-500/25 hover:border-emerald-400 cursor-pointer shadow-md"
              >
                <LogIn className="h-4 w-4" />
                <span>Iniciar Sessão</span>
              </Link>

              <Link
                href="/entrar?mode=register"
                onClick={() => setOpen(false)}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 py-3 text-xs font-black uppercase tracking-wider text-white transition-all hover:bg-white/10 hover:border-white/30 cursor-pointer"
              >
                <UserPlus className="h-4 w-4 text-cyan-400" />
                <span>Criar Conta</span>
              </Link>
            </div>
          )}

          <p className="mb-1 px-2 text-[10px] font-black uppercase tracking-widest text-amber-200/80">Conta, jogo e aplicação</p>
          <ul className="flex flex-col gap-1">
            {MOBILE_NAV.map((item) => (
              <li key={item.label}>
                <Link
                  href={item.href}
                  onClick={(e) => handleNavClick(e, item.href)}
                  className={styles.menuLink}
                >
                  <item.icon className="h-4 w-4 text-amber-200 pointer-events-none" />
                  <span className="pointer-events-none">{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  )
}
