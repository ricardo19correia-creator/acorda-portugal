'use client'

import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowDownRight, ArrowRight, ShieldCheck, Trophy, Swords, ChartNoAxesColumnIncreasing, X, LockKeyhole } from 'lucide-react'
import GoogleAuthButton from '@/components/google-auth-button'
import { setPostLoginRedirectTarget, sanitizeRedirectUrl } from '@/lib/auth'
import styles from './auth-premium.module.css'

interface AuthWallModalProps {
  isOpen: boolean
  onClose?: () => void
  targetUrl?: string
  title?: string
  description?: string
  subtitle?: string
}

export function AuthIdentity({compact=false}:{compact?:boolean}) {
  return <div className={styles.identity} data-compact={compact}>
    <img src="/logo-oficial.png" width={68} height={68} alt="" draggable={false}/>
    <div><strong>ACORDA PORTUGAL</strong><small>DESAFIO NACIONAL</small></div>
  </div>
}

export function ArenaAccessArt({compact=false}:{compact?:boolean}) {
  return <div className={styles.accessArt} data-compact={compact}>
    <span className={styles.beam} aria-hidden="true"/>
    <div className={styles.artTop}><AuthIdentity compact={compact}/><span className={styles.flag} aria-hidden="true"/></div>
    <div className={styles.artCaption}><span><i/> PORTUGAL · DESAFIO NACIONAL</span><strong>O teu lugar<br className={styles.artBreak}/>{' '}é na arena.</strong><p>O próximo nível começa aqui.</p></div>
    <span className={styles.artIndex} aria-hidden="true">01 / ACESSO</span>
  </div>
}

function AuthBenefits() {
  return <div className={styles.benefits} aria-label="Vantagens da tua conta">
    <span><Trophy size={17}/> Rank nacional</span><span><ChartNoAxesColumnIncreasing size={17}/> XP guardado</span><span><Swords size={17}/> Duelos 1v1</span>
  </div>
}

function AccessContent({title,description,subtitle,safeTarget,onLogin,fullView=false}:{title:string;description:string;subtitle:string;safeTarget:string;onLogin?:()=>void;fullView?:boolean}) {
  const [error,setError]=useState('')
  const Heading=fullView?'h1':'h2'
  return <div className={styles.wallContent}>
    <div className={styles.kicker}><LockKeyhole size={13}/> ACESSO DE JOGADOR <span>01</span></div>
    <Heading className={styles.wallTitle} id="auth-access-title">{title}</Heading>
    <p className={styles.lead}>{description}</p>
    <AuthBenefits/>
    {subtitle && <p className={styles.accessNote}><ShieldCheck size={17}/>{subtitle}</p>}
    {error && <p className={styles.alert} role="alert">{error}</p>}
    <div className={styles.actions}>
      <GoogleAuthButton text="Continuar com o Google" redirectTarget={safeTarget} onError={setError} className={styles.google}/>
      {onLogin?<button type="button" className={styles.primary} onClick={onLogin}>Iniciar sessão com email <ArrowRight size={19}/></button>:<Link href={'/entrar?redirect='+encodeURIComponent(safeTarget)} onClick={()=>setPostLoginRedirectTarget(safeTarget)} className={styles.primary}>Iniciar sessão com email <ArrowRight size={19}/></Link>}
    </div>
    <p className={styles.registerPrompt}>Ainda não tens conta? <Link href={'/entrar?mode=register&redirect='+encodeURIComponent(safeTarget)} onClick={()=>setPostLoginRedirectTarget(safeTarget)}>Cria a tua conta <ArrowDownRight size={13}/></Link></p>
    {fullView&&<Link href="/" className={styles.backLink}>Voltar à página inicial</Link>}
  </div>
}

const defaultTitle='Inicia sessão para jogar'
const defaultDescription='A tua conta dá-te acesso ao Desafio Nacional. Compete, evolui e constrói o teu legado.'
const defaultSubtitle='Inicia sessão para guardar o teu progresso e entrar no jogo.'

export function AuthWallModal({isOpen,onClose,targetUrl='/jogar',title=defaultTitle,description=defaultDescription,subtitle=defaultSubtitle}:AuthWallModalProps) {
  const router=useRouter()
  const safeTarget=sanitizeRedirectUrl(targetUrl,'/jogar')
  const dialog=useRef<HTMLDivElement>(null)
  const closeRef=useRef(onClose)
  closeRef.current=onClose

  useEffect(()=>{
    if(!isOpen)return
    const previous=document.activeElement as HTMLElement|null
    const overflow=document.body.style.overflow
    document.body.style.overflow='hidden'
    dialog.current?.focus()
    const keyboard=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){closeRef.current?.();return}
      if(event.key!=='Tab'||!dialog.current)return
      const targets=Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled])'))
      if(!targets.length){event.preventDefault();return}
      const first=targets[0],last=targets[targets.length-1]
      if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){event.preventDefault();last.focus()}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
    }
    window.addEventListener('keydown',keyboard)
    return()=>{document.body.style.overflow=overflow;window.removeEventListener('keydown',keyboard);previous?.focus()}
  },[isOpen])

  if(!isOpen||typeof document==='undefined')return null
  return createPortal(<div className={styles.overlay} onClick={e=>{if(e.target===e.currentTarget)onClose?.()}}>
    <div ref={dialog} className={styles.wall} role="dialog" aria-modal="true" aria-labelledby="auth-access-title" tabIndex={-1} data-auth-wall="premium-v1">
      <ArenaAccessArt compact/>
      {onClose&&<button type="button" aria-label="Fechar" className={styles.close} onClick={onClose}><X size={21}/></button>}
      <AccessContent title={title} description={description} subtitle={subtitle} safeTarget={safeTarget} onLogin={()=>{setPostLoginRedirectTarget(safeTarget);onClose?.();router.push('/entrar?redirect='+encodeURIComponent(safeTarget))}}/>
    </div>
  </div>,document.body)
}

export function AuthWallView({targetUrl='/jogar',title=defaultTitle,description=defaultDescription,subtitle=defaultSubtitle}:{targetUrl?:string;title?:string;description?:string;subtitle?:string}) {
  return <div className={styles.wallPage}>
    <div className={styles.wall} data-auth-wall="premium-v1"><ArenaAccessArt compact/><AccessContent title={title} description={description} subtitle={subtitle} safeTarget={sanitizeRedirectUrl(targetUrl,'/jogar')} fullView/></div>
  </div>
}
