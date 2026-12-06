'use client'

import { SiteHeader } from '@/components/site-header'
import { AchievementBoard } from '@/components/achievements/AchievementBoard'
import { useAchievements } from '@/hooks/use-achievements'
import s from '@/components/achievements/AchievementBoard.module.css'

export default function ConquistasPage() {
  const state = useAchievements()
  return <div className={s.page}>
    <SiteHeader />
    <main className={s.main}><AchievementBoard state={state}/></main>
  </div>
}
