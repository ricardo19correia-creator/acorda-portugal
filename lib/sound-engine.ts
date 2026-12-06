// Motor de Áudio & Síntese Procedural do Acorda Portugal
// Suporta Soundpacks de Vozes Tugas, Efeitos Eletroacústicos e Síntese Web Audio sem dependências externas.

import type { SoundpackId } from '@/lib/cosmetics'
import { getGamePreference } from '@/lib/game-preferences'

let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || !isSfxAllowed()) return null
  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
      if (AudioContextClass) {
        audioCtx = new AudioContextClass()
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {})
    }
    return audioCtx
  } catch {
    return null
  }
}

// Síntese de Voz Portuguesa nativa para comentários e falas tugas
export function speakPortuguese(text: string, options: { pitch?: number; rate?: number; volume?: number } = {}) {
  if (typeof window === 'undefined' || !window.speechSynthesis || !getGamePreference('voices')) return
  try {
    window.speechSynthesis.cancel() // Cancel previous queued utterances
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'pt-PT'
    utterance.pitch = options.pitch ?? 1.1
    utterance.rate = options.rate ?? 1.15
    utterance.volume = options.volume ?? 1.0

    const voices = window.speechSynthesis.getVoices()
    const ptVoice = voices.find((v) => v.lang.startsWith('pt-PT') || v.lang.startsWith('pt'))
    if (ptVoice) {
      utterance.voice = ptVoice
    }

    window.speechSynthesis.speak(utterance)
  } catch (e) {
    console.warn('[AUDIO ENGINE] Speech synthesis error:', e)
  }
}

// 1. Som de Apito de Árbitro de Futebol
export function playRefereeWhistle() {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const osc1 = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    const gain = ctx.createGain()

    osc1.type = 'triangle'
    osc2.type = 'sine'
    osc1.frequency.setValueAtTime(2600, ctx.currentTime)
    osc2.frequency.setValueAtTime(2850, ctx.currentTime)

    gain.gain.setValueAtTime(0, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(0.3, ctx.currentTime + 0.05)
    gain.gain.setValueAtTime(0.25, ctx.currentTime + 0.18)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35)

    osc1.connect(gain)
    osc2.connect(gain)
    gain.connect(ctx.destination)

    osc1.start()
    osc2.start()
    osc1.stop(ctx.currentTime + 0.35)
    osc2.stop(ctx.currentTime + 0.35)
  } catch {}
}

// 2. Som de Corneta / Golo Fanfare
export function playStadiumHorn() {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const notes = [392, 523.25, 659.25, 783.99] // G4, C5, E5, G5
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.08)

      gain.gain.setValueAtTime(0, ctx.currentTime + i * 0.08)
      gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + i * 0.08 + 0.04)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.08 + 0.45)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(ctx.currentTime + i * 0.08)
      osc.stop(ctx.currentTime + i * 0.08 + 0.45)
    })
  } catch {}
}

// 3. Som de Brinde de Copos de Vinho (Taberna)
export function playWineClink() {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const frequencies = [2450, 3120, 4200]
    frequencies.forEach((freq) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, ctx.currentTime)

      gain.gain.setValueAtTime(0.3, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start()
      osc.stop(ctx.currentTime + 0.7)
    })
  } catch {}
}

// 4. Som de Acordeão / Taberna Alegre
export function playTavernAccordion() {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const chord = [261.63, 329.63, 392.0, 523.25] // C Major
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, ctx.currentTime)

      gain.gain.setValueAtTime(0, ctx.currentTime)
      gain.gain.linearRampToValueAtTime(0.15, ctx.currentTime + 0.05 + idx * 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start()
      osc.stop(ctx.currentTime + 0.6)
    })
  } catch {}
}

// 5. Som de Sintetizador 80s / Sci-Fi Synthwave
export function playSciFiArpeggio() {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const notes = [440, 554.37, 659.25, 880, 1108.73] // A Major Arpeggio
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()

      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.06)

      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(2000, ctx.currentTime + i * 0.06)
      filter.frequency.exponentialRampToValueAtTime(8000, ctx.currentTime + i * 0.06 + 0.15)

      gain.gain.setValueAtTime(0, ctx.currentTime + i * 0.06)
      gain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + i * 0.06 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.06 + 0.35)

      osc.connect(filter)
      filter.connect(gain)
      gain.connect(ctx.destination)

      osc.start(ctx.currentTime + i * 0.06)
      osc.stop(ctx.currentTime + i * 0.06 + 0.35)
    })
  } catch {}
}

