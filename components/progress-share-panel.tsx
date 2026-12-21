'use client'

import { useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { ArrowUpRight, Check, Copy, Download, Globe, ImageDown, Camera, Loader2, Mail, MessageCircle, Send, Share2, ShieldCheck, X } from 'lucide-react'
import { browserShareUrl, shareCaption, shareLinks, SHARE_FILE, SHARE_TITLE, SHARE_URL, type ProgressShare } from '@/lib/progress-share'
import { renderProgressCard } from '@/lib/progress-share-image'
import { SHARE_ART_VERSION } from '@/lib/progress-share-version'
import styles from './progress-share-panel.module.css'

export async function openShareDestination(url: string) {
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Browser') && url.startsWith('https://')) {
    const { Browser } = await import('@capacitor/browser')
    await Browser.open({ url, toolbarColor: '#0a2021' })
  } else {
    // mailto needs the default mail app instead of an empty browser window.
    if (url.startsWith('mailto:')) window.location.href = url
    else {
      const anchor = document.createElement('a')
      anchor.href = url; anchor.target = '_blank'; anchor.rel = 'noopener noreferrer'
      document.body.append(anchor); anchor.click(); anchor.remove()
    }
  }
}

export function ProgressSharePanel({progress, shareUrl = SHARE_URL, browserPage = false, publicView = false}: {progress: ProgressShare | null; shareUrl?: string; browserPage?: boolean; publicView?: boolean}) {
  const [file,setFile] = useState<File | null>(null)
  const [preview,setPreview] = useState('')
  const [cardFailed,setCardFailed] = useState(false)
  const [attempt,setAttempt] = useState(0)
  const [busy,setBusy] = useState(false)
  const [notice,setNotice] = useState('')
  const [copied,setCopied] = useState(false)
  const [senderView,setSenderView]=useState(false)
  useEffect(()=>{
    if(browserPage && window.location.hash==='#partilhar'){
      setSenderView(true)
      window.history.replaceState(null,'',window.location.pathname+window.location.search)
    }
  },[browserPage])
  const isPublic=publicView&&!senderView
  const caption = shareCaption(progress,isPublic)
  const text = caption + '\n' + shareUrl
  const captionRef = useRef<HTMLTextAreaElement>(null)
  const native = typeof window !== 'undefined' && Capacitor.isNativePlatform()
  useEffect(()=>{
    const controller=new AbortController()
    let cancelled=false, url=''
    const deadline=setTimeout(()=>controller.abort(),18000)
    setFile(null);setPreview('');setCardFailed(false)
    if(progress) void renderProgressCard(shareUrl,controller.signal).then(blob=>{
      if(cancelled)return
      url=URL.createObjectURL(blob)
      setPreview(url)
      setFile(new File([blob],SHARE_FILE,{type:'image/png'}))
    }).catch(()=>{if(!cancelled)setCardFailed(true)}).finally(()=>clearTimeout(deadline))
    return()=>{cancelled=true;clearTimeout(deadline);controller.abort();if(url)URL.revokeObjectURL(url)}
  },[progress,shareUrl,attempt])

  async function copy() {
    setNotice('');setCopied(false)
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(text)
      setCopied(true);setNotice('Legenda e ligação copiadas. Podes colar em qualquer aplicação.')
    } catch {
      const field=captionRef.current
      field?.focus();field?.select();field?.setSelectionRange(0,text.length)
      try {
        if (!document.execCommand('copy')) throw new Error('Clipboard denied')
        setCopied(true);setNotice('Legenda e ligação copiadas.')
      } catch {
        setNotice('Texto selecionado. Mantém premido e escolhe Copiar.')
      }
    }
  }
  async function openBrowser() {
    setNotice('')
    try {
      await openShareDestination(browserShareUrl(shareUrl))
    } catch {
      setNotice('Não foi possível abrir o navegador. Podes copiar a legenda ou tentar uma das redes abaixo.')
    }
  }
  async function share(kind: 'image' | 'text') {
    if(busy)return
    setNotice('')
    // File creation happens before the click to retain the trusted user gesture.
    const data: ShareData = kind === 'image' && file ? {files:[file],title:SHARE_TITLE,text:caption,url:shareUrl} : {title:SHARE_TITLE,text:caption,url:shareUrl}
    let supported = typeof navigator.share === 'function'
    if (kind==='image') {
      try {supported=supported && !!file && !!navigator.canShare?.({files:[file]})}
      catch {supported=false}
    }
    if (supported) {
      setBusy(true)
      try {
        await navigator.share(data)
        setNotice('Partilha entregue à aplicação escolhida.')
        return
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return
        setNotice('A partilha direta não está disponível. Experimenta outra opção abaixo.')
      } finally {setBusy(false)}
    }
    if(native && !browserPage) {
      await openBrowser()
    } else {
      if(kind==='image' && preview) saveImage()
      else await copy()
    }
  }
  function saveImage() {
    if (native && !browserPage) {void openBrowser();return}
    if (!preview)return
    const a=document.createElement('a');a.href=preview;a.download=SHARE_FILE
    document.body.appendChild(a);a.click();a.remove()
    setNotice('Imagem preparada para guardar. Seleciona-a na tua rede social.')
  }

  return <div className={styles.content}>
    <div className={styles.intro}>
      <span className={styles.kicker}>ACORDA PORTUGAL · DESAFIO NACIONAL</span>
      <h2>{progress?(isPublic?'Uma história no Hall da Glória':'O teu jogo. A tua glória.'): 'Desafia os teus amigos.'}</h2>
      <p>{progress?(isPublic?'Um registo oficial do percurso deste jogador.':'Lança o desafio ao mundo com o teu cartão oficial.'):'Convida quem quiseres a competir contigo no desafio nacional.'}</p>
    </div>
    <div className={progress?styles.studio:styles.guestStudio}>
      {progress && <div className={styles.preview} data-share-artwork={SHARE_ART_VERSION}>
        <div className={styles.artFrame}>
          {preview?<img src={preview} alt={`Cartão de progresso de ${progress.name}: ${progress.xp} XP, prestígio ${progress.level}`}/>:<div className={styles.placeholder}>{cardFailed?<><ImageDown size={29}/><span>Não conseguimos preparar o cartão.</span><button type="button" className={styles.retry} onClick={()=>setAttempt(n=>n+1)}>Tentar novamente</button></>:<><Loader2 className={styles.spinner} size={29}/><span>A preparar o cartão oficial…</span></>}</div>}
        </div>
        <div className={styles.previewMeta}><span><ShieldCheck size={14}/> Registo oficial</span><span>1080 × 1350 · PNG HD</span></div>
        {(!progress.national||!progress.regional||!progress.duels)&&<span className={styles.hint}>As posições sem confirmação são identificadas no cartão.</span>}
      </div>}
      <div className={styles.actionRail}>
        <div className={styles.primaryActions}>
          <button type="button" className={styles.primary} onClick={()=>void share(progress&&file?'image':'text')} disabled={busy || (!!progress&&!file&&!cardFailed)}>
            <span className={styles.shareMedal}>{busy?<Loader2 size={26} className={styles.spinner}/>:<Share2 size={26}/>}</span>
            <span className={styles.primaryText}><strong>{progress&&(!cardFailed)?'Lançar o desafio':'Partilhar ligação'}</strong><small>{progress&&!cardFailed?'Cartão HD + ligação oficial':'Envia a quem quiseres'}</small></span><ArrowUpRight size={22}/>
          </button>
          {progress && <button type="button" className={styles.secondary} disabled={!file||busy} onClick={saveImage}><Download size={18}/><span>Guardar imagem</span></button>}
          {progress && <button type="button" className={styles.secondary} onClick={()=>void share('text')} disabled={busy}><Share2 size={18}/><span>Só texto e ligação</span></button>}
          {native&&!browserPage&&<button type="button" className={styles.browser} onClick={()=>void openBrowser()}><Globe size={16}/> Abrir no navegador <ArrowUpRight size={15}/></button>}
        </div>
        <div className={styles.privacy}><ShieldCheck size={16}/> Nada é publicado sem a tua confirmação.</div>
        <div className={styles.notice} role="status" aria-live="polite">{notice}</div>
      </div>
    </div>
    <div className={styles.networkHeading}><span>ESCOLHE A TUA REDE</span><small>Partilha à tua maneira</small></div>
    <div className={styles.networks}>
      {shareLinks(progress,shareUrl,isPublic).map(link=><a key={link.name} href={link.url} target={link.url.startsWith('mailto:')?undefined:'_blank'} rel="noopener noreferrer" onClick={native?e=>{e.preventDefault();void openShareDestination(link.url).catch(()=>setNotice('Não foi possível abrir essa aplicação. Usa Copiar legenda.'))}:undefined}><b style={{color:link.color,borderColor:link.color+'55'}}>{link.name==='WhatsApp'?<MessageCircle size={20}/>:link.name==='Telegram'?<Send size={19}/>:link.name==='E-mail'?<Mail size={19}/>:link.short}</b><span>{link.name}</span><ArrowUpRight size={14}/></a>)}
      <button type="button" onClick={()=>void share(progress&&file?'image':'text')} disabled={busy || (!!progress&&!file&&!cardFailed)}><b className={styles.socialGradient}><Camera size={21}/></b><span>Instagram</span><ArrowUpRight size={14}/></button>
      <button type="button" onClick={()=>void share(progress&&file?'image':'text')} disabled={busy || (!!progress&&!file&&!cardFailed)}><b className={styles.tiktok}>♪</b><span>TikTok</span><ArrowUpRight size={14}/></button>
    </div>
    <p className={styles.hint}>Para Instagram, TikTok ou Messenger, usa o menu de partilha do dispositivo ou guarda a imagem e junta-a à publicação. Nas redes com pré-visualização, a ligação contém o cartão oficial.</p>
    <div className={styles.captionBlock}>
      <label className={styles.captionLabel} htmlFor="progress-share-caption">LEGENDA E LIGAÇÃO</label>
      <textarea id="progress-share-caption" className={styles.caption} ref={captionRef} readOnly value={text} rows={progress?5:3}/>
      <button className={styles.secondary} type="button" onClick={()=>void copy()}>{copied?<Check size={18}/>:<Copy size={18}/>} {copied?'Copiado!':'Copiar legenda e ligação'}</button>
    </div>
  </div>
}

export function ShareDialog({children,onClose}: {children:React.ReactNode;onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=ref.current
    dialog?.showModal()
    const previous=document.body.style.overflow
    document.body.style.overflow='hidden'
    return()=>{dialog?.close();document.body.style.overflow=previous}
  },[])
  return <dialog ref={ref} className={styles.dialog} aria-label="Partilhar progresso" onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
    <div className={styles.dialogInner}>
      <header className={styles.dialogHeader}><div><span className={styles.headerMedal}><Share2 size={20}/></span><span><small>HALL DA GLÓRIA</small><strong>Glória Social</strong></span></div><button autoFocus type="button" aria-label="Fechar partilha" onClick={onClose}><X size={21}/></button></header>
      {children}
    </div>
  </dialog>
}
