import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const android = path.join(root, 'android')
const key = path.join(android, 'app', 'acorda-portugal-release.keystore')
const aab = path.join(android, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab')
const expectedSigner = 'b8ad1fccf49ec4e232e5774448cf7e39af4caecf9445074a1b02a7b58924f4a4'
try {
  if (!fs.existsSync(key)) throw new Error('Falta a chave privada oficial de assinatura.')
  if (!process.env.ANDROID_STORE_PASSWORD || !process.env.ANDROID_KEY_PASSWORD) throw new Error('Configura as passwords de assinatura em ambiente privado.')
  const studioJava = 'C:\\Program Files\\Android\\Android Studio\\jbr'
  const home = process.env.JAVA_HOME || (process.platform === 'win32' && fs.existsSync(studioJava) ? studioJava : '')
  const tool = name => home ? path.join(home, 'bin', name + (process.platform === 'win32' ? '.exe' : '')) : name
  const env = { ...process.env, ...(home ? { JAVA_HOME: home } : {}) }
  // Package the same dedicated screen-format films as the web release.
  execFileSync(process.execPath, [path.join(root, 'build-support', 'prepare-studio-opening.cjs')], { cwd: root, env, stdio: 'inherit' })
  for (const format of ['portrait', 'tablet', 'landscape']) {
    fs.copyFileSync(path.join(root, 'public', 'videos', 'inviktus-' + format + '-native-v7.mp4'),
      path.join(root, 'android', 'app', 'src', 'main', 'res', 'raw', 'inviktus_' + format + '.mp4'))
  }
  execFileSync(process.execPath, [path.join(root, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor'), 'sync', 'android'], { cwd: root, env, stdio: 'inherit' })
  fs.rmSync(aab, { force: true })
  execFileSync(tool('java'), ['-classpath', path.join(android, 'gradle', 'wrapper', 'gradle-wrapper.jar'), 'org.gradle.wrapper.GradleWrapperMain', 'bundleRelease'], { cwd: android, env, stdio: 'inherit' })
  if (!fs.existsSync(aab) || !fs.statSync(aab).size) throw new Error('AAB não gerado.')
  const verified = execFileSync(tool('jarsigner'), ['-J-Duser.language=en', '-J-Duser.country=US', '-verify', aab], { env, encoding: 'utf8' })
  if (!/jar verified\./i.test(verified) || /jar is unsigned/i.test(verified)) throw new Error('AAB não possui assinatura verificável.')
  const cert = execFileSync(tool('keytool'), ['-J-Duser.language=en', '-J-Duser.country=US', '-printcert', '-jarfile', aab], { env, encoding: 'utf8' })
  const digests = [...cert.matchAll(/SHA256:\s*([A-F0-9:]+)/gi)].map(m => m[1].replace(/:/g, '').toLowerCase())
  if (digests.length !== 1 || digests[0] !== expectedSigner) throw new Error('Certificado diferente da assinatura oficial; confirma a upload key no Play Console.')
  console.log('AAB assinado:', path.relative(root, aab))
  console.log('SHA-256:', createHash('sha256').update(fs.readFileSync(aab)).digest('hex'))
  console.log('AAB ainda requer validação no Play Console; não foi publicado automaticamente.')
} catch (error) {
  console.error('AAB não aprovado:', error.message)
  process.exitCode = 1
}
