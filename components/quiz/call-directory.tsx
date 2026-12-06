'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Check, ChevronLeft, Coins, Headphones, Loader2, PhoneCall, Radio, Signal, X } from 'lucide-react'
import { CALL_CONTACTS, LUNA_PRICE, callPortrait, type CallContact, type CallStocks } from '@/lib/luna'
import styles from './luna-call.module.css'

export function ContactPortrait({contact,className}:{contact:CallContact;className?:string}) {
  return <img className={className} src={callPortrait(contact)} alt={`Retrato de ${contact.name}, personagem virtual`} loading="lazy" decoding="async" draggable={false}/>
}

export function ContactStore({stocks,balance,buying,onBuy}:{stocks:CallStocks;balance:number;buying:string|null;onBuy:(id:string)=>void}) {
  const [ownedOnly,setOwnedOnly]=useState(false)
  const total=Object.values(stocks).reduce((a,b)=>a+b,0)
  const list=ownedOnly?CALL_CONTACTS.filter(c=>stocks[c.id]>0):CALL_CONTACTS
  return <section className={styles.directory} aria-label="Linha Nacional — contactos de chamada" data-call-directory="v2">
    <div className={styles.directoryHero}>
      <div className={styles.directoryBrand}><Radio size={16}/> <span>ACORDA PORTUGAL</span> <b>· REDE PRIVADA</b></div>
      <h2>LINHA <span>NACIONAL</span></h2>
      <p>O teu contacto. A tua escolha. O próximo passo para a vitória.</p>
      <div className={styles.directoryStats}><span><Headphones size={14}/> {CALL_CONTACTS.length} contactos</span><span><PhoneCall size={14}/> {total} chamadas no inventário</span></div>
    </div>
    <div className={styles.directoryIntro}><p><b>Escolhe quem atende a próxima pergunta.</b> Cada compra dá direito a uma chamada, com voz IA em português, até 60 segundos quando a linha está disponível. Todos são personagens virtuais fictícias.</p><span>SEM LIMITE DE COMPRA</span></div>
    <div className={styles.tabs} role="group" aria-label="Filtrar contactos"><button type="button" aria-pressed={!ownedOnly} onClick={()=>setOwnedOnly(false)}>Todos <b>{CALL_CONTACTS.length}</b></button><button type="button" aria-pressed={ownedOnly} onClick={()=>setOwnedOnly(true)}>Com chamadas <b>{CALL_CONTACTS.filter(c=>stocks[c.id]>0).length}</b></button></div>
    {list.length===0?<div className={styles.empty}>Ainda não tens chamadas. Explora os contactos disponíveis.</div>:<div className={styles.directoryGrid}>
      {list.map((c)=>{const count=stocks[c.id]||0;return <article key={c.id} className={styles.contactCard} style={{'--contact':c.accent} as CSSProperties}>
        <div className={styles.cardPortrait}>
          <ContactPortrait contact={c}/><span className={styles.contactIndex}>LN / {String(CALL_CONTACTS.indexOf(c)+1).padStart(2,'0')}</span><span className={styles.stockBadge} data-owned={count>0}><PhoneCall size={11}/> ×{count}</span>
          <div className={styles.cardIdentity}><small>{c.title}</small><h3>{c.name}</h3></div>
        </div>
        <div className={styles.cardDetails}><span>{c.specialty}</span><button type="button" disabled={buying!==null||balance<LUNA_PRICE} onClick={()=>onBuy(c.id)} aria-label={`Comprar uma chamada de ${c.name} por ${LUNA_PRICE} Açordas`}>
          {buying===c.id?<><Loader2 size={14} className="animate-spin"/> A comprar…</>:<><Coins size={14}/><b>{LUNA_PRICE.toLocaleString('pt-PT')}</b><ArrowRight size={14}/></>}
        </button><small>{balance<LUNA_PRICE?'Saldo insuficiente':'Açordas / chamada'}</small></div>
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
  return createPortal(<div className={styles.overlay}>
    <div className={styles.chooser} role="dialog" aria-modal="true" aria-label="Escolher contacto da Linha Nacional" tabIndex={-1} ref={dialog} data-call-chooser="v2">
      <header className={styles.chooserHead}><div><span className={styles.network}><Signal size={13}/> LINHA NACIONAL / 01</span><h2>Quem vai atender?</h2><p>O relógio continua até iniciares a chamada.</p></div><button type="button" onClick={onClose} disabled={pending} className={styles.iconButton} aria-label="Fechar contactos"><X size={20}/></button></header>
      <div className={styles.chooserFeature} style={{'--contact':chosen.accent} as CSSProperties}>
        <ContactPortrait contact={chosen}/><div><span className={styles.network}><i/> CONTACTO SELECIONADO</span><h3>{chosen.name}</h3><p>{chosen.title} · {chosen.specialty}</p><small>{stocks[chosen.id]||0} chamadas disponíveis</small></div>
      </div>
      <div className={styles.tabs} role="group" aria-label="Filtrar lista"><button type="button" aria-pressed={!all} disabled={pending} onClick={()=>setAll(false)}>Disponíveis <b>{owned.length}</b></button><button type="button" aria-pressed={all} disabled={pending} onClick={()=>setAll(true)}>Todos <b>{CALL_CONTACTS.length}</b></button></div>
      <div className={styles.contactList}>
        {(all?CALL_CONTACTS:owned).map(c=><button type="button" key={c.id} className={styles.contactRow} aria-pressed={selected===c.id} disabled={pending} style={{'--contact':c.accent} as CSSProperties} onClick={()=>setSelected(c.id)}>
          <ContactPortrait contact={c}/><span><b>{c.name}</b><small>{c.specialty}</small></span><i>{selected===c.id?<Check size={16}/>:stocks[c.id]>0?`×${stocks[c.id]}`:'×0'}</i></button>)}
        {!all&&owned.length===0&&<div className={styles.empty}>Sem chamadas disponíveis. Adquire-as na Loja › Ajudas.</div>}
      </div>
      {error&&<p className={styles.error} role="alert">{error}</p>}
      <div className={styles.chooserBottom}><button type="button" className={styles.callCta} disabled={pending||!(stocks[chosen.id]>0)} onClick={()=>onSelect(chosen.id,true)}>
        {pending?<Loader2 size={18} className="animate-spin"/>:<PhoneCall size={18}/>} {pending?'A estabelecer ligação…':stocks[chosen.id]>0?`Ligar a ${chosen.name} · Voz IA`:'Sem chamadas deste contacto'}</button>
        <small>{pending?'A chamada só é descontada quando a ligação de voz estiver pronta.':'Voz IA · até 60 segundos · 1 por partida'} · O microfone é transmitido à IA.</small>
        <button type="button" className={styles.iconButton} style={{width:'100%',fontSize:12,padding:'10px',marginTop:8}} disabled={pending||!(stocks[chosen.id]>0)} onClick={()=>onSelect(chosen.id,true,false)}>Escrever à IA e ouvir a resposta (sem microfone)</button>
        <button type="button" className={styles.iconButton} style={{width:'100%',fontSize:12,padding:'10px',marginTop:8}} disabled={pending||!(stocks[chosen.id]>0)} onClick={()=>onSelect(chosen.id,false)}>Pista gravada (sem conversa IA)</button>
      </div>
    </div>
  </div>,document.body)
}
