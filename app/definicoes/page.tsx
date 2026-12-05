'use client'

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Settings, Volume2, VolumeX, Smartphone, Shield, FileText, LogOut, User, Edit3, RefreshCw, Music, Film, Zap, ChevronRight, SkipBack, SkipForward, CheckCircle2 } from 'lucide-react'
import { Capacitor } from '@capacitor/core'
import { useAuth } from '@/components/auth-provider'
import { useAudio } from '@/context/AudioContext'
import { performLogout } from '@/lib/auth-helpers'
import { SiteHeader } from '@/components/site-header'
import { UserAvatar } from '@/components/user-avatar'
import { getGamePreference, setGamePreference, type GamePreference } from '@/lib/game-preferences'
import { useGamePreference } from '@/components/settings/GamePreferenceSync'
import { triggerVaultHaptic } from '@/lib/sound-engine'
import styles from '@/components/settings/PlayerConsole.module.css'

function Toggle({ label, checked, onChange, disabled = false }: { label: string; checked: boolean; onChange: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled} onClick={onChange} className={styles.toggle}>
      <span>{checked ? 'Ligado' : 'Desligado'}</span><i aria-hidden="true" />
    </button>
  )
}

function Section({ icon: Icon, number, title, note, children }: { icon: typeof Settings; number: string; title: string; note: string; children: React.ReactNode }) {
  return <section className={styles.settingsSection}><header className={styles.sectionHeading}><div className={styles.sectionIcon}><Icon aria-hidden="true" /></div><div><span className={styles.kicker}>SISTEMA {number}</span><h2>{title}</h2><p>{note}</p></div></header>{children}</section>
}

