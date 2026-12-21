import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { verifyProgressShare } from '@/lib/progress-share-token'
import { amount } from '@/app/rankings/arena-data'
import { SHARE_ART_VERSION } from '@/lib/progress-share-version'
import { JOURNEY_MAX, journeyProgress } from '@/lib/journey'
import { ProgressSharePanel } from '@/components/progress-share-panel'
import styles from '@/components/progress-share-panel.module.css'

export const runtime='nodejs'
type Props={params:Promise<{token:string}>}

export async function generateMetadata({params}:Props):Promise<Metadata> {
  const {token}=await params
  const p=verifyProgressShare(token)
  if(!p)return {title:'Partilha indisponível — Acorda Portugal',robots:{index:false,follow:false}}
  const title=`${p.name} · ${amount(p.xp)} XP | Acorda Portugal`
  const description=`Jornada ${journeyProgress(p.xp).level}/${JOURNEY_MAX} · Prestígio ${amount(p.level)} · ${p.district||'Portugal'} · Progresso no Desafio Nacional. Consegues superar esta marca?`
  const url=`https://acordaportugal.pt/progresso/${token}`
  const image=`https://acordaportugal.pt/progresso/${token}/imagem?v=${SHARE_ART_VERSION}`
  return {
    title,description,robots:{index:false,follow:false},
    alternates:{canonical:url},
    openGraph:{title,description,url,type:'website',images:[{url:image,width:1200,height:630,alt:title}]},
    twitter:{card:'summary_large_image',title,description,images:[image]},
  }
}

export default async function ProgressPage({params}:Props){
  const {token}=await params
  const progress=verifyProgressShare(token)
  if(!progress)notFound()
  const shareUrl=`https://acordaportugal.pt/progresso/${token}`
  return <main className={styles.standalone}>
    <div className={styles.publicSnapshot}><strong>PROGRESSO PARTILHADO</strong><span>Registo guardado no momento da partilha · {new Date(progress.timestamp).toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon'})}</span></div>
    <ProgressSharePanel progress={progress} shareUrl={shareUrl} browserPage publicView/>
    <Link href="/rankings" className={styles.return}>Entra na competição · Hall da Glória</Link>
  </main>
}
