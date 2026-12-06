'use client'

import { useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { ArrowUpRight, Check, Copy, Download, Globe, ImageDown, Loader2, Share2, X } from 'lucide-react'
import { browserShareUrl, shareCaption, shareLinks, SHARE_FILE, SHARE_TITLE, SHARE_URL, type ProgressShare } from '@/lib/progress-share'
import { renderProgressCard } from '@/lib/progress-share-image'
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
    let cancelled=false, url=''
    setFile(null);setPreview('');setCardFailed(false)
    if(progress) void renderProgressCard(progress).then(blob=>{
      if(cancelled)return
      url=URL.createObjectURL(blob)
      setPreview(url)
      setFile(new File([blob],SHARE_FILE,{type:'image/png'}))
    }).catch(()=>{if(!cancelled)setCardFailed(true)})
    return()=>{cancelled=true;if(url)URL.revokeObjectURL(url)}
  },[progress])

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
      if(kind==='image' && preview) setNotice('Guarda a imagem e publica-a na aplicação que preferires. Podes também copiar a legenda.')
      else setNotice('Escolhe uma rede abaixo ou copia a legenda para colar em qualquer aplicação.')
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
      <h2>{progress?(isPublic?'Uma história no Hall da Glória':'Partilha a tua história'):'Desafia os teus amigos'}</h2>
      <p>{progress?(isPublic?'Conhece este progresso guardado no momento da partilha.':'Escolhe onde mostrar o teu progresso. Nada é publicado automaticamente.'):'Partilha o jogo e convida quem quiseres a competir contigo.'}</p>
    </div>
    {progress && <div className={styles.preview}>
      {preview?<img src={preview} alt={`Cartão de progresso de ${progress.name}: ${progress.xp} XP, nível ${progress.level}`}/>:<div className={styles.placeholder}>{cardFailed?<><ImageDown size={25}/><span>Imagem indisponível. A legenda continua pronta.</span></>:<><Loader2 className={styles.spinner} size={25}/><span>A preparar o cartão...</span></>}</div>}
      <span className={styles.previewNote}>CARTÃO DE PROGRESSO · 1080 × 1350</span>
      {!progress.national && <span className={styles.hint}>Posições não confirmadas não são incluídas no cartão.</span>}
    </div>}
    <div className={styles.primaryActions}>
      <button type="button" className={styles.primary} onClick={()=>void share(progress&&file?'image':'text')} disabled={busy || (!!progress&&!file&&!cardFailed)}><Share2 size={19}/><span>{native?'Partilhar noutras aplicações':'Partilhar'}</span><ArrowUpRight size={17}/></button>
      {progress && <button type="button" className={styles.secondary} disabled={!file||busy} onClick={saveImage}><Download size={18}/>{native?'Guardar imagem no navegador':'Guardar imagem'}</button>}
      {progress && <button type="button" className={styles.secondary} onClick={()=>void share('text')} disabled={busy}><Share2 size={17}/>Partilhar só texto</button>}
      {native&&!browserPage&&<button type="button" className={styles.secondary} onClick={()=>void openBrowser()}><Globe size={18}/>Abrir opções no navegador</button>}
    </div>
    <div className={styles.networkHeading}><span>ESCOLHER REDE</span><small>ou envia para outra aplicação</small></div>
    <div className={styles.networks}>
      {shareLinks(progress,shareUrl,isPublic).map(link=><a key={link.name} href={link.url} target={link.url.startsWith('mailto:')?undefined:'_blank'} rel="noopener noreferrer" onClick={native?e=>{e.preventDefault();void openShareDestination(link.url).catch(()=>setNotice('Não foi possível abrir essa aplicação. Usa Copiar legenda.'))}:undefined}><b style={{color:link.color,borderColor:link.color+'55'}}>{link.short}</b><span>{link.name}</span><ArrowUpRight size={13}/></a>)}
      <button type="button" onClick={()=>void share(progress&&file?'image':'text')} disabled={busy || (!!progress&&!file&&!cardFailed)}><b className={styles.socialGradient}>IG</b><span>Instagram</span><ArrowUpRight size={13}/></button>
      <button type="button" onClick={()=>void share(progress&&file?'image':'text')} disabled={busy || (!!progress&&!file&&!cardFailed)}><b className={styles.tiktok}>♪</b><span>TikTok</span><ArrowUpRight size={13}/></button>
    </div>
    <p className={styles.hint}>Para Instagram, TikTok, Messenger ou outras apps, usa a partilha do dispositivo ou guarda o cartão e junta-o à publicação. Facebook e LinkedIn mostram a ligação com o cartão; podes também colar a legenda.</p>
    <label className={styles.captionLabel} htmlFor="progress-share-caption">LEGENDA E LIGAÇÃO</label>
    <textarea id="progress-share-caption" className={styles.caption} ref={captionRef} readOnly value={text} rows={progress?5:3}/>
    <button className={styles.secondary} type="button" onClick={()=>void copy()}>{copied?<Check size={18}/>:<Copy size={18}/>} {copied?'Copiado!':'Copiar legenda e ligação'}</button>
    <div className={styles.notice} role="status" aria-live="polite">{notice}</div>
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
      <header className={styles.dialogHeader}><div><Share2 size={19}/><span>PARTILHAR PROGRESSO</span></div><button autoFocus type="button" aria-label="Fechar partilha" onClick={onClose}><X size={21}/></button></header>
      {children}
    </div>
  </dialog>
}
