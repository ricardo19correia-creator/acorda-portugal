'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import styles from '@/components/home/Lobby.module.css'

const LINKS = [
  { label: 'Jogar', href: '/jogar' }, { label: 'App Android', href: '/download' },
  { label: 'Rankings', href: '/rankings' }, { label: 'Categorias', href: '/categorias' },
  { label: 'Comunidade', href: '/comunidade' }, { label: 'Beta', href: '/beta' },
  { label: 'Eventos', href: '/eventos' }, { label: 'Explorar & Sobre', href: '/explorar' },
  { label: 'Loja', href: '/loja' }, { label: 'Termos & Privacidade', href: '/termos' },
  { label: 'Central de Ajuda', href: '/ajuda' },
]

export function SiteFooter() {
  const pathname = usePathname()
  if (pathname !== '/') return null
  return (
    <footer className={styles.footer}>
      <span className={styles.footerBrand}>🇵🇹 <Link href="/beta" className="hover:text-amber-200">Acorda Portugal Studios</Link> · Beta pública</span>
      <details className={styles.footerDetails}>
        <summary>Mais informações</summary>
        <nav aria-label="Rodapé" className={styles.footerLinks}>
          {LINKS.map(item => <Link key={item.href} href={item.href} className="hover:text-amber-200">{item.label}</Link>)}
          <span>© 2026 Acorda Portugal · Feito com orgulho em Portugal</span>
        </nav>
      </details>
    </footer>
  )
}
