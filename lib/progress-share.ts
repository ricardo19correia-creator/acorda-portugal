import { JOURNEY_MAX, journeyProgress } from './journey'
import { formatPosition } from './format-position'
import { amount, normalize, rankPlayers } from '../app/rankings/arena-data'
import type { RankingPlayer } from './rankings'

export const SHARE_URL = 'https://acordaportugal.pt/rankings'
export const SHARE_TITLE = 'Acorda Portugal — Desafio Nacional'
export const SHARE_FILE = 'acorda-portugal-progresso.png'

export type ProgressShare = {
  name: string
  district: string
  xp: number
  level: number
  wins: number
  games: number
  national?: number
  regional?: number
  duels?: number
  timestamp: string
}
export type ShareBoard = { players: RankingPlayer[]; partial: boolean }
const integer = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
const positive = (n: unknown) => integer(n) && Number(n) > 0
const clean = (s: unknown, max: number) => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : ''

/** Only rank a verified player against a complete, matching leaderboard.
 * Never turn a truncated or stale board into a claim of national placement. */
export function buildProgressShare(player: RankingPlayer, board?: ShareBoard | null, now = new Date()): ProgressShare {
  const match = board?.players.find(p => p.uid === player.uid)
  const comparable = !!match && board?.partial === false && match.xp === player.xp &&
    match.accuracyRate === player.accuracyRate && match.wins1v1 === player.wins1v1
  const getRank = (mode: 'nacional' | 'distrito' | 'duelos', district = '') =>
    rankPlayers(board!.players, mode, district).find(p => p.uid === player.uid)?.pos
  return {
    name: clean(player.displayName, 80) || 'Jogador',
    district: clean(player.district, 50),
    xp: player.xp, level: player.level,
    wins: integer(player.wins1v1) ? player.wins1v1 : 0,
    games: integer(player.gamesPlayed) ? player.gamesPlayed : 0,
    national: comparable ? getRank('nacional') : undefined,
    regional: comparable && player.district && normalize(match!.district) === normalize(player.district) ? getRank('distrito', player.district) : undefined,
    duels: comparable && match!.rating === player.rating ? getRank('duelos') : undefined,
    timestamp: now.toISOString(),
  }
}
export function shareCaption(progress?: ProgressShare | null, publicView = false) {
  if (!progress) return '🇵🇹 Descobre o Acorda Portugal — Desafio Nacional! Joga, desafia os teus amigos e conquista o teu lugar na classificação.'
  const lines = [
    publicView ? '🇵🇹 Progresso no Acorda Portugal — Desafio Nacional!' : '🇵🇹 O meu progresso no Acorda Portugal — Desafio Nacional!',
    [progress.name, progress.district].filter(Boolean).join(' · '),
    `⚡ ${amount(progress.xp)} XP · Jornada ${journeyProgress(progress.xp).level}/${JOURNEY_MAX} · Prestígio ${amount(progress.level)}`,
    ...(progress.national ? [`🏆 Nacional: ${formatPosition(progress.national)} lugar`] : []),
    ...(progress.regional ? [`🏅 Distrito: ${formatPosition(progress.regional)} lugar`] : []),
    ...(progress.duels ? [`⚔️ Duelos: ${formatPosition(progress.duels)} lugar`] : []),
    `${amount(progress.games)} partidas · ${amount(progress.wins)} vitórias 1v1`,
    publicView ? 'Consegues superar esta marca? Vem jogar!' : 'Consegues superar-me? Vem jogar!',
  ]
  return lines.join('\n')
}

export function shareLinks(progress?: ProgressShare | null, shareUrl = SHARE_URL, publicView = false) {
  const url = encodeURIComponent(shareUrl)
  const caption = encodeURIComponent(shareCaption(progress, publicView))
  const complete = encodeURIComponent(shareCaption(progress, publicView) + '\n' + shareUrl)
  const shortCaption = encodeURIComponent(progress ? `🇵🇹 ${publicView?'Progresso':'O meu progresso'} no Acorda Portugal: ${amount(progress.xp)} XP · Jornada ${journeyProgress(progress.xp).level}/${JOURNEY_MAX}${progress.national ? ` · ${formatPosition(progress.national)} lugar nacional` : ''}. ${publicView?'Consegues superar esta marca?':'Consegues superar-me?'}` : shareCaption(null))
  return [
    { name: 'WhatsApp', url: `https://wa.me/?text=${complete}`, color: '#25d366', short: 'WA' },
    { name: 'Facebook', url: `https://www.facebook.com/sharer/sharer.php?u=${url}`, color: '#1877f2', short: 'f' },
    { name: 'Telegram', url: `https://t.me/share/url?url=${url}&text=${caption}`, color: '#2aabee', short: 'TG' },
    { name: 'X', url: `https://twitter.com/intent/tweet?text=${shortCaption}&url=${url}`, color: '#f5f5f5', short: 'X' },
    { name: 'LinkedIn', url: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`, color: '#0a66c2', short: 'in' },
    { name: 'E-mail', url: `mailto:?subject=${encodeURIComponent(SHARE_TITLE)}&body=${complete}`, color: '#e7c576', short: '@' },
  ]
}

/** The existing Android browser plugin can open this verified share page.
 * The fragment only selects the sender's view; it is not included in posts. */
export function browserShareUrl(shareUrl = SHARE_URL) {
  return shareUrl === SHARE_URL ? 'https://acordaportugal.pt/partilhar' : shareUrl+'#partilhar'
}
export function decodeProgressShare(hash: string): ProgressShare | null | undefined {
  try {
    if (!hash || hash.length > 3000) return undefined
    const raw = JSON.parse(decodeURIComponent(hash.replace(/^#/, '')))
    if (raw === null) return null
    if (!raw || typeof raw !== 'object' || !clean(raw.name,80) ||
      !integer(raw.xp) || !positive(raw.level) || !integer(raw.wins) || !integer(raw.games) ||
      typeof raw.timestamp !== 'string' || !Number.isFinite(Date.parse(raw.timestamp))) return undefined
    return {
      name: clean(raw.name,80), district: clean(raw.district,50),
      xp: raw.xp, level: raw.level, wins: raw.wins, games: raw.games,
      national: positive(raw.national) ? raw.national : undefined,
      regional: positive(raw.regional) ? raw.regional : undefined,
      duels: positive(raw.duels) ? raw.duels : undefined,
      timestamp: new Date(raw.timestamp).toISOString(),
    }
  } catch { return undefined }
}