// 6. Som de Chime de Acerto Padrão
export function playDefaultCorrect() {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const notes = [523.25, 659.25, 783.99] // C5, E5, G5
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.07)

      gain.gain.setValueAtTime(0, ctx.currentTime + i * 0.07)
      gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + i * 0.07 + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.07 + 0.4)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(ctx.currentTime + i * 0.07)
      osc.stop(ctx.currentTime + i * 0.07 + 0.4)
    })
  } catch {}
}

// 7. Som de Erro Padrão
export function playDefaultWrong() {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(180, ctx.currentTime)
    osc.frequency.linearRampToValueAtTime(110, ctx.currentTime + 0.28)

    gain.gain.setValueAtTime(0.2, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3)

    osc.connect(gain)
    gain.connect(ctx.destination)

    osc.start()
    osc.stop(ctx.currentTime + 0.3)
  } catch {}
}

// 8. Som de Explosão de Moedas de Ouro
export function playGoldCoinsShower() {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    for (let i = 0; i < 8; i++) {
      const delay = i * 0.05 + Math.random() * 0.04
      const freq = 1200 + Math.random() * 800
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, ctx.currentTime + delay)

      gain.gain.setValueAtTime(0, ctx.currentTime + delay)
      gain.gain.linearRampToValueAtTime(0.15, ctx.currentTime + delay + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.2)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(ctx.currentTime + delay)
      osc.stop(ctx.currentTime + delay + 0.2)
    }
  } catch {}
}

export type SoundEvent =
  | 'correct'
  | 'last_second_correct'
  | 'wrong'
  | 'streak'
  | 'victory'
  | 'defeat'
  | 'coins'

/**
 * Ponto de entrada central para reproduzir efeitos de acordo com o soundpack equipado
 */
export function triggerSoundpackAudio(soundpackId: string | null | undefined, event: SoundEvent) {
  const pack = soundpackId || 'default'
  // Quiz and duel feedback use the same device preference as the daily vault.
  if (event === 'correct' || event === 'last_second_correct') triggerVaultHaptic('click')
  else if (event === 'wrong' || event === 'defeat') triggerVaultHaptic('lock')
  else if (event === 'victory') triggerVaultHaptic('success')

  switch (pack) {
    case 'soundpack_comentador_futebol': {
      if (event === 'correct' || event === 'last_second_correct') {
        playRefereeWhistle()
        playStadiumHorn()
        const phrases =
          event === 'last_second_correct'
            ? ['É GOOOOLO no último segundo!', 'Que golaço monumental!', 'Cravou na hora certa!']
            : ['É GOOOOLO!', 'Que golaço de craque!', 'Direto ao ângulo!']
        const phrase = phrases[Math.floor(Math.random() * phrases.length)]
        setTimeout(() => speakPortuguese(phrase, { pitch: 1.25, rate: 1.25 }), 120)
      } else if (event === 'wrong') {
        playDefaultWrong()
        const phrases = ['Foi ao poste!', 'Passou a rasar a trave!', 'Que perigo! Falhou por pouco!']
        const phrase = phrases[Math.floor(Math.random() * phrases.length)]
        setTimeout(() => speakPortuguese(phrase, { pitch: 1.0, rate: 1.2 }), 100)
      } else if (event === 'streak') {
        playStadiumHorn()
        speakPortuguese('Que jogada fantástica!', { pitch: 1.2, rate: 1.2 })
      } else if (event === 'victory') {
        playRefereeWhistle()
        playStadiumHorn()
        speakPortuguese('Vitória épica de Portugal!', { pitch: 1.2, rate: 1.15 })
      }
      break
    }

    case 'soundpack_taberna_antiga': {
      if (event === 'correct' || event === 'last_second_correct') {
        playWineClink()
        playTavernAccordion()
        const phrases = ['Saúde, carago!', 'À nossa!', 'Assim é que se responde!', 'Ora viva!']
        const phrase = phrases[Math.floor(Math.random() * phrases.length)]
        setTimeout(() => speakPortuguese(phrase, { pitch: 0.95, rate: 1.1 }), 120)
      } else if (event === 'wrong') {
        playDefaultWrong()
        const phrases = ['Ai valha-me Deus!', 'Foi ao lado!', 'Para a próxima acertas!']
        const phrase = phrases[Math.floor(Math.random() * phrases.length)]
        setTimeout(() => speakPortuguese(phrase, { pitch: 0.9, rate: 1.05 }), 100)
      } else if (event === 'streak') {
        playWineClink()
        playTavernAccordion()
        speakPortuguese('Mais uma rodada para a mesa!', { pitch: 0.95, rate: 1.1 })
      } else if (event === 'victory') {
        playWineClink()
        playTavernAccordion()
        speakPortuguese('Viva o grande campeão!', { pitch: 1.0, rate: 1.1 })
      }
      break
    }

    case 'soundpack_scifi_80s': {
      if (event === 'correct' || event === 'last_second_correct') {
        playSciFiArpeggio()
      } else if (event === 'wrong') {
        playDefaultWrong()
      } else if (event === 'streak') {
        playSciFiArpeggio()
        playGoldCoinsShower()
      } else if (event === 'victory') {
        playSciFiArpeggio()
        playGoldCoinsShower()
      }
      break
    }

    default: {
      if (event === 'correct' || event === 'last_second_correct') {
        playDefaultCorrect()
      } else if (event === 'wrong') {
        playDefaultWrong()
      } else if (event === 'coins') {
        playGoldCoinsShower()
      } else if (event === 'streak') {
        playDefaultCorrect()
        playGoldCoinsShower()
      }
      break
    }
  }
}

