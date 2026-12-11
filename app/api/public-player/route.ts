import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { lookupRegistrations, isRegistered } from '@/lib/account-registration'
import { achievementStatuses, count, readCategoryStats } from '@/lib/achievement-progress'
import { CANONICAL_PROFILE_CATEGORIES, getCanonicalCategoryData } from '@/lib/category-registry'
import { extractUserXp } from '@/lib/economy-helpers'
import { isArenaHuman } from '@/lib/arena-ranking-source'
import { officialCompetitiveStats } from '@/lib/rankings'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
const json = (body: object, status = 200) => NextResponse.json(body, {status, headers: {'Cache-Control':'private, no-store'}})

// Public showcase: explicit allowlist only. Never return private records, balances,
// inventory, email, authentication provider, answers or achievement reward amounts.
export async function GET(req: NextRequest) {
  const uid = req.nextUrl.searchParams.get('uid') || ''
  if (!uid || uid.length > 128 || /[\/]/.test(uid) || uid === '.' || uid === '..') return json({error:'Jogador inválido.'},400)
  try {
    const db = getAdminFirestore()
    const [user, state, competition, deleted, registrations] = await Promise.all([
      db.collection('users').doc(uid).get(),
      db.collection('achievementProgress').doc(uid).get(),
      db.collection('competitionProfiles').doc(uid).get(),
      db.collection('deleted_accounts').doc(uid).get(),
      lookupRegistrations([uid]),
    ])
    const registration = registrations.get(uid)
    const data = user.data() || {}
    if (!user.exists || deleted.exists || !isRegistered(registration) || !isArenaHuman(uid,data)) return json({error:'Perfil indisponível.'},404)
    const competitive = officialCompetitiveStats(competition.data())
    const answered = count(data.questionsAnswered ?? data.totalQuestions ?? data.stats?.totalQuestions ?? data['stats.totalQuestions'])
    const correct = Math.min(answered,count(data.correctAnswers ?? data.stats?.correctAnswers ?? data['stats.correctAnswers']))
    const bestStreak = typeof data.bestStreak === 'number' && Number.isFinite(data.bestStreak) ? count(data.bestStreak) : null
    const categories = readCategoryStats(data)
    const favorite = CANONICAL_PROFILE_CATEGORIES.map(c=>({name:c.name, games:getCanonicalCategoryData(categories,c.id,c.aliases).gamesPlayed, questions:getCanonicalCategoryData(categories,c.id,c.aliases).totalQuestions})).sort((a,b)=>b.games-a.games||b.questions-a.questions)[0]
    const stored = state.data() || {}
    const achievements = achievementStatuses(data, {duelsWon:competitive.wins1v1,districtsFaced:0,duelBestStreak:0,nationalRank:null,rankingIncomplete:true},0,extractUserXp(data,0),stored.completed||{},stored.claims||{})
      .filter(a=>a.isCompleted && a.category !== 'economia')
      .map(a=>({id:a.id,title:a.title,description:a.description,category:a.category,icon:a.icon}))
    return json({success:true,profile:{
      ...competitive, answered, correct, accuracy:answered>0?Math.round(correct/answered*100):null,
      gamesPlayed:count(data.gamesPlayed ?? data.stats?.totalGames ?? data['stats.totalGames']),
      bestStreak, favoriteCategory:favorite&&(favorite.games>0||favorite.questions>0)?favorite.name:null,
      joined:registration?.createdAt ? registration.createdAt.slice(0,7) : null,
      achievements,
    }})
  } catch(e) { console.error('[PUBLIC_PLAYER_PROFILE]',e instanceof Error?e.message:'unknown'); return json({error:'Não foi possível confirmar o perfil.'},503) }
}
