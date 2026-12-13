/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: {
    '/api/luna/call': ['./presenter-runtime/neural/**/*'],
  },
  images: {
    unoptimized: true,
  },
  // Firebase Auth's documented transparent reverse proxy for non-Firebase
  // hosting. Preserve the URL, method and OAuth query string; never redirect
  // the browser back to the technical firebaseapp.com origin.
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: '/__/auth/:path*',
          destination: 'https://desafio-nacional-5fe71.firebaseapp.com/__/auth/:path*',
        },
      ],
      afterFiles: [],
      fallback: [],
    }
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
      },
      {
        source: '/assets/presenter/vasco-studio-v1.webp',
        headers: [{ key: 'Cache-Control', value: 'no-cache, max-age=0, must-revalidate' }],
      },
      {
        source: '/__/auth/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store, max-age=0, must-revalidate' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/downloads/:path*',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/vnd.android.package-archive',
          },
          {
            key: 'Content-Disposition',
            value: 'attachment; filename="acorda-portugal-release.apk"',
          },
          {
            key: 'Cache-Control',
            value: 'no-store, max-age=0, must-revalidate',
          },
        ],
      },
      {
        source: '/videos/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
          {
            key: 'Accept-Ranges',
            value: 'bytes',
          },
        ],
      },
    ]
  },
  async redirects() {
    return [
      { source: '/jogar/royale/:path*', destination: '/jogar', permanent: false },
      { source: '/jogar/treino/:path*', destination: '/jogar', permanent: false },
      { source: '/comunidade/:path*', destination: '/', permanent: false },
      {
        source: '/privacidade',
        destination: '/termos#privacidade',
        permanent: true,
      },
      {
        source: '/privacidade/:path*',
        destination: '/termos#privacidade',
        permanent: true,
      },
      {
        source: '/historia',
        destination: '/ajuda',
        permanent: true,
      },
      {
        source: '/historia/:path*',
        destination: '/ajuda',
        permanent: true,
      },
      {
        source: '/onde-tudo-comecou',
        destination: '/ajuda',
        permanent: true,
      },
      {
        source: '/mapa',
        destination: '/',
        permanent: false,
      },
      {
        source: '/portugal-mapa',
        destination: '/',
        permanent: false,
      },
      {
        source: '/mapa-portugal',
        destination: '/',
        permanent: false,
      },
      {
        source: '/map',
        destination: '/',
        permanent: false,
      },
      {
        source: '/mapa/:path*',
        destination: '/',
        permanent: false,
      },
      {
        source: '/portugal-mapa/:path*',
        destination: '/',
        permanent: false,
      },
    ]
  },
}

export default nextConfig