// 10. Som de Reação / Emote Rápido Pop & Chime para Duelos 1v1
export function playEmoteSound(labelOrText?: string) {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const t = ctx.currentTime
    const osc1 = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    const gain = ctx.createGain()

    osc1.type = 'sine'
    osc2.type = 'triangle'

    // Dual-tone ascending pop chime (E5 -> B5 -> E6)
    osc1.frequency.setValueAtTime(659.25, t)
    osc1.frequency.exponentialRampToValueAtTime(1318.51, t + 0.12)

    osc2.frequency.setValueAtTime(987.77, t)
    osc2.frequency.exponentialRampToValueAtTime(1975.53, t + 0.12)

    gain.gain.setValueAtTime(0.01, t)
    gain.gain.linearRampToValueAtTime(0.28, t + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35)

    osc1.connect(gain)
    osc2.connect(gain)
    gain.connect(ctx.destination)

    osc1.start(t)
    osc2.start(t)
    osc1.stop(t + 0.35)
    osc2.stop(t + 0.35)
  } catch (e) {}
}

// 11. Função de Áudio Genérica para Efeitos Sonoros
export function playSound(soundName?: string) {
  playEmoteSound(soundName)
}

// ==========================================
// 🔐 EFEITOS SONOROS & HÁPTICA DO COFRE DIÁRIO
// ==========================================

export function isSfxAllowed(): boolean {
  return typeof window !== 'undefined' && getGamePreference('sfx')
}

export function isHapticsAllowed(): boolean {
  return typeof window !== 'undefined' && getGamePreference('haptics')
}

/**
 * Vibração háptica tátil para dispositivos móveis
 */
export function triggerVaultHaptic(pattern: 'click' | 'lock' | 'burst' | 'success') {
  if (!isHapticsAllowed() || typeof navigator === 'undefined' || !('vibrate' in navigator)) return
  try {
    switch (pattern) {
      case 'click':
        navigator.vibrate(30)
        break
      case 'lock':
        navigator.vibrate([40, 30, 40])
        break
      case 'burst':
        navigator.vibrate([60, 40, 100])
        break
      case 'success':
        navigator.vibrate([80, 50, 120, 60, 200])
        break
    }
  } catch {}
}

