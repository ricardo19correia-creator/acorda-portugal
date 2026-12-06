'use client'

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from 'react'
import { usePathname } from 'next/navigation'
import { MATCH_BED, MATCH_THEME_NAME, matchMusicScale, type MatchMusicStage } from '@/lib/match-presentation'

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

export function MusicControl({ lobby = false, match = false, inline = false }: { lobby?: boolean; match?: boolean; inline?: boolean } = {}) {
  const { isMuted, volume, isPlaying, toggleMute, togglePlay, setVolume } = useAudio()
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  if (!match && !inline && ((pathname === '/') !== lobby || (!lobby && (pathname === '/perfil' || pathname === '/definicoes')))) return null
  return (
    <aside data-match-music-inline={match ? '' : undefined} data-global-music-control={!match && !lobby && !inline ? '' : undefined} className={match || inline ? 'relative z-[35] flex shrink-0 items-center' : lobby ? 'absolute bottom-1 left-0 z-[25] flex flex-col-reverse items-start gap-2' : 'fixed right-[max(.5rem,env(safe-area-inset-right))] top-[calc(env(safe-area-inset-top,0px)+4rem)] z-[70] flex flex-col items-end gap-2'}>
      <button type="button" aria-label={match ? "Controlar som da partida" : "Controlar música"} aria-expanded={open} onClick={() => setOpen(v => !v)} className={match || inline ? "flex h-9 w-9 items-center justify-center rounded-lg border border-amber-200/30 bg-black/40 text-amber-100 focus-visible:outline-2 focus-visible:outline-amber-300" : "flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white shadow-md focus-visible:outline-2 focus-visible:outline-amber-300"}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 9h4l5-4v14l-5-4H3z" />
          {isMuted || !isPlaying || volume === 0 ? <path d="m16 9 6 6m0-6-6 6" /> : <path d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />}
        </svg>
      </button>
      {open && <div className={`w-52 rounded-xl border border-amber-300/25 bg-zinc-950 p-3 text-white shadow-xl ${match || inline ? "absolute top-full right-0 mt-2" : ""}`} onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
        <div className="mb-3 flex items-center justify-between"><span className="text-xs font-bold uppercase">{match ? 'Som da partida' : 'Música do jogo'}</span><button type="button" aria-label="Fechar controlos" onClick={() => setOpen(false)} className="h-8 w-8 rounded-md text-lg">×</button></div>
        <p className="mb-2 text-[11px] text-amber-100/80">{MATCH_THEME_NAME} · Tema oficial</p>
        <div className="flex gap-2">
          <button type="button" onClick={toggleMute} aria-pressed={isMuted} className="min-h-11 flex-1 rounded-lg bg-white/10 text-xs">{isMuted ? 'Ativar som' : 'Silenciar'}</button>
          <button type="button" onClick={togglePlay} className="min-h-11 flex-1 rounded-lg bg-white/10 text-xs">{isPlaying ? 'Pausar' : 'Reproduzir'}</button>
        </div>
        <label className="mt-3 block text-xs">Volume: {Math.round(volume * 100)}%
          <input type="range" min={0} max={100} value={Math.round(volume * 100)} onChange={e => setVolume(Number(e.target.value) / 100)} className="mt-2 block w-full accent-amber-400" />
        </label>
      </div>}
    </aside>
  )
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
    const target = volumeRef.current * matchMusicScale(stageRef.current)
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
    <MusicControl />
  </AudioContext.Provider>
}

const fallbackAudio: AudioContextType = {
  isPlaying: false, isMuted:false, volume:DEFAULT_VOLUME,currentTrackIndex:0,playlist:BGM_PLAYLIST,
  toggleMute:()=>{},togglePlay:()=>{},setVolume:()=>{},playBgm:async()=>{},pauseBgm:()=>{},
  nextTrack:()=>{},prevTrack:()=>{},setTrack:()=>{},setMatchStage:()=>{},
}
export function useAudio() { return useContext(AudioContext) || fallbackAudio }
export default AudioContext
