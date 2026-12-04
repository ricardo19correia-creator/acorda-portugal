import { NextResponse } from 'next/server'
import ANDROID_RELEASE from '@/lib/android-release.json'

export const dynamic = 'force-dynamic'

const UPSTREAM_APK_URL = `https://github.com/ricardo19correia-creator/acorda-portugal/raw/main/downloads/${ANDROID_RELEASE.fileName}`

function redirectToOfficialApk() {
  const response = NextResponse.redirect(UPSTREAM_APK_URL, 307)
  response.headers.set('Cache-Control', 'no-store, max-age=0, must-revalidate')
  return response
}

export async function GET() {
  return redirectToOfficialApk()
}

export async function HEAD() {
  return redirectToOfficialApk()
}
