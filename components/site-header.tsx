'use client'

import { LivingTitle } from '@/components/ui/LivingTitle'


import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Menu,
  X,
  Gamepad2,
  Trophy,
  User,
  ShoppingBag,
  Flag,
  LogIn,
  UserPlus,
  LogOut,
  ChevronRight,
  CircleHelp,
  Calendar,
  Users,
  Lock,
  Award,
  Settings,
} from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'
import { UserAvatar } from '@/components/user-avatar'
import { useAuth } from '@/components/auth-provider'
import { auth } from '@/lib/firebase'
import { onIdTokenChanged, type User as FirebaseUser } from 'firebase/auth'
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
  // Navigation is not authorization: the private page and APIs always validate server-side.
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null)
  useEffect(() => onIdTokenChanged(auth, current => setFirebaseUser(current)), [])
  const { formattedCoins, isBalancePulsing, isLoaded: isEconomyLoaded } = useEconomy()
  const [open, setOpen] = useState(false)
  const [verifiedOwnerUid, setVerifiedOwnerUid] = useState<string | null>(null)
  // Resolve the identity from Firebase, not the cached player profile.
  const current = firebaseUser
  const ownerSession = current && !current.isAnonymous ? current : null
  const ownerUid = ownerSession?.uid || null
  const [verifiedSession, setVerifiedSession] = useState<{ uid: string; email: string } | null>(null)
  const sessionEmail = ownerSession?.email?.trim().toLowerCase() ||
    ownerSession?.providerData.find(p => !!p.email)?.email?.trim().toLowerCase() ||
    (verifiedSession?.uid === ownerUid ? verifiedSession?.email : '') || ''
  const canShowOwner = !!ownerUid && verifiedOwnerUid === ownerUid
  useEffect(() => {
    const currentUser = auth.currentUser
    if (!currentUser || currentUser.isAnonymous || currentUser.uid !== ownerUid) {
      setVerifiedOwnerUid(null)
      setVerifiedSession(null)
      return
    }
    const controller = new AbortController()
    const uid = currentUser.uid
    const stillCurrent = () => !controller.signal.aborted && auth.currentUser?.uid === uid
    const verify = async () => {
      try {
        if (!currentUser.email && !currentUser.providerData.some(p => p.email)) {
          try { await currentUser.reload() } catch { /* server validation still runs */ }
        }
        const request = async (refresh: boolean) => {
          const token = await currentUser.getIdToken(refresh)
          if (!stillCurrent()) return null
          return fetch('/api/admin/auth', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal })
        }
        let response = await request(!currentUser.email)
        if (response?.status === 401) response = await request(true)
        if (!response || !stillCurrent()) return
        const data = await response.json().catch(() => null)
        if (!stillCurrent()) return
        const authorized = response.ok && data?.authorized === true && data?.uid === uid && data?.role === 'owner'
        setVerifiedOwnerUid(authorized ? uid : null)
        let email = currentUser.email || currentUser.providerData.find(p => !!p.email)?.email || (authorized && typeof data.email === 'string' ? data.email : '')
        if (!email) {
          const token = await currentUser.getIdToken()
          if (!stillCurrent()) return
          const identityResponse = await fetch('/api/account/identity', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal })
          const identity = await identityResponse.json().catch(() => null)
          if (!stillCurrent()) return
          if (identityResponse.ok && identity?.uid === uid && typeof identity.email === 'string') email = identity.email
        }
        setVerifiedSession({ uid, email: email.trim().toLowerCase() })
      } catch {
        if (stillCurrent()) setVerifiedOwnerUid(null)
      }
    }
    void verify()
    return () => controller.abort()
  }, [open, ownerUid, firebaseUser, user])
  const [loggingOut, setLoggingOut] = useState(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const menuBodyRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const menuTitleId = `${menuId}-title`

  const effectiveXp = typeof profile?.xp === 'number' && !isNaN(profile.xp) ? Math.max(0, profile.xp) : 0
  const progressInfo = calculateLevelProgress(effectiveXp)
  const userLevel = progressInfo.currentLevel.level
  const userTier = getPlayerDisplayTitle(profile, progressInfo.currentLevel.cleanTitle)

  const closeMenu = () => dialogRef.current?.close()

  const openMenu = () => {
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    setOpen(true)
    window.dispatchEvent(new Event('ap_menu_open'))
  }

  const handleLogout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await performLogout('/')
    } catch {
      setLoggingOut(false)
    }
  }

  // Desktop and the mobile dock share only the primary navigation.
  const primaryIcons = { home: Flag, play: Gamepad2, ranking: Trophy, events: Calendar, shop: ShoppingBag }
  const NAV = MAIN_NAVIGATION.filter(item => item.id !== 'home').map(item => ({
    label: item.label, href: item.href, icon: primaryIcons[item.id],
  }))

  // Only useful secondary destinations. Private shortcuts require a real account.
  const playerLinks = [
    { label: 'Conquistas', description: 'Consulta o teu progresso', href: '/conquistas', icon: Award, accent: 'gold' },
  ]
  const commonLinks = [
    { label: 'Competição Nacional', description: 'Liga, distritos, amigos e troféus', href: '/competicao', icon: Trophy, accent: 'gold' },
    { label: 'Battle Royale', description: 'Arena de eliminação e desafio semanal', href: '/jogar/royale', icon: Gamepad2, accent: 'green' },
    { label: 'Aprender a jogar', description: 'Treino interativo sem perder pontos', href: '/jogar/treino', icon: CircleHelp, accent: 'neutral' },
    { label: 'Teste fechado Android', description: 'Inscreve-te como testador Google Play', href: '/teste-fechado', icon: Users, accent: 'green' },
    { label: 'Comunidade', description: 'Participa e descobre', href: '/comunidade', icon: Users, accent: 'green' },
    { label: 'Definições', description: 'Som, efeitos e preferências', href: '/definicoes', icon: Settings, accent: 'neutral' },
    { label: 'Ajuda e suporte', description: 'Esclarece as tuas dúvidas', href: '/ajuda', icon: CircleHelp, accent: 'neutral' },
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
    // Close on browser navigation as well as a chosen menu link.
    dialogRef.current?.close()
  }, [pathname])

  useEffect(() => {
    if (!open) return
    if (menuBodyRef.current) menuBodyRef.current.scrollTop = 0
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [open])

  const handleLogoClick = () => {
    closeMenu()
    if (typeof window !== 'undefined' && window.location.pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const renderMenuLink = (item: typeof commonLinks[number]) => {
    const Icon = item.icon
    const active = pathname === item.href || pathname?.startsWith(`${item.href}/`)
    return (
      <Link key={item.href} href={item.href} onClick={closeMenu} aria-current={active ? 'page' : undefined}
        className={cn(styles.menuLink, active && styles.menuLinkActive)} data-accent={item.accent}>
        <span className={styles.menuIcon}><Icon aria-hidden="true" /></span>
        <span className={styles.menuLinkCopy}><strong>{item.label}</strong><small>{item.description}</small></span>
        <ChevronRight className={styles.menuChevron} aria-hidden="true" />
      </Link>
    )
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
                onClick={closeMenu}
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
            onClick={openMenu}
            aria-expanded={open}
            aria-controls={menuId}
            aria-haspopup="dialog"
            aria-label="Abrir menu"
            className={cn(styles.menuButton, styles.control, open && styles.menuOpen)}
          >
            <Menu aria-hidden="true" />
            <span aria-hidden="true">MENU</span>
          </button>
        </div>
      </div>

      <dialog
        ref={dialogRef}
        id={menuId}
        data-ap-player-menu
        aria-labelledby={menuTitleId}
        className={styles.menuPanel}
        onClose={() => setOpen(Boolean(dialogRef.current?.open))}
        onClick={(event) => { if (event.target === event.currentTarget) closeMenu() }}
      >
        <div className={styles.menuShell}>
          <div className={styles.menuHeading}>
            <div className={styles.menuHeadingBrand}>
              <BrandLogo markOnly size="md" className={styles.menuCrest} />
              <div><p className={styles.menuEyebrow}>ACORDA PORTUGAL</p><h2 id={menuTitleId}>{canShowOwner ? 'Modo Jogador' : 'Meu menu'}</h2></div>
            </div>
            <button type="button" className={styles.menuClose} onClick={closeMenu} aria-label="Fechar menu" autoFocus>
              <X aria-hidden="true" />
            </button>
          </div>

          {open && canShowOwner && (
            <section aria-label="Proprietário" className={styles.menuSection} style={{flex:'0 0 auto',padding:'10px 16px',borderBottom:'1px solid #d5b87b2a'}}>
              <a href="/admin/controlo?entry=menu" onClick={closeMenu} className={styles.menuLink} style={{borderColor:'#d9ba78',background:'#d7ad4f1b'}} data-accent="gold">
                <span className={styles.menuIcon}><Lock aria-hidden="true"/></span>
                <span className={styles.menuLinkCopy}><strong>Centro de Comando</strong><small>Modo Proprietário · Acesso verificado</small></span>
                <ChevronRight className={styles.menuChevron} aria-hidden="true"/>
              </a>
            </section>
          )}
          {open && <div ref={menuBodyRef} className={styles.menuBody}>
            {!authResolved ? (
              <div className={styles.menuGuest} role="status">A verificar a tua sessão…</div>
            ) : canSeeVault && user ? (
              <div className={styles.menuProfile}>
                <UserAvatar profile={profile} avatarUrl={profile?.photoURL || user.photoURL || DEFAULT_AVATAR.image}
                  isCurrentUser size="md" showBadge={false} />
                <Link href="/perfil" onClick={closeMenu} className={styles.menuProfileLink}>
                  <span className={styles.menuProfileName}>{profile?.displayName || user.displayName || 'Jogador'}</span>
                  <span className={styles.menuProfileMeta}>{profile ? <LivingTitle title={profile.equipped?.title || userTier} name={userTier} /> : 'A sincronizar perfil…'}</span>
                  {canShowOwner && <span className={styles.menuProfileMeta} style={{color:'#e4c078'}}>Fundador verificado · Perfil de jogador</span>}
                  <span className={styles.menuProfileMeta} style={{overflowWrap:'anywhere'}}>{sessionEmail || 'Sessão por confirmar'}</span>
                  <span className={styles.menuProfileAction}>Ver perfil <ChevronRight aria-hidden="true" /></span>
                </Link>
                {profile && <span className={styles.menuLevel} aria-label={`Nível ${userLevel}`}>NV <strong>{userLevel}</strong></span>}
              </div>
            ) : (
              <div className={styles.menuGuest}>
                <span className={styles.menuGuestTitle}><User aria-hidden="true" /> Estás a jogar como visitante</span>
                <p>Entra para guardar o teu progresso e desbloquear recompensas.</p>
                <div className={styles.menuGuestActions}>
                  <Link href="/entrar" className={styles.menuSignIn} onClick={closeMenu}><LogIn aria-hidden="true" /> Entrar</Link>
                  <Link href="/entrar?mode=register" className={styles.menuRegister} onClick={closeMenu}><UserPlus aria-hidden="true" /> Criar conta</Link>
                </div>
              </div>
            )}

            {authResolved && canSeeVault && user && !sessionEmail && !canShowOwner && (
              <section className={styles.menuSection} aria-label="Verificação da conta">
                <a href="/admin/controlo?entry=account-recovery" onClick={closeMenu} className={styles.menuLink} data-accent="neutral">
                  <span className={styles.menuIcon}><LogIn aria-hidden="true"/></span>
                  <span className={styles.menuLinkCopy}><strong>Acesso privado do proprietário</strong><small>Entrar com email e palavra-passe</small></span>
                  <ChevronRight className={styles.menuChevron} aria-hidden="true"/>
                </a>
              </section>
            )}
            <nav aria-label="Acessos rápidos do jogador" className={styles.menuSections}>
              {canSeeVault && <section aria-label="As tuas recompensas" className={styles.menuSection}>
                <h3>O meu progresso</h3>
                <div className={styles.menuList}>{playerLinks.map(renderMenuLink)}</div>
              </section>}
              <section aria-label="Competição e jogo" className={styles.menuSection}>
                <h3>Competição e jogo</h3>
                <div className={styles.menuList}>{commonLinks.slice(0, 3).map(renderMenuLink)}</div>
              </section>
              <section aria-label="Comunidade" className={styles.menuSection}>
                <h3>Comunidade</h3>
                <div className={styles.menuList}>{commonLinks.slice(3, 5).map(renderMenuLink)}</div>
              </section>
              <section aria-label="Definições e suporte" className={styles.menuSection}>
                <h3>Definições e suporte</h3>
                <div className={styles.menuList}>{commonLinks.slice(5).map(renderMenuLink)}</div>
              </section>
            </nav>

            {canSeeVault && <div className={styles.menuFooter}>
              <button type="button" className={styles.menuLogout} onClick={() => void handleLogout()} disabled={loggingOut}>
                <LogOut aria-hidden="true" /> {loggingOut ? 'A terminar sessão…' : 'Terminar sessão'}
              </button>
            </div>}
          </div>}
        </div>
      </dialog>
    </header>
  )
}
