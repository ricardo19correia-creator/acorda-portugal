import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Space_Grotesk, Inter } from 'next/font/google'
import { AuthProvider } from '@/components/auth-provider'
import { EconomyProvider } from '@/context/economy-context'
import { GameThemeProvider } from '@/context/game-theme-context'
import { AudioProvider } from '@/context/AudioContext'
import DeepLinkHandler from '@/components/DeepLinkHandler'
import { GlobalBackgroundImage } from '@/components/GlobalBackgroundImage'
import { MobileBottomBar } from '@/components/navigation/MobileBottomBar'
import { ArenaLayoutSync } from '@/components/navigation/ArenaLayoutSync'
import { AndroidImmersiveMode } from '@/components/navigation/AndroidImmersiveMode'
import { GamePreferenceSync } from '@/components/settings/GamePreferenceSync'
import { RouteTracker } from '@/components/navigation/RouteTracker'
import { AvatarPreviewProvider } from '@/components/ui/AvatarPreview'
import { FreshVersionGate } from '@/components/startup/FreshVersionGate'
import { BUILD_INFO } from '@/lib/build-info'
import './globals.css'

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
})

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
})

export const metadata: Metadata = {
  metadataBase: new URL('https://acordaportugal.pt'),
  title: 'Acorda Portugal — Desafio Nacional',
  description:
    'Acorda Portugal — Desafio Nacional. Joga, compete, participa e descobre uma nova experiência nacional portuguesa.',
  alternates: {
    canonical: 'https://acordaportugal.pt/',
  },
  icons: {
    icon: [
      { url: '/icon.png', type: 'image/png' },
    ],
    shortcut: '/icon.png',
    apple: [
      { url: '/icon.png', type: 'image/png' },
    ],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'pt_PT',
    url: 'https://acordaportugal.pt/',
    siteName: 'Acorda Portugal — Desafio Nacional',
    title: 'Acorda Portugal — Desafio Nacional',
    description:
      'Acorda Portugal — Desafio Nacional. Joga, compete, participa e descobre uma nova experiência nacional portuguesa.',
    images: [
      {
        url: 'https://acordaportugal.pt/logo-oficial.png',
        width: 512,
        height: 512,
        alt: 'Acorda Portugal — Desafio Nacional',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Acorda Portugal — Desafio Nacional',
    description:
      'Acorda Portugal — Desafio Nacional. Joga, compete, participa e descobre uma nova experiência nacional portuguesa.',
    images: ['https://acordaportugal.pt/logo-oficial.png'],
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'dark',
  themeColor: '#050706',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-PT" suppressHydrationWarning className={`dark ${spaceGrotesk.variable} ${inter.variable}`}>
      <head>
        {/* Dados Estruturados Schema.org para Google (WebSite & Organization) */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'WebSite',
              name: 'Acorda Portugal — Desafio Nacional',
              alternateName: 'Acorda Portugal',
              url: 'https://acordaportugal.pt/',
            }),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'Organization',
              name: 'Acorda Portugal — Desafio Nacional',
              alternateName: 'Acorda Portugal',
              url: 'https://acordaportugal.pt/',
              logo: 'https://acordaportugal.pt/logo-oficial.png',
            }),
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
(function() {
  try {
    var p = window.location.pathname.toLowerCase();
    var s = window.location.search.toLowerCase();
    var isJogar = p === '/jogar' || p === '/jogo';
    var hasMatchParam = s.indexOf('cat=') !== -1 || s.indexOf('category=') !== -1 || s.indexOf('game=') !== -1 || s.indexOf('tema=') !== -1 || s.indexOf('district=') !== -1 || s.indexOf('city=') !== -1 || s.indexOf('distrito=') !== -1 || s.indexOf('cidade=') !== -1 || s.indexOf('gameid=') !== -1;
    var isDuelo = p === '/jogar/duelo' && s.indexOf('id=') !== -1;
    if ((isJogar && hasMatchParam) || isDuelo) {
      document.documentElement.classList.add('ap-arena-match');
    } else {
      document.documentElement.classList.remove('ap-arena-match');
    }
  } catch(e) {}
})();

// The approved Inviktus film is the only branded cold-start screen.
(function() {
  try {
    if (location.pathname === '/' && !location.search && !location.hash && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      var root = document.documentElement;
      root.classList.add('ap-launch-intro');
      // Bound the delay even if the body or JavaScript chunks arrive late.
      window.setTimeout(function() {
        if (!root.dataset.apLaunchPlaying) root.classList.remove('ap-launch-intro', 'ap-launch-exit');
      }, 2500);
      window.setTimeout(function() {
        root.classList.remove('ap-launch-intro', 'ap-launch-exit');
        var video = document.getElementById('ap-launch-video');
        if (video) video.pause();
      }, 11000);
    }
  } catch(e) {}
})();

// Auto-recuperação transparente e silenciosa de novas versões e chunks em produção
(function() {
  try {
    window.addEventListener('error', function(event) {
      var msg = (event && (event.message || (event.error && event.error.message)) || '').toLowerCase();
      if (msg.indexOf('loading chunk') !== -1 || msg.indexOf('chunkloaderror') !== -1 || msg.indexOf('failed to fetch dynamically imported module') !== -1 || msg.indexOf('failed to load module script') !== -1) {
        var key = 'ap_chunk_reload_ts';
        var last = sessionStorage.getItem(key);
        var now = Date.now();
        if (!last || (now - parseInt(last, 10)) > 20000) {
          sessionStorage.setItem(key, String(now));
          window.location.reload();
        }
      }
    });
  } catch(e) {}
})();
            `,
          }}
        />
        <style
          dangerouslySetInnerHTML={{
            __html: `
html.ap-launch-intro, html.ap-launch-intro body { background:#000 !important; overflow:hidden !important; }
#ap-launch-screen { display:none; position:fixed; inset:0; z-index:2147483647; background:#000; overflow:hidden; }
html.ap-launch-intro #ap-launch-screen { display:block; }
html.ap-launch-intro body > :not(#ap-launch-screen) { visibility:hidden !important; }
#ap-launch-video { width:100%; height:100%; object-fit:contain; background:#000; display:block; }
html.ap-arena-match,
html.ap-arena-match body {
  overflow: hidden !important;
  height: 100dvh !important;
  max-height: 100dvh !important;
  touch-action: manipulation;
}
html.ap-arena-match #app-main-layout {
  padding-bottom: 0 !important;
  min-height: 100dvh !important;
  height: 100dvh !important;
  max-height: 100dvh !important;
  overflow: hidden !important;
}
html.ap-arena-match #global-background-container,
html.ap-arena-match #global-background-video,
html.ap-arena-match #global-background-image,
html.ap-arena-match #global-background-overlay,
html.ap-arena-match #mobile-bottom-dock {
  display: none !important;
  visibility: hidden !important;
  opacity: 0 !important;
  pointer-events: none !important;
}
            `,
          }}
        />
      </head>
      <body className="relative min-h-screen bg-[#050706] text-zinc-100 antialiased overflow-x-hidden">
        {/* Start the film with the initial HTML, without waiting for React hydration. */}
        <div id="ap-launch-screen" aria-label="Inviktus Studio">
          <video id="ap-launch-video" suppressHydrationWarning playsInline preload="auto" disablePictureInPicture aria-label="Inviktus Studio — abertura oficial" />
        </div>
        <script dangerouslySetInnerHTML={{ __html: `
(function() {
  var root = document.documentElement;
  if (!root.classList.contains('ap-launch-intro')) return;
  var media = document.getElementById('ap-launch-video');
  if (!media) { root.classList.remove('ap-launch-intro'); return; }
  var finished = false, started = false, startTimer, stallTimer, maxTimer;
  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(startTimer); clearTimeout(stallTimer); clearTimeout(maxTimer);
    media.pause();
    root.classList.remove('ap-launch-intro', 'ap-launch-exit');
    delete root.dataset.apLaunchPlaying;
    window.removeEventListener('pageshow', pageShow);
  }
  function pageShow(event) { if (event.persisted) finish(); }
  media.addEventListener('ended', finish, { once:true });
  media.addEventListener('error', finish, { once:true });
  media.addEventListener('playing', function() {
    if (finished) return;
    clearTimeout(stallTimer);
    if (!started) {
      started = true;
      root.dataset.apLaunchPlaying = '1';
      clearTimeout(startTimer);
      maxTimer = setTimeout(finish, 9000);
    }
  });
  media.addEventListener('waiting', function() {
    if (started && !finished) {
      clearTimeout(stallTimer);
      stallTimer = setTimeout(finish, 900);
    }
  });
  window.addEventListener('pageshow', pageShow);
  startTimer = setTimeout(finish, 2000);
  media.src = '/videos/inviktus-studio-cinematic-3d.mp4';
  function tryMuted() {
    if (finished) return;
    media.muted = true;
    var retry = media.play();
    if (retry && retry.catch) retry.catch(finish);
  }
  try {
    var playback = media.play();
    if (playback && playback.catch) playback.catch(tryMuted);
  } catch(e) { tryMuted(); }
})();
        ` }} />
        {/* 0 → IMAGEM DE FUNDO GLOBAL OFICIAL (IMEDIATO, PERSISTENTE E EM Z-INDEX: 0) */}
        <GlobalBackgroundImage />

        <AuthProvider>
          <EconomyProvider>
            <AndroidImmersiveMode />
            <GamePreferenceSync />
            <FreshVersionGate commit={BUILD_INFO.commit}/>
            <DeepLinkHandler />
            <RouteTracker />
            <ArenaLayoutSync />
            <GameThemeProvider>
              <AudioProvider>
                <AvatarPreviewProvider>
                  <div id="app-main-layout" className="relative z-10 min-h-screen flex flex-col">
                    {children}
                  </div>
                  <MobileBottomBar />
                </AvatarPreviewProvider>
              </AudioProvider>
            </GameThemeProvider>
          </EconomyProvider>
        </AuthProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
