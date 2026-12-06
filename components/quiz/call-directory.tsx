'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Check, Coins, Headphones, Loader2, PhoneCall, Radio, Signal, X, Mic, MessageCircle, AudioLines, Lock, Clock3 } from 'lucide-react'
import { CALL_CONTACTS, callIdentity, callPortrait, type CallContact, type CallStocks } from '@/lib/luna'
import styles from './luna-call.module.css'
import premium from './luna-premium.module.css'
import { getGamePreference } from '@/lib/game-preferences'

export function ContactPortrait({contact,className}:{contact:CallContact;className?:string}) {
  return <img className={className} src={callPortrait(contact)} alt={`${contact.name} — ${callIdentity(contact)}`} loading="lazy" decoding="async" draggable={false}/>
}

export function ContactStore({stocks,balance,buying,onBuy}:{stocks:CallStocks;balance:number;buying:string|null;onBuy:(id:string)=>void}) {
  const [ownedOnly,setOwnedOnly]=useState(false)
  const total=Object.values(stocks).reduce((a,b)=>a+b,0)
  const list=[...(ownedOnly?CALL_CONTACTS.filter(c=>stocks[c.id]>0):CALL_CONTACTS)].sort((a,b)=>b.price-a.price)
  return <section className={styles.directory} aria-label="Linha Nacional — contactos de chamada" data-call-directory="v3">
    <div className={styles.directoryHero}>
      <div className={styles.directoryBrand}><Radio size={16}/> <span>ACORDA PORTUGAL</span> <b>· REDE PRIVADA</b></div>
      <h2>LINHA <span>NACIONAL</span></h2>
      <p>O teu contacto. A tua escolha. O próximo passo para a vitória.</p>
      <div className={styles.directoryStats}><span><Headphones size={14}/> {CALL_CONTACTS.length} contactos</span><span><PhoneCall size={14}/> {total} chamadas no inventário</span></div>
    </div>
    <div className={styles.directoryIntro}><p><b>Escolhe quem atende a próxima pergunta.</b> Cada compra dá direito a uma chamada, com voz IA em português, até 60 segundos quando a linha está disponível. Caricaturas IA não oficiais de figuras conhecidas e a Luna original. As pessoas reais não participam nas chamadas; as vozes são sintéticas.</p><span>SEM LIMITE DE COMPRA</span></div>
    <div className={styles.tabs} role="group" aria-label="Filtrar contactos"><button type="button" aria-pressed={!ownedOnly} onClick={()=>setOwnedOnly(false)}>Todos <b>{CALL_CONTACTS.length}</b></button><button type="button" aria-pressed={ownedOnly} onClick={()=>setOwnedOnly(true)}>Com chamadas <b>{CALL_CONTACTS.filter(c=>stocks[c.id]>0).length}</b></button></div>
    {list.length===0?<div className={styles.empty}>Ainda não tens chamadas. Explora os contactos disponíveis.</div>:<div className={styles.directoryGrid}>
      {list.map((c)=>{const count=stocks[c.id]||0;return <article key={c.id} className={styles.contactCard} style={{'--contact':c.accent} as CSSProperties}>
        <div className={styles.cardPortrait}>
          <ContactPortrait contact={c}/><span className={styles.contactIndex}>LN / {String(CALL_CONTACTS.indexOf(c)+1).padStart(2,'0')}</span><span className={styles.stockBadge} data-owned={count>0}><PhoneCall size={11}/> ×{count}</span>
          <div className={styles.cardIdentity}><small>{c.title}</small><h3>{c.name}</h3></div>
        </div>
        <div className={styles.cardDetails}><span>{c.specialty}</span><small className={styles.voiceStyle}>Voz IA · {c.voiceLabel}</small><em className={styles.cardDisclaimer}>{callIdentity(c)}</em><button type="button" disabled={buying!==null||balance<c.price} onClick={()=>onBuy(c.id)} aria-label={`Comprar uma chamada de ${c.name} por ${c.price} Açordas`}>
          {buying===c.id?<><Loader2 size={14} className="animate-spin"/> A comprar…</>:<><Coins size={14}/><b>{c.price.toLocaleString('pt-PT')}</b><ArrowRight size={14}/></>}
        </button><small>{balance<c.price?'Saldo insuficiente':'Açordas / chamada'}</small></div>
      </article>})}
    </div>}
  </section>
}

