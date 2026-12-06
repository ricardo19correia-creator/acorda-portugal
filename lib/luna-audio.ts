'use client'

export type LunaClip = 'hello' | 'a' | 'b' | 'c' | 'd'
const clips: LunaClip[] = ['hello', 'a', 'b', 'c', 'd']
let context: AudioContext | undefined
const decoded = new Map<LunaClip, AudioBuffer>()
let loading: Promise<void> | undefined
let current: AudioBufferSourceNode | undefined
let generation = 0

function getContext() {
  const Audio = window.AudioContext || (window as any).webkitAudioContext
  if (!Audio) throw new Error('O áudio não está disponível neste dispositivo.')
  if (!context || context.state === 'closed') context = new Audio()
  return context!
}

// Call directly from the player's tap, before any async auth/network operation.
export async function activateLunaAudio() {
  const ctx = getContext()
  // Some Android WebViews require a source scheduled within the gesture.
  const wake = ctx.createBufferSource()
  wake.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
  wake.connect(ctx.destination)
  wake.start()
  await Promise.race([ctx.resume(), new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Toca novamente para ativar o som da Luna.')), 2500))])
  if (ctx.state !== 'running') throw new Error('O som está bloqueado. Toca novamente na Luna.')
}

export async function prepareLunaAudio() {
  await activateLunaAudio()
  const ctx = getContext()
  if (decoded.size === clips.length) return
  if (!loading) loading = Promise.all(clips.map(async clip => {
    if (decoded.has(clip)) return
    const response = await fetch('/audio/luna/' + clip + '.wav', {signal: AbortSignal.timeout(6000)})
    if (!response.ok) throw new Error('O áudio da Luna está temporariamente indisponível.')
    const data = await response.arrayBuffer()
    const buffer = await ctx.decodeAudioData(data)
    if (buffer.duration < 1) throw new Error('O áudio da Luna está indisponível.')
    decoded.set(clip, buffer)
  })).then(() => {}).finally(() => { loading = undefined })
  await loading
  if (ctx.state !== 'running') throw new Error('O som está bloqueado neste dispositivo.')
}

export function stopLunaAudio() {
  generation++
  if (current) {
    current.onended = null
    try { current.stop() } catch {}
    current.disconnect()
    current = undefined
  }
}

export async function playLunaAudio(clip: LunaClip, base64: string | undefined, onEnd: () => void) {
  stopLunaAudio()
  const request = generation
  const ctx = getContext()
  if (ctx.state !== 'running') throw new Error('Toca em Ouvir para desbloquear o som.')
  let buffer: AudioBuffer | undefined
  if (base64) {
    try {
      const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
      buffer = await ctx.decodeAudioData(bytes.buffer)
    } catch { /* If generative audio cannot decode, the verified clip still works. */ }
  }
  buffer ||= decoded.get(clip)
  if (request !== generation) return false
  if (!buffer) throw new Error('A mensagem de voz não está disponível.')
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.connect(ctx.destination)
  current = source
  source.onended = () => {
    if (current === source) current = undefined
    source.disconnect()
    if (generation === request) onEnd()
  }
  source.start()
  return true
}
