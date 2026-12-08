export const BUILD_INFO = {
  version: '1.1.3-voz',
  commit: process.env.VERCEL_GIT_COMMIT_SHA || 'local-audit',
  buildDate: '2026-12-08',
  target: process.env.VERCEL_ENV || 'local',
  platform: 'hybrid-web-android',
  firebaseProject: 'desafio-nacional-5fe71',
  presenceSystem: 'ACTIVE',
  operation: 'VOZ-ESTUDIO-NACIONAL',
} as const