export function CallChooser({stocks,pending,openingId,error,onClose,onSelect}:{stocks:CallStocks;pending:boolean;openingId:string|null;error:string;onClose:()=>void;onSelect:(id:string,live?:boolean,withMicrophone?:boolean)=>void}) {
  const owned=useMemo(()=>CALL_CONTACTS.filter(c=>stocks[c.id]>0),[stocks])
  const [selected,setSelected]=useState(()=>owned[0]?.id||CALL_CONTACTS[0].id)
  const [all,setAll]=useState(owned.length===0)
  const dialog=useRef<HTMLDivElement|null>(null)
  const before=useRef<HTMLElement|null>(null)
  const pendingRef=useRef(pending);pendingRef.current=pending
  const chosen=CALL_CONTACTS.find(c=>c.id===selected)||CALL_CONTACTS[0]
  useEffect(()=>{
    before.current=document.activeElement as HTMLElement;dialog.current?.focus()
    const old=document.body.style.overflow;document.body.style.overflow='hidden'
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&!pendingRef.current)onClose()
      if(e.key==='Tab'&&dialog.current){const items=Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not([disabled])'));if(!items.length){e.preventDefault();return}if(e.shiftKey&&(document.activeElement===items[0]||document.activeElement===dialog.current)){e.preventDefault();items.at(-1)?.focus()}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0]?.focus()}}
    }
    window.addEventListener('keydown',key)
    return()=>{document.body.style.overflow=old;window.removeEventListener('keydown',key);before.current?.focus()}
  },[onClose])
  if(typeof document==='undefined')return null
  return createPortal(<div className={premium.overlay}>
    <div className={premium.chooser} role="dialog" aria-modal="true" aria-label="Escolher contacto da Linha Nacional" tabIndex={-1} ref={dialog} data-call-chooser="v4" data-pending={pending} data-motion-off={getGamePreference('reducedMotion')} style={{'--contact':chosen.accent} as CSSProperties}>
      <header className={premium.chooserHead}>
        <div className={premium.brand}><div className={premium.brandIcon}><Radio size={20}/></div><div><span className={premium.eyebrow}>ACORDA PORTUGAL · AJUDA</span><h2>Linha Nacional</h2></div></div>
        <button type="button" onClick={onClose} disabled={pending} className={premium.iconButton} aria-label="Fechar contactos"><X size={21}/></button>
      </header>
      <div className={premium.intro}><span>O TEU ALIADO NA ARENA</span><h2>Quem vai atender?</h2><p><Clock3 size={13}/> O tempo da pergunta continua até iniciares a ligação.</p></div>
      <div className={premium.chooserFeature}>
        <div className={premium.featureArt}><ContactPortrait contact={chosen}/></div>
        <div className={premium.featureContent}><span className={premium.channel}><Signal size={13}/>{stocks[chosen.id]>0?'PRONTO A ATENDER':'SEM CHAMADAS'}</span><h3>{chosen.name}</h3><p>{chosen.title}</p><small>{chosen.specialty}</small><small>Voz IA · {chosen.voiceLabel}</small><small className={premium.identityLabel}>{callIdentity(chosen)}</small>{!(stocks[chosen.id]>0)&&<small>Loja · {chosen.price.toLocaleString('pt-PT')} Açordas</small>}<div className={premium.stock}><PhoneCall size={14}/> {stocks[chosen.id]||0} {stocks[chosen.id]===1?'chamada disponível':'chamadas disponíveis'}</div></div>
      </div>
      <div className={premium.tabs} role="group" aria-label="Filtrar lista"><button type="button" aria-pressed={!all} disabled={pending} onClick={()=>{setAll(false);if(!owned.some(c=>c.id===selected)&&owned[0])setSelected(owned[0].id)}}>Disponíveis <b>{owned.length}</b></button><button type="button" aria-pressed={all} disabled={pending} onClick={()=>setAll(true)}>Todos <b>{CALL_CONTACTS.length}</b></button></div>
      <div className={premium.contactList}>
        {(all?CALL_CONTACTS:owned).map(c=><button type="button" key={c.id} className={premium.contactRow} aria-pressed={selected===c.id} disabled={pending} style={{'--contact':c.accent} as CSSProperties} onClick={()=>setSelected(c.id)}>
          <ContactPortrait contact={c}/><span><b>{c.name}</b><small>{c.specialty}</small><small className={premium.rowIdentity}>{callIdentity(c)}</small></span><i>{selected===c.id?<Check size={15}/>:stocks[c.id]>0?'×'+stocks[c.id]:<Lock size={13}/>}</i></button>)}
        {!all&&owned.length===0&&<div className={premium.empty}>Sem chamadas disponíveis. Adquire-as na Loja › Ajudas.</div>}
      </div>
      {error&&<p className={premium.error} role="alert">{error}</p>}
      <div className={premium.chooserBottom}>
        <button type="button" className={premium.callCta} disabled={pending||!(stocks[chosen.id]>0)} onClick={()=>onSelect(chosen.id,true)}>
          <span className={premium.callCtaIcon}>{pending?<Loader2 size={24} className={premium.spin}/>:<PhoneCall size={24}/>}</span><span><b>{pending?'A estabelecer ligação…':stocks[chosen.id]>0?'Ligar a '+chosen.name:'Sem chamadas deste contacto'}</b><small>Voz IA · microfone · até 60 segundos</small></span><ArrowRight size={19}/></button>
        <div className={premium.altActions}><button type="button" disabled={pending||!(stocks[chosen.id]>0)} onClick={()=>onSelect(chosen.id,true,false)}><MessageCircle size={17}/><span><b>Texto + voz</b><small>Sem microfone</small></span></button><button type="button" disabled={pending||!(stocks[chosen.id]>0)} onClick={()=>onSelect(chosen.id,false)}><AudioLines size={17}/><span><b>Pista gravada</b><small>Sem conversa IA</small></span></button></div>
        <p className={premium.disclosure}>{pending?'A chamada só é descontada quando a ligação estiver pronta.':'Uma chamada por partida · Caricaturas IA não oficiais; não são as pessoas reais. Na chamada por voz, o microfone é transmitido à IA.'}</p>
      </div>
    </div>
  </div>,document.body)
}