// A short, original cinematic soundscape for the vault; each layer is quiet
// enough to sum safely, with no external downloads or timers after unmount.
function vaultTone(ctx:AudioContext, at:number, duration:number, startHz:number, endHz:number, level:number, type:OscillatorType='sine', cutoff=4000) {
  const osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter()
  osc.type=type;osc.frequency.setValueAtTime(startHz,at);osc.frequency.exponentialRampToValueAtTime(endHz,at+duration*.76)
  filter.type='lowpass';filter.frequency.value=cutoff;filter.Q.value=.7
  gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(level,at+Math.min(.075,duration*.18));gain.gain.exponentialRampToValueAtTime(.0001,at+duration)
  osc.connect(filter);filter.connect(gain);gain.connect(ctx.destination)
  osc.onended=()=>{osc.disconnect();filter.disconnect();gain.disconnect()};osc.start(at);osc.stop(at+duration+.01)
}
function vaultMetal(ctx:AudioContext, at:number, duration:number, frequency:number, volume:number, lowpass=false) {
  const size=Math.max(1,Math.floor(ctx.sampleRate*duration)),buffer=ctx.createBuffer(1,size,ctx.sampleRate),samples=buffer.getChannelData(0)
  for(let i=0;i<size;i++){const f=i/size;samples[i]=(Math.random()*2-1)*Math.pow(1-f,2)}
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
  source.buffer=buffer;filter.type=lowpass?'lowpass':'bandpass';filter.frequency.value=frequency;filter.Q.value=lowpass?.9:2.5
  gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(volume,at+.008);gain.gain.exponentialRampToValueAtTime(.0001,at+duration)
  source.connect(filter);filter.connect(gain);gain.connect(ctx.destination);source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect()};source.start(at)
}
export function playVaultButtonClick() {
  const ctx=getAudioContext();if(!ctx)return
  try {const t=ctx.currentTime;vaultTone(ctx,t,.14,220,70,.15);vaultMetal(ctx,t,.11,1600,.08);vaultTone(ctx,t+.035,.18,659,620,.045,'triangle')}catch{}
}
export function playVaultMechanismHum() {
  const ctx=getAudioContext();if(!ctx)return
  try {
    const t=ctx.currentTime;vaultTone(ctx,t,1.05,43,82,.12);vaultTone(ctx,t,1.05,84,159,.075,'sawtooth',420);vaultMetal(ctx,t+.05,.88,420,.08,true)
    for(let n=0;n<4;n++)vaultMetal(ctx,t+n*.17,.09,1050+n*120,.045)
  }catch{}
}
export function playVaultLockClick(lockIndex:number) {
  const ctx=getAudioContext();if(!ctx)return
  try {
    const t=ctx.currentTime,base=260+lockIndex*105
    vaultTone(ctx,t,.23,108,46,.18);vaultMetal(ctx,t,.13,650+lockIndex*200,.105)
    vaultMetal(ctx,t+.045,.16,2200+lockIndex*300,.08)
    vaultTone(ctx,t+.055,.27,base*2,base*2,.045,'triangle')
    if(lockIndex===3)vaultTone(ctx,t+.12,.35,980,1100,.04)
  }catch{}
}
export function playVaultLightBurst() {
  const ctx=getAudioContext();if(!ctx)return
  try {
    const t=ctx.currentTime;vaultTone(ctx,t,.85,82,34,.16);vaultMetal(ctx,t,.77,460,.1,true)
    vaultTone(ctx,t+.07,1.1,196,783,.075,'triangle');vaultTone(ctx,t+.19,1.0,294,1175,.055)
    for(let n=0;n<5;n++)vaultTone(ctx,t+.23+n*.09,.53,523.25*Math.pow(2,n/5),523.25*Math.pow(2,n/5),.035,'triangle')
  }catch{}
}
export function playVaultRewardFanfare(kind:'acordas'|'aid'='acordas', special=false) {
  const ctx=getAudioContext();if(!ctx)return
  try {
    const t=ctx.currentTime,notes=[261.63,392,523.25,659.25,783.99,1046.5]
    vaultTone(ctx,t,.9,65.41,65.41,.10)
    notes.forEach((f,i)=>{vaultTone(ctx,t+i*.085,.92,f,f,.067,'triangle');vaultTone(ctx,t+i*.085,.63,f*2,f*2,.025)})
    for(const f of [261.63,329.63,392,523.25])vaultTone(ctx,t+.37,1.12,f,f,.032,'sine')
    if(kind==='acordas')for(let i=0;i<8;i++){vaultMetal(ctx,t+.25+i*.065,.18,2400+(i%4)*420,.037);vaultTone(ctx,t+.25+i*.065,.21,1300+(i%4)*190,1050+(i%4)*190,.019,'triangle')}
    else for(let i=0;i<3;i++)vaultTone(ctx,t+.36+i*.13,.5,880+i*220,1175+i*220,.035)
    if(special){vaultTone(ctx,t+.62,.85,1046.5,1046.5,.04,'triangle');vaultTone(ctx,t+.78,.8,1318.51,1318.51,.028)}
  }catch{}
}

/**
 * 6. Desmaterialização / Saída Elegante do Cofre da Cena
 */
export function playVaultExitHum() {
  if (!isSfxAllowed()) return
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(480, t)
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.6)

    gain.gain.setValueAtTime(0.2, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.65)
  } catch {}
}


