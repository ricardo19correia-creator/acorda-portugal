/** Canonical sections in the persistent game navigation. One destination per slot. */
export const MAIN_NAVIGATION = [
  { id: 'home', label: 'Início', href: '/', aliases: [] },
  { id: 'play', label: 'Jogar', href: '/jogar', aliases: ['/jogo', '/desafio-nacional', '/desafio-visual', '/modo-maluco', '/categorias', '/meu-distrito'] },
  { id: 'ranking', label: 'Ranking', href: '/rankings', aliases: ['/ranking'] },
  { id: 'events', label: 'Eventos', href: '/eventos', aliases: [] },
  { id: 'community', label: 'Comunidade', href: '/comunidade', aliases: [] },
] as const

export type MainNavId = typeof MAIN_NAVIGATION[number]['id']

export function currentMainSection(pathname: string | null): MainNavId | undefined {
  const path = (pathname || '/').replace(/\/+$/, '') || '/'
  return MAIN_NAVIGATION.find(item => [item.href, ...item.aliases].some(route =>
    path === route || (route !== '/' && path.startsWith(`${route}/`))
  ))?.id
}

/** The play hub has its own arena heading, not a desktop SiteHeader. */
export function hasStandalonePlayNavigation(pathname: string | null): boolean {
  return pathname === '/jogar'
}
