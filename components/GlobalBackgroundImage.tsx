'use client'

import { usePathname } from 'next/navigation'

/** A dedicated responsive cinematic arena for the lobby. Other game screens keep their official background. */
export function GlobalBackgroundImage() {
  const pathname = usePathname()
  const isHome = pathname === '/'
  const isLobby = isHome || pathname === '/jogar'
  return (
    <div id="global-background-container" aria-hidden="true" className="fixed inset-0 pointer-events-none select-none overflow-hidden" style={{width:'100vw',height:'100dvh',zIndex:0,backgroundColor:'#050706'}}>
      <picture>
        {isLobby && <source media="(min-aspect-ratio: 1/1)" srcSet={isHome ? "/images/lobby-armilar-landscape.webp" : "/images/lobby-arena-landscape.webp"} />}
        <img id="global-background-image" src={isHome ? '/images/lobby-armilar-portrait.webp' : isLobby ? '/images/lobby-arena-portrait.webp' : '/images/desafio-nacional-background.jpg'} alt="" loading="eager" fetchPriority="high" decoding="async" className="absolute inset-0 w-full h-full object-cover object-center block" />
      </picture>
      {isHome && <div aria-hidden="true" className="ap-home-ambient absolute inset-0 pointer-events-none" />}
      <div id="global-background-overlay" className="absolute inset-0 pointer-events-none" style={{background: isLobby ? 'linear-gradient(180deg,rgba(0,8,11,.48) 0%,rgba(0,8,11,.03) 34%,rgba(0,8,11,0) 58%,rgba(0,8,11,.68) 100%)' : 'rgba(5,7,6,.22)'}} />
    </div>
  )
}

export default GlobalBackgroundImage
