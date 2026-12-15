import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const androidDir = path.join(root, 'android')
const keyFile = path.join(androidDir, 'app', 'acorda-portugal-release.keystore')
// Certificado público da nova assinatura oficial rc.13; nunca substituir pela chave de debug.
const officialSigner = 'b8ad1fccf49ec4e232e5774448cf7e39af4caecf9445074a1b02a7b58924f4a4'
const apk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk')

function androidSdkPath() {
  const local = path.join(androidDir, 'local.properties')
  const property = fs.existsSync(local)
    ? fs.readFileSync(local, 'utf8').match(/^sdk\.dir=(.+)$/m)?.[1]?.trim().replace(/\\([\\: ])/g, '$1')
    : null
  return process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || property
}

function findApksigner() {
  const sdk = androidSdkPath()
  if (!sdk) throw new Error('SDK Android não configurado (ANDROID_HOME ou android/local.properties).')
  const tools = path.join(sdk, 'build-tools')
  for (const version of fs.readdirSync(tools).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))) {
    const jar = path.join(tools, version, 'lib', 'apksigner.jar')
    const aapt = path.join(tools, version, process.platform === 'win32' ? 'aapt.exe' : 'aapt')
    if (fs.existsSync(jar) && fs.existsSync(aapt)) return { signer: jar, aapt }
  }
  throw new Error('Instala Android SDK Build-Tools com apksigner e aapt.')
}

try {
  if (!fs.existsSync(keyFile)) throw new Error('Falta a chave original de assinatura android/app/acorda-portugal-release.keystore. O APK publicado não foi alterado.')
  if (!process.env.ANDROID_STORE_PASSWORD || !process.env.ANDROID_KEY_PASSWORD) {
    throw new Error('Define ANDROID_STORE_PASSWORD e ANDROID_KEY_PASSWORD em ambiente privado.')
  }

  const studioJava = 'C:\\Program Files\\Android\\Android Studio\\jbr'
  const javaHome = process.env.JAVA_HOME || (process.platform === 'win32' && fs.existsSync(studioJava) ? studioJava : '')
  const java = javaHome ? path.join(javaHome, 'bin', process.platform === 'win32' ? 'java.exe' : 'java') : 'java'
  const env = { ...process.env, ...(javaHome ? { JAVA_HOME: javaHome } : {}) }
  const { signer, aapt } = findApksigner()

  // Package the same dedicated screen-format films as the web release.
  execFileSync(process.execPath, [path.join(root, 'build-support', 'prepare-studio-opening.cjs')], { cwd: root, env, stdio: 'inherit' })
  for (const format of ['portrait', 'tablet', 'landscape']) {
    fs.copyFileSync(path.join(root, 'public', 'videos', 'inviktus-' + format + '-native-v7.mp4'),
      path.join(root, 'android', 'app', 'src', 'main', 'res', 'raw', 'inviktus_' + format + '.mp4'))
  }
  execFileSync(process.execPath, [path.join(root, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor'), 'sync', 'android'], { cwd: root, env, stdio: 'inherit' })
  fs.rmSync(apk, { force: true })
  execFileSync(java, ['-classpath', path.join(androidDir, 'gradle', 'wrapper', 'gradle-wrapper.jar'), 'org.gradle.wrapper.GradleWrapperMain', 'assembleRelease'], {
    cwd: androidDir, env, stdio: 'inherit',
  })

  if (!fs.existsSync(apk)) throw new Error('APK release assinado não foi gerado.')
  const verification = execFileSync(java, ['-jar', signer, 'verify', '--print-certs', apk], { env, encoding: 'utf8' })
  const fingerprints = [...verification.matchAll(/^Signer #\d+ certificate SHA-256 digest:\s*([a-f0-9]+)\s*$/gim)].map(match => match[1].toLowerCase())
  if (fingerprints.length !== 1 || fingerprints[0] !== officialSigner) {
    throw new Error('Assinatura diferente do APK oficial. O ficheiro de download foi preservado.')
  }
  // Check the binary manifest, not just the source XML: no release without microphone support.
  const permissions = execFileSync(aapt, ['dump', 'permissions', apk], { env, encoding: 'utf8' })
  for (const permission of ['android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS']) {
    if (!permissions.includes(`'${permission}'`)) {
      throw new Error(`O APK não declara ${permission}. O ficheiro de download foi preservado.`)
    }
  }
  const bytes = fs.readFileSync(apk)
  if (bytes.length > 100 * 1024 * 1024) throw new Error('APK excede o limite de 100 MiB do repositório.')
  const hash = createHash('sha256').update(bytes).digest('hex')
  const gradle = fs.readFileSync(path.join(androidDir, 'app', 'build.gradle'), 'utf8')
  const versionCode = Number(gradle.match(/\bversionCode\s+(\d+)/)?.[1])
  const versionName = gradle.match(/\bversionName\s+["']([^"']+)["']/)?.[1]
  if (!Number.isSafeInteger(versionCode) || versionCode < 13 || !versionName) throw new Error('Versão Android inválida.')
  const fileName = `acorda-portugal-release-rc${versionCode}.apk`
  const destinations = [
    path.join(root, 'downloads', 'acorda-portugal-release.apk'),
    path.join(root, 'public', 'downloads', 'acorda-portugal-release.apk'),
    path.join(root, 'downloads', fileName),
  ]

  for (const destination of destinations) {
    fs.mkdirSync(path.dirname(destination), { recursive: true })
    const temporary = destination + '.tmp'
    fs.writeFileSync(temporary, bytes)
    fs.renameSync(temporary, destination)
    console.log('APK verificado e copiado:', path.relative(root, destination))
  }
  const metadata = { versionCode, versionName, fileName, sizeBytes: bytes.length, sha256: hash }
  const metadataPath = path.join(root, 'lib', 'android-release.json')
  fs.writeFileSync(metadataPath + '.tmp', JSON.stringify(metadata, null, 2) + '\n')
  fs.renameSync(metadataPath + '.tmp', metadataPath)
  console.log('SHA-256:', hash)
  console.log('APK pronto para publicação no GitHub — envia os ficheiros APK e lib/android-release.json no mesmo commit.')
} catch (error) {
  console.error('Lançamento interrompido:', error.message)
  process.exitCode = 1
}
