import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'pt.acordaportugal.app',
  appName: 'Acorda Portugal — Desafio Nacional',
  webDir: 'android-web',
  appendUserAgent: 'InviktusNativeIntro/1',
  // Start immersed before JavaScript or the first web route loads.
  plugins: {
    SystemBars: {
      hidden: true,
      style: 'DARK',
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover'
    }
  },
  server: {
    url: 'https://acordaportugal.pt',
    cleartext: false
  }
};

export default config;