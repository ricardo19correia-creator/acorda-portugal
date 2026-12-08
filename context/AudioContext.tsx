'use client'

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from 'react'
import { MATCH_BED, matchMusicScale, type MatchMusicStage } from '@/lib/match-presentation'

export interface AudioContextType {
  isPlaying: boolean
  isMuted: boolean
  volume: number
  currentTrackIndex: number
  playlist: readonly string[]
  toggleMute: () => void
  togglePlay: () => void
  setVolume: (val: number) => void
  playBgm: () => Promise<void>
  pauseBgm: () => void
  nextTrack: () => void
  prevTrack: () => void
  setTrack: (index: number) => void
  setMatchStage: (owner: symbol, stage: MatchMusicStage | null) => void
}

const AudioContext = createContext<AudioContextType | null>(null)

const DEFAULT_VOLUME = 0.30

// One original continuous score, across the entire game. Keep the public
// context shape compatible with older consumers, but there are no track changes.
export const BGM_PLAYLIST: readonly string[] = [MATCH_BED]
const readPref = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const savePref = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch {} }
const enabledPref = () => (readPref('bgm_enabled') ?? readPref('ap_music_enabled')) !== 'false'

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement|null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [volume, setVolumeState] = useState(DEFAULT_VOLUME)
  const enabled = useRef(true)
  const muteRef = useRef(false)
  const volumeRef = useRef(DEFAULT_VOLUME)
  const stageRef = useRef<MatchMusicStage|null>(null)
  const narrationRef = useRef(false)
  const ownerRef = useRef<symbol|null>(null)
  const fadeRef = useRef<number|null>(null)
  const attemptRef = useRef(0)
  const initialized = useRef(false)

  // A real fade, not a restart or instantaneous change of track. In the voice
  // call, silence immediately (even on WebViews that ignore media volume).
  const applyMix = useCallback((instant = false) => {
    const audio = audioRef.current
    if (!audio) return
    if (fadeRef.current !== null) cancelAnimationFrame(fadeRef.current)
    fadeRef.current = null
    const target = volumeRef.current * matchMusicScale(stageRef.current) * (narrationRef.current ? .22 : 1)
    audio.muted = muteRef.current || stageRef.current === 'quiet' || target === 0
    if (instant || audio.muted || audio.paused) { audio.volume = target; return }
    const from = audio.volume, start = performance.now()
    const duration = target < from ? 150 : 620
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - (1-t)*(1-t)
      audio.volume = Math.max(0, Math.min(1, from + (target-from)*eased))
      fadeRef.current = t < 1 ? requestAnimationFrame(tick) : null
    }
    fadeRef.current = requestAnimationFrame(tick)
  }, [])

  const setMatchStage = useCallback((owner: symbol, stage: MatchMusicStage|null) => {
    if(stage === null && ownerRef.current !== owner) return
    if(stageRef.current === stage && ownerRef.current === owner) return
    stageRef.current = stage
    ownerRef.current = stage === null ? null : owner
    applyMix(stage === 'quiet')
  }, [applyMix])

  useEffect(()=>{
    const sync=(event:Event)=>{narrationRef.current=Boolean((event as CustomEvent<boolean>).detail);applyMix()}
    window.addEventListener('ap-presenter-speaking',sync)
    return()=>window.removeEventListener('ap-presenter-speaking',sync)
  },[applyMix])

  const startAudio = useCallback(async () => {
    const audio = audioRef.current
    if(!audio || !enabled.current || document.hidden) return
    const attempt = ++attemptRef.current
    applyMix(audio.paused)
    try {
      await audio.play()
      if (attempt === attemptRef.current) {
        if (!enabled.current || document.hidden) audio.pause()
        setIsPlaying(enabled.current && !audio.paused)
      }
    } catch { if(attempt === attemptRef.current) setIsPlaying(false) }
  }, [applyMix])

  useEffect(() => {
    const audio = audioRef.current
    if(!audio) return
    enabled.current = enabledPref()
    muteRef.current = readPref('bgm_muted') === 'true'
    const saved = readPref('bgm_volume')
    const parsed = saved === null ? DEFAULT_VOLUME : Number(saved)
    volumeRef.current = Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : DEFAULT_VOLUME
    setVolumeState(volumeRef.current)
    setIsMuted(muteRef.current)
    audio.loop = true
    if (!audio.src.endsWith(MATCH_BED)) { audio.src = MATCH_BED; audio.load() }
    initialized.current = true
    applyMix(true)
    void startAudio()
    // Strict Android and browser autoplay: retry only on a real user gesture.
    const gesture = () => { if(enabled.current && audio.paused && !document.hidden) void startAudio() }
    const visibility = () => {
      if(document.hidden) { attemptRef.current++; audio.pause(); setIsPlaying(false) }
      else if(enabled.current) void startAudio()
    }
    const onPlay = () => setIsPlaying(true)
    const onPause = () => setIsPlaying(false)
    window.addEventListener('pointerdown',gesture,{passive:true})
    window.addEventListener('keydown',gesture)
    document.addEventListener('visibilitychange',visibility)
    audio.addEventListener('playing',onPlay)
    audio.addEventListener('pause',onPause)
    return () => {
      initialized.current = false; attemptRef.current++
      audio.pause()
      if (fadeRef.current !== null) cancelAnimationFrame(fadeRef.current)
      window.removeEventListener('pointerdown',gesture)
      window.removeEventListener('keydown',gesture)
      document.removeEventListener('visibilitychange',visibility)
      audio.removeEventListener('playing',onPlay)
      audio.removeEventListener('pause',onPause)
    }
  }, [applyMix,startAudio])

  const playBgm = useCallback(async () => {
    enabled.current = true
    savePref('bgm_enabled','true'); savePref('ap_music_enabled','true')
    if(initialized.current) await startAudio()
  }, [startAudio])
  const pauseBgm = useCallback(() => {
    enabled.current = false; attemptRef.current++
    audioRef.current?.pause(); setIsPlaying(false)
    savePref('bgm_enabled','false'); savePref('ap_music_enabled','false')
  }, [])
  const togglePlay = useCallback(() => {
    if(audioRef.current && !audioRef.current.paused) pauseBgm()
    else void playBgm()
  }, [pauseBgm,playBgm])
  const toggleMute = useCallback(() => {
    muteRef.current = !muteRef.current
    setIsMuted(muteRef.current)
    savePref('bgm_muted',String(muteRef.current))
    applyMix(true)
  }, [applyMix])
  const setVolume = useCallback((val: number) => {
    const clamped = Math.max(0,Math.min(1,val))
    if(!Number.isFinite(clamped))return
    volumeRef.current = clamped;setVolumeState(clamped)
    savePref('bgm_volume',String(clamped));applyMix(true)
  }, [applyMix])

  return <AudioContext.Provider value={{
    isPlaying,isMuted,volume,currentTrackIndex:0,playlist:BGM_PLAYLIST,
    playBgm,pauseBgm,togglePlay,toggleMute,setVolume,setMatchStage,
    nextTrack:()=>{},prevTrack:()=>{},setTrack:()=>{},
  }}>
    <audio ref={audioRef} preload="auto" loop playsInline data-ap-soundtrack="pulso-nacao-v2"/>
    {children}
  </AudioContext.Provider>
}

const fallbackAudio: AudioContextType = {
  isPlaying: false, isMuted:false, volume:DEFAULT_VOLUME,currentTrackIndex:0,playlist:BGM_PLAYLIST,
  toggleMute:()=>{},togglePlay:()=>{},setVolume:()=>{},playBgm:async()=>{},pauseBgm:()=>{},
  nextTrack:()=>{},prevTrack:()=>{},setTrack:()=>{},setMatchStage:()=>{},
}
export function useAudio() { return useContext(AudioContext) || fallbackAudio }
export default AudioContext
