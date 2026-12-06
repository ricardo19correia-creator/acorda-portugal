'use client'
import Link from 'next/link'
import { ChevronRight, Crown } from 'lucide-react'
import { journeyProgress } from '@/lib/journey'
import s from './Journey.module.css'
export function JourneyPocket({xp,advances}:{xp?:number;advances?:number}){
  const progress=typeof xp==='number' ? journeyProgress(xp):null
  return <Link href="/jornada" className={s.pocket} data-journey-pocket>
    <div className={s.pocketTop}><span className={s.medal}><Crown aria-hidden="true"/></span><span className={s.pocketTitle}><small className={s.kicker}>Jornada nacional</small><b>{progress?'Nível '+progress.level+' / 1000':'O teu caminho até ao nível 1000'}</b><small>{advances?advances+' novas respostas para a Maestria': '18 maestrias · Prémios exclusivos'}</small></span><ChevronRight size={20} aria-hidden="true"/></div>
    {progress&&<><div className={s.track} role="progressbar" aria-label="Progresso da Jornada" aria-valuenow={Math.round(progress.percent)}><i style={{width:progress.percent+'%'}}/></div><div className={s.info}><span>{progress.xp.toLocaleString('pt-PT')} XP</span><span>{progress.level===1000?'Jornada concluída':progress.remaining.toLocaleString('pt-PT')+' XP para o próximo nível'}</span></div></>}
  </Link>
}
