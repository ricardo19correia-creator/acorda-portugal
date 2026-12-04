'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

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
    <footer className="relative mx-auto w-full max-w-[760px] px-4 pb-2 text-center text-[10px] text-white/75">
      <div className="flex items-center justify-center flex-wrap gap-x-3 gap-y-1">
        <span>🇵🇹 <Link href="/beta" className="hover:text-amber-200">Acorda Portugal Studios</Link> · Beta pública</span>
        <Link href="/termos" className="hover:text-amber-200">Termos</Link>
        <Link href="/ajuda" className="hover:text-amber-200">Ajuda</Link>
      </div>
      <details className="mt-1 text-[10px]">
        <summary className="cursor-pointer text-white/70 hover:text-white">Mais informações</summary>
        <nav aria-label="Rodapé" className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-3 rounded-lg bg-black/75 p-3">
          {LINKS.map(item => <Link key={item.href} href={item.href} className="hover:text-amber-200">{item.label}</Link>)}
          <span>© 2026 Acorda Portugal · Feito com orgulho em Portugal</span>
        </nav>
      </details>
    </footer>
  )
}