function Row({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <div className={styles.settingRow}><div><h3>{title}</h3><p>{description}</p></div>{children}</div>
}

export default function DefinicoesPage() {
  const { user, profile, authResolved, retryProfile } = useAuth()
  const { isPlaying, isMuted, volume, currentTrackIndex, playlist, playBgm, pauseBgm, toggleMute, setVolume, nextTrack, prevTrack } = useAudio()
  const reducedMotion = useGamePreference('reducedMotion')
  const sfx = useGamePreference('sfx')
  const voices = useGamePreference('voices')
  const haptics = useGamePreference('haptics')
  const [vibrationSupport, setVibrationSupport] = useState<'checking' | 'supported' | 'unsupported' | 'old-apk'>('checking')
  const [notice, setNotice] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [audioBusy, setAudioBusy] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  useEffect(() => {
    let live = true
    const supportsVibration = typeof navigator.vibrate === 'function'
    if (Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('App')) {
      void import('@capacitor/app').then(({ App }) => App.getInfo()).then(info => {
        if (live) setVibrationSupport(Number(info.build) <= 13 ? 'old-apk' : supportsVibration ? 'supported' : 'unsupported')
      }).catch(() => { if (live) setVibrationSupport('unsupported') })
    } else setVibrationSupport(supportsVibration ? 'supported' : 'unsupported')
    return () => { live = false }
  }, [])

  const showNotice = (message: string) => {
    setNotice(message)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setNotice(''), 3500)
  }
  const togglePreference = (key: GamePreference) => {
    const next = !getGamePreference(key)
    if (!setGamePreference(key, next)) { showNotice('Não foi possível guardar a preferência neste dispositivo.'); return }
    if (key === 'haptics' && next) triggerVaultHaptic('click')
    showNotice('Preferência guardada neste dispositivo.')
  }
  const toggleMusic = async () => {
    if (audioBusy) return
    setAudioBusy(true)
    try { if (isPlaying) pauseBgm(); else await playBgm() } finally { setAudioBusy(false) }
  }
  const logout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try { await performLogout('/') } catch { showNotice('Não foi possível terminar sessão. Tenta novamente.') } finally { setLoggingOut(false); setConfirmLogout(false) }
  }

  return (
    <main className={styles.screen} data-player-console="settings">
      <div className={styles.headerWrap}><SiteHeader /></div>
      <div className={styles.settingsContent}>
        <div className={styles.settingsHero}>
          <div className={styles.settingsEmblem}><Settings aria-hidden="true" /></div>
          <div><p className={styles.kicker}>CENTRO DE COMANDO · PORTUGAL</p><h1>Definições</h1><p>Personaliza a tua experiência de jogo.</p></div>
        </div>
        <div role="status" aria-live="polite" className={styles.noticeArea}>{notice && <span><CheckCircle2 size={16} aria-hidden="true" />{notice}</span>}</div>
        <div className={styles.settingsGrid}>
          <Section number="01" title="Visual e desempenho" note="A arena ao teu ritmo." icon={Film}>
            <Row title="Fundo oficial em HD" description="Arte estática otimizada para fluidez e bateria."><span className={styles.statusChip}>HD · Oficial</span></Row>
            <Row title="Reduzir animações" description="Limita movimentos, transições e efeitos decorativos do jogo."><Toggle label="Reduzir animações" checked={reducedMotion} onChange={() => togglePreference('reducedMotion')} /></Row>
          </Section>
          <Section number="02" title="Áudio e efeitos" note="Controlos independentes para música, som e voz." icon={Volume2}>
            <Row title="Música de fundo" description={`Faixa ${currentTrackIndex + 1} de ${playlist.length}`}><Toggle label="Música de fundo" checked={isPlaying} disabled={audioBusy} onChange={toggleMusic} /></Row>
            <div className={styles.audioConsole}>
              <div className={styles.audioButtons}><button type="button" aria-label="Faixa anterior" onClick={prevTrack}><SkipBack /></button><button type="button" aria-label={isMuted ? 'Ativar som da música' : 'Silenciar música'} aria-pressed={isMuted} onClick={toggleMute}>{isMuted ? <VolumeX /> : <Volume2 />}</button><button type="button" aria-label="Faixa seguinte" onClick={nextTrack}><SkipForward /></button><span><Music size={14} /> {isMuted ? 'Silêncio' : `Faixa ${currentTrackIndex + 1}`}</span></div>
              <label className={styles.volume}><span>Volume da música <strong>{isMuted ? '0%' : `${Math.round(volume * 100)}%`}</strong></span><input aria-label="Volume da música" type="range" min={0} max={1} step={0.05} value={isMuted ? 0 : volume} onChange={e => { if (isMuted) toggleMute(); setVolume(Number(e.target.value)) }} /></label>
            </div>
            <Row title="Efeitos sonoros" description="Respostas, recompensas, reações e efeitos da arena."><Toggle label="Efeitos sonoros" checked={sfx} onChange={() => togglePreference('sfx')} /></Row>
            <Row title="Locuções em português" description="Vozes dos pacotes de som e comentários disponíveis."><Toggle label="Locuções em português" checked={voices} onChange={() => togglePreference('voices')} /></Row>
          </Section>
          <Section number="03" title="Dispositivo" note="Preferências guardadas neste dispositivo." icon={Smartphone}>
            <Row title="Vibração" description={vibrationSupport === 'old-apk' ? 'Esta versão do APK não inclui a permissão de vibração. É necessário atualizar o APK quando estiver disponível.' : 'Feedback nas respostas e no cofre, em dispositivos compatíveis.'}>{vibrationSupport === 'supported' ? <Toggle label="Vibração" checked={haptics} onChange={() => togglePreference('haptics')} /> : <span className={styles.statusChip}>{vibrationSupport === 'checking' ? 'A verificar…' : 'Indisponível'}</span>}</Row>
            <Row title="Ecrã de jogo" description="O APK Android utiliza modo imersivo. Desliza desde a margem para aceder aos controlos do sistema."><span className={styles.statusChip}><Zap size={13} /> Android</span></Row>
          </Section>
          <Section number="04" title="Conta e segurança" note="A tua identidade e progresso são guardados na conta." icon={User}>
            {authResolved && user ? <>
              <div className={styles.accountIdentity}><UserAvatar profile={profile} playerId={user.uid} isCurrentUser size="lg" showBadge={false} /><div><strong>{profile?.displayName || user.displayName || 'Jogador'}</strong><span>{profile?.district || 'Portugal'}</span><span className={styles.privateEmail}>{user.email || 'Conta sem email'}</span></div></div>
              <Link href="/perfil?editar=1" className={styles.settingsLink}><Edit3 /> Editar perfil <ChevronRight className={styles.linkArrow} /></Link>
              <Link href="/perfil?secao=seguranca" className={styles.settingsLink}><Shield /> Email, palavra-passe e segurança <ChevronRight className={styles.linkArrow} /></Link>
              <button type="button" className={styles.settingsLink} onClick={() => { retryProfile(); showNotice('A sincronizar os dados da tua conta…') }}><RefreshCw /> Atualizar dados da conta <ChevronRight className={styles.linkArrow} /></button>
              <button type="button" className={styles.dangerLink} onClick={() => setConfirmLogout(true)}><LogOut /> Terminar sessão</button>
              {confirmLogout && <div className={styles.confirmBox} role="alert"><p>Terminar sessão? O teu progresso fica guardado na conta.</p><div><button type="button" disabled={loggingOut} onClick={() => setConfirmLogout(false)} className={styles.action}>Cancelar</button><button type="button" disabled={loggingOut} onClick={logout} className={styles.dangerLink}>{loggingOut ? 'A sair…' : 'Confirmar saída'}</button></div></div>}
            </> : authResolved ? <Link href="/entrar?redirect=/definicoes" className={styles.settingsLink}><User /> Iniciar sessão <ChevronRight className={styles.linkArrow} /></Link> : <p className={styles.muted}>A verificar a sessão…</p>}
          </Section>
          <Section number="05" title="Informação e apoio" note="Transparência e suporte ao jogador." icon={FileText}>
            <Link href="/termos" className={styles.settingsLink}><FileText /> Termos e privacidade <ChevronRight className={styles.linkArrow} /></Link>
            <Link href="/ajuda" className={styles.settingsLink}><Shield /> Ajuda e suporte <ChevronRight className={styles.linkArrow} /></Link>
          </Section>
        </div>
        <p className={styles.settingsFooter}>🇵🇹 ACORDA PORTUGAL · DESAFIO NACIONAL</p>
      </div>
    </main>
  )
}
