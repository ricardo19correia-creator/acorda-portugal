/** Canonical sections in the persistent game navigation. One destination per slot. */
export const MAIN_NAVIGATION = [
  { id: 'home', label: 'Início', href: '/', aliases: [] },
  { id: 'play', label: 'Jogar', href: '/jogar', aliases: ['/jogo', '/desafio-nacional', '/desafio-visual', '/modo-maluco', '/categorias', '/meu-distrito', '/competicao'] },
  { id: 'ranking', label: 'Ranking', href: '/rankings', aliases: ['/ranking'] },
  { id: 'events', label: 'Eventos', href: '/eventos', aliases: [] },
  { id: 'shop', label: 'Loja', href: '/loja', aliases: [] },
] as const

export type MainNavId = typeof MAIN_NAVIGATION[number]['id']

export function currentMainSection(pathname: string | null): MainNavId | undefined {
  const path = (pathname || '/').replace(/\/+$/, '') || '/'
  return MAIN_NAVIGATION.find(item => [item.href, ...item.aliases].some(route =>
    path === route || (route !== '/' && path.startsWith(`${route}/`))
  ))?.id
}

/**
 * Exact root destinations share the full home HUD. Subpages retain their
 * contextual back button (including shop purchase results and event details).
 */
export function isMainDestination(pathname: string | null): boolean {
  const path = (pathname || '/').replace(/\/+$/, '') || '/'
  return MAIN_NAVIGATION.some(item => item.href === path)
}
