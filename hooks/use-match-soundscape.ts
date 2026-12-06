'use client'
import { useCallback, useEffect, useRef } from 'react'
import { useAudio } from '@/context/AudioContext'
import { useGameTheme } from '@/context/game-theme-context'
import { useGamePreference } from '@/components/settings/GamePreferenceSync'
import { MATCH_CUES, type MatchCue, type MatchMusicStage } from '@/lib/match-presentation'
import { playDefaultCorrect, playDefaultWrong, playVaultLockClick, triggerVaultHaptic } from '@/lib/sound-engine'
import { getGamePreference } from '@/lib/game-preferences'

/** Arena music mix and cues. The single continuous theme returns to menu level on unmount, and no cue
 * competes with the Luna voice call. Equipped paid soundpacks retain their feedback. */
export function useMatchSoundscape(active: boolean, stage: MatchMusicStage) {
  const { setMatchStage, isMuted, volume } = useAudio()
  const { soundpackId, playSound } = useGameTheme()
  const sfx = useGamePreference('sfx')
  const owner = useRef(Symbol('match-soundscape'))
  const bank = useRef<Partial<Record<MatchCue, HTMLAudioElement>>>({})
  const playing = useRef<HTMLAudioElement|null>(null)
  const context = useRef<AudioContext|null>(null)
  const buffers = useRef<Partial<Record<MatchCue,AudioBuffer>>>({})
  const webCue = useRef<{source:AudioBufferSourceNode;gain:GainNode}|null>(null)
  const generation = useRef(0)
  const latest = useRef({ active, isMuted, volume, stage, soundpackId, playSound })
  latest.current = { active, isMuted, volume, stage, soundpackId, playSound }
  const stop = useCallback(() => {
    generation.current++
    if (webCue.current) { try { webCue.current.source.stop(); webCue.current.source.disconnect(); webCue.current.gain.disconnect() } catch {}; webCue.current = null }
    if (playing.current) { playing.current.pause(); playing.current = null }
  }, [])

  useEffect(() => {
    setMatchStage(owner.current, active ? stage : null)
  }, [setMatchStage, active, stage])
  useEffect(() => {
    const token = owner.current
    return () => setMatchStage(token, null)
  }, [setMatchStage])

  useEffect(() => {
    if (!active || typeof Audio === 'undefined') return
    const assets: Partial<Record<MatchCue, HTMLAudioElement>> = {}
    for (const [kind, src] of Object.entries(MATCH_CUES)) {
      const audio = new Audio(src)
      audio.preload = 'auto'
      assets[kind as MatchCue] = audio
    }
    bank.current = assets
    // Decode the original recordings once. The first selection unlocks one
    // Web Audio context, so the delayed reveal works even in strict WebViews.
    let alive = true
    const controller = new AbortController()
    let ctx: AudioContext|null = null
    try {
      const AudioContextConstructor = window.AudioContext || (window as any).webkitAudioContext
      if (AudioContextConstructor) {
        ctx = new AudioContextConstructor()
        context.current = ctx
        const local = ctx!
        for (const [kind,src] of Object.entries(MATCH_CUES)) {
          void fetch(src,{signal:controller.signal}).then(response => {if(!response.ok)throw Error('audio');return response.arrayBuffer()}).then(data=>local.decodeAudioData(data)).then(buffer=>{if(alive)buffers.current[kind as MatchCue]=buffer}).catch(()=>{})
        }
      }
    } catch {}
    return () => {
      alive=false;controller.abort()
      stop()
      for (const audio of Object.values(assets)) { audio.pause(); audio.removeAttribute('src'); audio.load() }
      bank.current = {};buffers.current = {};context.current = null
      if(ctx)void ctx.close().catch(()=>{})
    }
  }, [active, stop])

  useEffect(() => {
    if (!active || isMuted || !sfx || volume === 0 || stage === 'quiet') stop()
    else { if (playing.current) playing.current.volume = Math.min(1, volume * 1.15); if(webCue.current)webCue.current.gain.gain.value=Math.min(1,volume*1.15) }
  }, [active, isMuted, volume, stage, sfx, stop])

  useEffect(() => {
    const visibility = () => { if(document.hidden)stop() }
    document.addEventListener('visibilitychange',visibility)
    return () => document.removeEventListener('visibilitychange',visibility)
  },[stop])

  const playCue = useCallback((kind: MatchCue, lastSecond = false) => {
    const p = latest.current
    if (!p.active || p.stage === 'quiet' || document.hidden) return
    stop()
    const equipped = p.soundpackId.startsWith('soundpack_')
    const allowed = !p.isMuted && p.volume > 0 && getGamePreference('sfx')
    if (equipped && (kind === 'correct' || kind === 'wrong') && allowed) {
      p.playSound(kind === 'correct' && lastSecond ? 'last_second_correct' : kind)
      return
    }
    triggerVaultHaptic(kind === 'correct' ? 'success' : kind === 'lock' ? 'click' : 'lock')
    if (!allowed) return
    const audio = bank.current[kind]
    const ctx = context.current
    const token = generation.current
    const fallback = () => {
      const current = latest.current
      if (document.hidden || !current.active || current.isMuted || current.stage === 'quiet' || current.volume === 0 || !getGamePreference('sfx')) return
      if (kind === 'correct') playDefaultCorrect()
      else if (kind === 'wrong' || kind === 'timeout') playDefaultWrong()
      else playVaultLockClick(1)
    }
    const playMedia = () => {
      if (token !== generation.current || document.hidden) return
      if (!audio) { fallback(); return }
      try {
        audio.currentTime = 0
        audio.volume = Math.min(1, p.volume * 1.15)
        playing.current = audio
        void audio.play().catch(() => {
          if (playing.current === audio) { playing.current = null; fallback() }
        })
      } catch { fallback() }
    }
    if(ctx){
      // Call resume synchronously from the player's tap even if decode is still pending.
      const resumed = ctx.state === 'running' ? Promise.resolve() : ctx.resume()
      const buffer = buffers.current[kind]
      if(buffer){
        const start = () => {
          if(token!==generation.current || document.hidden)return
          if(ctx.state !== 'running'){playMedia();return}
          try {
            const source=ctx.createBufferSource(), gain=ctx.createGain()
            source.buffer=buffer;gain.gain.value=Math.min(1,latest.current.volume*1.15)
            source.connect(gain);gain.connect(ctx.destination);webCue.current={source,gain}
            source.onended=()=>{try{source.disconnect();gain.disconnect()}catch{};if(webCue.current?.source===source)webCue.current=null}
            source.start()
          } catch { playMedia() }
        }
        if(ctx.state==='running')start()
        else void resumed.then(start).catch(playMedia)
        return
      }
      void resumed.catch(()=>{})
    }
    playMedia()
  }, [stop])

  return { playCue, stopCue: stop }
}
