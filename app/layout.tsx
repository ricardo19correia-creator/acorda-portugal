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

// Cold start: the film owns the screen until its actual end.
(function() {
  try {
    var params = new URLSearchParams(location.search);
    var nativeApp = /Android.*; wv\\b/i.test(navigator.userAgent) || !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    var home = location.pathname === '/' && !location.hash && Array.from(params.keys()).every(function(key) { return key === 'ap_build'; });
    if (home && navigator.userAgent.indexOf('InviktusNativeIntro/1') === -1 && (nativeApp || !matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      var root = document.documentElement;
      root.classList.add('ap-launch-intro');
      // Use the rendered composition closest to the window. Cover is only
      // enabled when it can crop scenery, never the centered square artwork.
      var ratio = window.innerWidth / Math.max(1, window.innerHeight);
      var format = ratio < 0.75 ? 'portrait' : ratio < 1 ? 'tablet' : 'landscape';
      window.__apLaunchSource = '/videos/inviktus-' + format + '-v5.mp4';
      root.dataset.apLaunchFormat = format;
      // Start downloading the short Android film before the body, game assets,
      // and hydration. A bounded full buffer avoids a network stall mid-intro.
      if (/Android/i.test(navigator.userAgent) && typeof fetch === 'function') {
        var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        window.__apLaunchBuffer = new Promise(function(resolve) {
          var timer = setTimeout(function() {
            if (controller) controller.abort();
            resolve(null);
          }, 3000);
          fetch(window.__apLaunchSource, controller ? { signal:controller.signal, cache:'force-cache' } : { cache:'force-cache' })
            .then(function(response) {
              if (!response.ok || response.status !== 200) throw new Error('Intro unavailable');
              return response.blob();
            }).then(function(blob) {
              clearTimeout(timer);
              resolve(blob.size ? blob : null);
            }).catch(function() {
              clearTimeout(timer);
              resolve(null);
            });
        });
      }
      // Only recover from a missing controller; never time-cut a playing film.
      window.setTimeout(function() {
        if (!root.dataset.apLaunchController) root.classList.remove('ap-launch-intro');
      }, 20000);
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
#ap-launch-screen { display:none; position:fixed; inset:0; width:100vw; height:100vh; height:100dvh; z-index:2147483647; background:#000; overflow:hidden; }
html.ap-launch-intro #ap-launch-screen { display:block; }
html.ap-launch-intro body > :not(#ap-launch-screen) { visibility:hidden !important; }
#ap-launch-screen { background:radial-gradient(ellipse at center,#101525 0%,#03050a 58%,#000 100%); }
#ap-launch-ambient, #ap-launch-ambient-motion { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:.65; filter:blur(36px); transform:scale(1.12); pointer-events:none; }
#ap-launch-ambient-motion { opacity:0; }
html.ap-launch-intro[data-ap-launch-playing="fallback"] #ap-launch-ambient-motion { opacity:.65; }
#ap-launch-video, #ap-launch-poster, #ap-launch-motion { position:absolute; inset:0; width:100%; height:100%; max-width:none; max-height:none; object-fit:contain; object-position:50% 50%; pointer-events:none; }
#ap-launch-video { opacity:1; display:block; }
@media (min-aspect-ratio: 6/13) and (max-aspect-ratio: 3/4) { html[data-ap-launch-format="portrait"] #ap-launch-video { object-fit:cover; } }
@media (min-aspect-ratio: 3/4) and (max-aspect-ratio: 1/1) { html[data-ap-launch-format="tablet"] #ap-launch-video { object-fit:cover; } }
@media (min-aspect-ratio: 1/1) and (max-aspect-ratio: 16/9) { html[data-ap-launch-format="landscape"] #ap-launch-video { object-fit:cover; } }
#ap-launch-poster { opacity:1; z-index:1; }
html.ap-launch-intro #global-background-container *,
html.ap-launch-intro #app-main-layout * { animation-play-state:paused !important; }
html.ap-launch-intro[data-ap-launch-playing="1"] #ap-launch-video { opacity:1; }
html.ap-launch-intro[data-ap-launch-playing="1"] #ap-launch-poster,
html.ap-launch-intro[data-ap-launch-playing="fallback"] #ap-launch-poster { opacity:0; }
#ap-launch-motion { opacity:0; z-index:2; }
html.ap-launch-intro[data-ap-launch-playing="fallback"] #ap-launch-motion { opacity:1; }
#ap-launch-video::-webkit-media-controls { display:none !important; }
#ap-launch-video::-webkit-media-controls-start-playback-button { display:none !important; -webkit-appearance:none; }
#ap-launch-video::-webkit-media-controls-overlay-play-button { display:none !important; -webkit-appearance:none; }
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
        <div id="ap-launch-screen" aria-label="Inviktus Studios">
          <canvas id="ap-launch-ambient" width={8} height={8} aria-hidden="true" />
          <img id="ap-launch-ambient-motion" suppressHydrationWarning alt="" aria-hidden="true" />
          <video id="ap-launch-video" suppressHydrationWarning muted playsInline preload="auto" disablePictureInPicture disableRemotePlayback aria-label="Inviktus Studios — abertura oficial" />
          <img id="ap-launch-poster" src="/videos/inviktus-frame-v4.jpg" fetchPriority="high" alt="" aria-hidden="true" />
          <img id="ap-launch-motion" suppressHydrationWarning alt="" aria-hidden="true" />
        </div>
        <script dangerouslySetInnerHTML={{ __html: `
(function() {
  var root = document.documentElement;
  if (!root.classList.contains('ap-launch-intro')) return;
  var media = document.getElementById('ap-launch-video');
  if (!media) { root.classList.remove('ap-launch-intro'); return; }
  root.dataset.apLaunchController = '1';
  var motion = document.getElementById('ap-launch-motion');
  var ambient = document.getElementById('ap-launch-ambient');
  var ambientMotion = document.getElementById('ap-launch-ambient-motion');
  var ambientContext = ambient && ambient.getContext('2d');
  function sampleAmbient() {
    if (!ambientContext || !media.videoWidth || media.readyState < 2) return;
    try {
      ambientContext.drawImage(media, 0, 0, 8, 8);
    } catch(e) { /* The original foreground video remains available. */ }
  }
  var finished = false, started = false, fallback = false, sourceReady = false, watchdog, fallbackTimer, loadTimer, objectUrl, videoObjectUrl, aborter, frameId;
  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(watchdog); clearTimeout(fallbackTimer); clearTimeout(loadTimer);
    if (aborter) aborter.abort();
    root.classList.remove('ap-launch-intro', 'ap-launch-exit');
    delete root.dataset.apLaunchPlaying;
    delete root.dataset.apLaunchFormat;
    media.pause();
    if (ambientMotion) ambientMotion.removeAttribute('src');
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
    if (frameId != null && typeof media.cancelVideoFrameCallback === "function") media.cancelVideoFrameCallback(frameId);
    document.removeEventListener('visibilitychange', resume);
  }
  function armWatchdog(ms) {
    clearTimeout(watchdog);
    if (!finished && !fallback && !document.hidden) watchdog = setTimeout(useMotion, ms);
  }
  function showVideo() {
    if (finished || fallback || media.paused || media.readyState < 2 || !media.videoWidth) return;
    sampleAmbient();
    if (!started) {
      started = true;
      root.dataset.apLaunchPlaying = '1';
    }
    armWatchdog(6000);
  }
  function useMotion() {
    if (finished || fallback) return;
    fallback = true;
    clearTimeout(watchdog);
    media.pause();
    delete root.dataset.apLaunchPlaying;
    if (!motion) { finish(); return; }
    // Buffer the complete independent animated film before displaying it.
    // No video decoder, user gesture or autoplay policy is involved.
    aborter = typeof AbortController !== 'undefined' ? new AbortController() : null;
    loadTimer = setTimeout(finish, 20000);
    fetch('/videos/inviktus-motion-v4.webp', aborter ? { signal:aborter.signal } : {}).then(function(response) {
      if (!response.ok) throw new Error('Inviktus fallback unavailable');
      return response.blob();
    }).then(function(blob) {
      if (finished) return;
      objectUrl = URL.createObjectURL(blob);
      motion.onload = function() {
        if (finished) return;
        clearTimeout(loadTimer);
        if (ambientMotion) ambientMotion.src = objectUrl;
        root.dataset.apLaunchPlaying = 'fallback';
        // All 8 seconds of the original motion; no looping.
        fallbackTimer = setTimeout(finish, 8000);
      };
      motion.onerror = finish;
      motion.src = objectUrl;
    }).catch(finish);
  }
  function play() {
    if (finished || fallback || !sourceReady || document.hidden) return;
    armWatchdog(7000);
    try {
      var result = media.play();
      if (result && result.catch) result.catch(useMotion);
    } catch(e) { useMotion(); }
  }
  function resume() {
    if (finished || fallback) return;
    if (document.hidden) { clearTimeout(watchdog); return; }
    if (media.ended) { finish(); return; }
    play();
  }
  media.addEventListener('ended', function() { if (!fallback) finish(); });
  media.addEventListener('error', useMotion, { once:true });
  media.addEventListener('playing', function() {
    // Keep the poster above the video until a real frame has been rendered.
    if (!started && frameId == null && typeof media.requestVideoFrameCallback === 'function') {
      frameId = media.requestVideoFrameCallback(function() { frameId = null; showVideo(); });
    } else if (typeof media.requestVideoFrameCallback !== 'function') {
      showVideo();
    }
  });
  media.addEventListener('timeupdate', function() {
    if (media.currentTime > 0) showVideo();
  });
  media.addEventListener('waiting', function() { armWatchdog(6000); });
  media.addEventListener('stalled', function() { armWatchdog(6000); });
  document.addEventListener('visibilitychange', resume);
  media.defaultMuted = true;
  media.muted = true;
  media.playsInline = true;
  media.controls = false;
  media.autoplay = false;
  function setSource(blob) {
    if (finished || fallback || sourceReady) return;
    if (blob) {
      try { videoObjectUrl = URL.createObjectURL(blob); } catch(e) {}
    }
    media.src = videoObjectUrl || window.__apLaunchSource || '/videos/inviktus-android-v4.mp4';
    sourceReady = true;
    play();
  }
  // Start at frame zero from local buffered bytes on Android where possible.
  // On a slow/failed download, retain the bounded streaming + motion fallback.
  var buffered = window.__apLaunchBuffer;
  delete window.__apLaunchBuffer;
  if (buffered) buffered.then(setSource, function() { setSource(null); });
  else setSource(null);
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
