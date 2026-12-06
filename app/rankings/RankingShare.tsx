'use client'

import { useEffect, useState } from 'react'
import { Loader2, RefreshCw, ShieldAlert } from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { ProgressSharePanel, ShareDialog } from '@/components/progress-share-panel'
import styles from '@/components/progress-share-panel.module.css'
import { decodeProgressShare, type ProgressShare } from '@/lib/progress-share'

/** Take a new authenticated server snapshot whenever sharing is opened. Do not
 * use cached/optimistic auth data or share a fabricated or partial rank. */
export default function RankingShare({onClose}: {onClose:()=>void}) {
  const {user,authResolved}=useAuth()
  const uid=user?.uid
  const [attempt,setAttempt]=useState(0)
  const [snapshot,setSnapshot]=useState<{uid:string;progress:ProgressShare;shareUrl:string}|null>(null)
  const [failedUid,setFailedUid]=useState<string|null>(null)
  useEffect(()=>{
    if(!authResolved||!uid||!user)return
    let cancelled=false
    const controller=new AbortController()
    setSnapshot(null);setFailedUid(null)
    const deadline=setTimeout(()=>{if(!cancelled){controller.abort();setFailedUid(uid);cancelled=true}},18000)
    void (async()=>{
      try {
        const token=await user.getIdToken()
        if(cancelled)return
        const res=await fetch('/api/progress-share',{method:'POST',headers:{Authorization:`Bearer ${token}`},cache:'no-store',signal:controller.signal})
        const data=await res.json()
        const progress=decodeProgressShare(encodeURIComponent(JSON.stringify(data.progress)))
        if(!res.ok||!data.success||!progress||typeof data.shareUrl!=='string'||!/^https:\/\/acordaportugal\.pt\/progresso\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(data.shareUrl))throw new Error('Partilha indisponível')
        if(!cancelled)setSnapshot({uid,progress,shareUrl:data.shareUrl})
      }catch{if(!cancelled)setFailedUid(uid)}
      finally{clearTimeout(deadline)}
    })()
    return()=>{cancelled=true;clearTimeout(deadline);controller.abort()}
  },[uid,authResolved,attempt,user])

  return <ShareDialog onClose={onClose}>
    {!authResolved?<div className={styles.state} role="status"><Loader2 className={styles.spinner}/><strong>A sincronizar a sessão...</strong></div>:
      !uid?<ProgressSharePanel key="guest" progress={null}/>:
      snapshot?.uid===uid?<ProgressSharePanel key={uid} progress={snapshot.progress} shareUrl={snapshot.shareUrl}/>:
      failedUid===uid?<div className={styles.state}><ShieldAlert size={32}/><strong>Não foi possível confirmar o teu progresso.</strong><p>Verifica a ligação e tenta novamente. Não partilhamos valores do jogo que ainda não foram confirmados.</p><button className={styles.secondary} onClick={()=>setAttempt(a=>a+1)}><RefreshCw size={17}/>Tentar novamente</button></div>:
      <div className={styles.state} role="status"><Loader2 size={30} className={styles.spinner}/><strong>A preparar o teu progresso...</strong><p>A consultar os teus dados guardados e a classificação atual.</p></div>}
  </ShareDialog>
}
