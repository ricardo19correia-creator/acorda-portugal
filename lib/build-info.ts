export const BUILD_INFO = {
  version: '1.0.1-audit.1',
  commit: process.env.VERCEL_GIT_COMMIT_SHA || 'local-audit',
  buildDate: '2026-12-06',
  target: process.env.VERCEL_ENV || 'local',
  platform: 'hybrid-web-android',
  firebaseProject: 'desafio-nacional-5fe71',
  presenceSystem: 'ACTIVE',
  operation: 'PORTUGAL-2150',
} as const
