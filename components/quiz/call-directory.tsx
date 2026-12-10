'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Check, Coins, Headphones, Loader2, PhoneCall, PhoneOff, Radio, X, Mic, MessageCircle, AudioLines, Lock, Clock3, Search, Sparkles, ShieldCheck, Crown, Bookmark } from 'lucide-react'
import { CALL_CONTACTS, callIdentity, callPortrait, isFounderContact, isCallAvailable, CALL_COMING_SOON, type CallContact, type CallStocks } from '@/lib/luna'
import styles from './call-directory.module.css'
import { getGamePreference } from '@/lib/game-preferences'
import { playCallTone } from '@/lib/luna-audio'

export function ContactPortrait({contact,className,eager=false}:{contact:CallContact;className?:string;eager?:boolean}) {
  return <img className={className} src={callPortrait(contact)} alt={`${contact.name} — ${callIdentity(contact)}`} loading={eager?'eager':'lazy'} decoding="async" draggable={false} width={400} height={400}/>
}

const fold=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-PT')
const matches=(contact:CallContact,query:string)=>fold([contact.name,contact.specialty,contact.group].join(' ')).includes(fold(query.trim()))
const pretty=(n:number)=>n.toLocaleString('pt-PT')
const accent=(contact:CallContact)=>({'--contact':contact.accent} as CSSProperties)
const isVoiceArchive=(id:string)=>id==='AID_019'
const stockText=(count:number)=>count===1?'1 chamada':pretty(count)+' chamadas'

function FilterBar({ownedOnly,setOwnedOnly,ownedCount,query,setQuery,disabled=false}:{ownedOnly:boolean;setOwnedOnly:(value:boolean)=>void;ownedCount:number;query:string;setQuery:(value:string)=>void;disabled?:boolean}) {
  return <div className={styles.filters}>
    <div className={styles.tabs} role="group" aria-label="Filtrar contactos">
      <button type="button" aria-pressed={ownedOnly} disabled={disabled} onClick={()=>setOwnedOnly(true)}>Disponíveis <b>{ownedCount}</b></button>
      <button type="button" aria-pressed={!ownedOnly} disabled={disabled} onClick={()=>setOwnedOnly(false)}>Todos <b>{CALL_CONTACTS.length}</b></button>
    </div>
    <label className={styles.search}><Search size={17}/><input type="search" aria-label="Pesquisar nomes ou temas" placeholder="Pesquisar nomes ou temas…" value={query} disabled={disabled} onChange={e=>setQuery(e.target.value)}/>{query&&<button type="button" disabled={disabled} aria-label="Limpar pesquisa" onClick={()=>setQuery('')}><X size={16}/></button>}</label>
  </div>
}

// Original supplied recording, 13.26–15.26 s. No synthesis or recombination.
const VENTURA_CLIP = 'data:audio/ogg;base64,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'
function useVenturaPlayback() {
  const audio=useRef<HTMLAudioElement|null>(null)
  const [playing,setPlaying]=useState(false)
  const [failed,setFailed]=useState(false)
  const stop=()=>{const a=audio.current;audio.current=null;if(a){a.onended=null;a.onerror=null;a.pause()}setPlaying(false)}
  useEffect(()=>()=>{const a=audio.current;audio.current=null;if(a){a.onended=null;a.onerror=null;a.pause()}},[])
  const play=()=>{if(audio.current){stop();return}setFailed(false);const a=new Audio(VENTURA_CLIP);audio.current=a;setPlaying(true);const finish=(error=false)=>{if(audio.current!==a)return;audio.current=null;setPlaying(false);setFailed(error)};a.onended=()=>finish();a.onerror=()=>finish(true);void a.play().catch(()=>finish(true))}
  return {playing,failed,play,stop}
}

export function ContactStore({stocks,balance,buying,onBuy,goalId,onGoal,focusQuery}:{stocks:CallStocks;balance:number;buying:string|null;onBuy:(id:string)=>void;goalId?:string;onGoal?:(id:string)=>void;focusQuery?:string}) {
  const [ownedOnly,setOwnedOnly]=useState(false)
  const [query,setQuery]=useState(focusQuery || '')
  const [group,setGroup]=useState('Todos os temas')
  const ventura=useVenturaPlayback()
  useEffect(()=>{setQuery(focusQuery || '');setOwnedOnly(false);setGroup('Todos os temas')},[focusQuery])
  const owned=CALL_CONTACTS.filter(c=>isCallAvailable(c.id)&&stocks[c.id]>0)
  const total=Object.values(stocks).reduce((a,b)=>a+b,0)
  const list=[...(ownedOnly?owned:CALL_CONTACTS)].filter(c=>matches(c,query)&&(group==='Todos os temas'||c.group===group)).sort((a,b)=>b.price-a.price)
  const groups=['Todos os temas',...new Set(CALL_CONTACTS.map(c=>c.group))]
  return <section className={styles.store} aria-label="Linha Nacional — contactos de chamada" data-call-directory="v8">
    <div className={styles.storeBanner}>
      <div className={styles.kicker}><Radio size={16}/> LINHA NACIONAL <span>•</span> NOVA COLEÇÃO</div>
      <h2>Quem te vai ajudar?</h2>
      <p>A Linha Nacional está a crescer. Explora os novos contactos, que serão disponibilizados gradualmente.</p>
      <div className={styles.storeStats}><span><Headphones size={17}/><b>{CALL_CONTACTS.length}</b> contactos</span><span><PhoneCall size={17}/><b>{pretty(total)}</b> em inventário</span></div>
    </div>
    <div className={styles.storeControls}><FilterBar ownedOnly={ownedOnly} setOwnedOnly={setOwnedOnly} ownedCount={owned.length} query={query} setQuery={setQuery}/><label className={styles.groupFilter}><span>Tema</span><select value={group} onChange={e=>setGroup(e.target.value)} aria-label="Filtrar por tema">{groups.map(g=><option key={g}>{g}</option>)}</select></label></div>
    <p className={styles.storeNotice}><ShieldCheck size={16}/> Contactos em construção não podem ser comprados. As chamadas adquiridas ficam guardadas. Caricaturas IA não oficiais; vozes sintéticas.</p>
    {list.length===0?<div className={styles.empty}>Não encontrámos contactos para esta seleção. <button onClick={()=>{setOwnedOnly(false);setQuery('');setGroup('Todos os temas')}}>Ver todos</button></div>:<div className={styles.storeGrid}>
      {list.map(c=>{const count=stocks[c.id]||0;return <article key={c.id} className={styles.storeCard} data-founder={isFounderContact(c)} data-coming-soon={!isVoiceArchive(c.id)&&!isCallAvailable(c.id)} style={accent(c)}>
        <div className={styles.storeArt}><ContactPortrait contact={c}/>{onGoal&&isCallAvailable(c.id)&&<button type="button" className={styles.storeGoalButton} aria-label={goalId===c.id?`Retirar objetivo: ${c.name}`:`Guardar como objetivo: ${c.name}`} aria-pressed={goalId===c.id} onClick={()=>onGoal(c.id)}><Bookmark size={17} fill={goalId===c.id?'currentColor':'none'}/></button>}<span className={styles.storeTag}>{isVoiceArchive(c.id)?<><AudioLines size={13}/> VOZ ORIGINAL</>:!isCallAvailable(c.id)?<><Lock size={13}/> EM CONSTRUÇÃO</>:isFounderContact(c)?<><Crown size={13}/> FUNDADOR</>:'IA · NÃO OFICIAL'}</span><span className={styles.storeStock} data-owned={count>0}><PhoneCall size={12}/>{pretty(count)}</span></div>
        <div className={styles.storeInfo}><span className={styles.category}>{c.group}</span><h3>{c.name}</h3><p>{c.specialty}</p><small>{c.id==='AID_019'?'Voz original · arquivo':`Voz IA · ${c.voiceLabel}`}</small></div>
        <div className={styles.storeAction}>{isVoiceArchive(c.id)?<><button type="button" onClick={ventura.play}><AudioLines size={16}/> {ventura.playing?'Parar excerto':'Ouvir excerto original'}</button><small>{ventura.failed?'Não foi possível reproduzir · tenta novamente':'Gravação pública · gratuita'}</small></>:!isCallAvailable(c.id)?<><button type="button" disabled><Lock size={16}/> Brevemente</button><small>Indisponível · sem custos</small></>:<><button type="button" disabled={buying!==null||balance<c.price} onClick={()=>onBuy(c.id)} aria-label={`Comprar uma chamada de ${c.name} por ${c.price} Açordas`}>
          {buying===c.id?<><Loader2 size={16} className={styles.spin}/> A comprar…</>:<><Coins size={16}/><b>{pretty(c.price)}</b><ArrowRight size={16}/></>}
        </button><small>{balance<c.price?'Saldo insuficiente':'Açordas / chamada'}</small></>}</div>
      </article>})}
    </div>}
  </section>
}

export function CallChooser({stocks,pending,dialCancelable,openingId,error,onClose,onSelect}:{stocks:CallStocks;pending:boolean;dialCancelable:boolean;openingId:string|null;error:string;onClose:()=>void;onSelect:(id:string,live?:boolean,withMicrophone?:boolean)=>void}) {
  const owned=useMemo(()=>CALL_CONTACTS.filter(c=>isCallAvailable(c.id)&&stocks[c.id]>0),[stocks])
  const [selected,setSelected]=useState(()=>owned[0]?.id||CALL_CONTACTS.find(c=>isVoiceArchive(c.id))?.id||CALL_CONTACTS.find(c=>isCallAvailable(c.id))?.id||CALL_CONTACTS[0].id)
  const [ownedOnly,setOwnedOnly]=useState(false)
  const [query,setQuery]=useState('')
  const ventura=useVenturaPlayback()
  const dialog=useRef<HTMLDivElement|null>(null)
  const before=useRef<HTMLElement|null>(null)
  const pendingRef=useRef(pending&&!dialCancelable);pendingRef.current=pending&&!dialCancelable
  const chosen=CALL_CONTACTS.find(c=>c.id===selected)||CALL_CONTACTS[0]
  const available=isCallAvailable(chosen.id)
  useEffect(()=>{if(!isVoiceArchive(chosen.id))ventura.stop()},[chosen.id])
  const count=available?(stocks[chosen.id]||0):0
  const list=(ownedOnly?owned:CALL_CONTACTS).filter(c=>matches(c,query))
  const total=owned.reduce((n,c)=>n+(stocks[c.id]||0),0)
  useEffect(()=>{if(!pending||!getGamePreference('sfx'))return;return playCallTone('ring',true)},[pending])
  useEffect(()=>{
    before.current=document.activeElement as HTMLElement;dialog.current?.focus()
    const old=document.body.style.overflow;document.body.style.overflow='hidden'
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&!pendingRef.current)onClose()
      if(e.key==='Tab'&&dialog.current){const items=Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled])'));if(!items.length){e.preventDefault();return}if(e.shiftKey&&(document.activeElement===items[0]||document.activeElement===dialog.current)){e.preventDefault();items.at(-1)?.focus()}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0]?.focus()}}
    }
    window.addEventListener('keydown',key)
    return()=>{document.body.style.overflow=old;window.removeEventListener('keydown',key);before.current?.focus()}
  },[onClose])
  // A refresh may remove a previously selected contact. Never silently call a
  // different person: only update selection on the explicit owned filter.
  const filter=(mine:boolean)=>{
    setOwnedOnly(mine);setQuery('')
    if(mine&&!owned.some(c=>c.id===selected)&&owned[0])setSelected(owned[0].id)
  }
  if(typeof document==='undefined')return null
  return createPortal(<div className={styles.overlay}>
    <div className={styles.picker} role="dialog" aria-modal="true" aria-label="Escolher contacto da Linha Nacional" tabIndex={-1} ref={dialog} data-call-chooser="v9" data-pending={pending} data-motion-off={getGamePreference('reducedMotion')} style={accent(chosen)}>
      <header className={styles.header}>
        <div className={styles.brandIcon}><PhoneCall size={24}/></div>
        <div className={styles.headerText}><span>ACORDA PORTUGAL</span><h2>Contactos</h2></div>
        <div className={styles.headerStock} aria-label={stockText(total)}><PhoneCall size={15}/><b>{pretty(total)}</b><small>chamadas</small></div>
        <button type="button" onClick={onClose} disabled={pending} className={styles.close} aria-label="Fechar contactos"><X size={23}/></button>
      </header>
      <div className={styles.pickerBody}>
        <div className={styles.sectionHeading}><div><h3>A quem vais ligar?</h3><p><Clock3 size={14}/> O relógio continua enquanto escolhes.</p><p>Os contactos em construção estão visíveis, mas ainda não podem receber chamadas.</p></div></div>
        <div className={styles.selectedCard} data-founder={isFounderContact(chosen)} data-coming-soon={!isVoiceArchive(chosen.id)&&!available} key={chosen.id}>
          <div className={styles.selectedArt}><ContactPortrait contact={chosen} eager/><span className={styles.selectedSpark}>{isFounderContact(chosen)?<Crown size={15}/>:<Sparkles size={15}/>}</span></div>
          <div className={styles.selectedInfo}><span className={styles.selectedLabel}><i/> {isVoiceArchive(chosen.id)?'VOZ ORIGINAL':!available?'EM CONSTRUÇÃO':isFounderContact(chosen)?'FUNDADOR':'CONTACTO IA'}</span><h3>{chosen.name}</h3><p>{chosen.specialty}</p><small>{chosen.id==='AID_019'?'Voz original · arquivo':`Voz IA · ${chosen.voiceLabel}`}</small><div className={styles.selectedStatus} data-owned={count>0}>{isVoiceArchive(chosen.id)?<><AudioLines size={15}/>Arquivo de voz · gratuito</>:!available?<><Lock size={15}/>{CALL_COMING_SOON}</>:count>0?<><PhoneCall size={15}/>{stockText(count)} {count===1?'disponível':'disponíveis'}</>:<><Lock size={15}/>Na loja · {pretty(chosen.price)} Açordas</>}</div></div>
        </div>
        {chosen.id==='AID_019'&&!pending&&<p role="status" className={styles.storeNotice}><AudioLines size={16}/> {ventura.failed?'Não foi possível reproduzir o áudio. Tenta novamente.':ventura.playing?'A reproduzir a gravação original…':'Excerto de uma intervenção pública sobre consumo de droga em espaços públicos.'}</p>}
        <FilterBar ownedOnly={ownedOnly} setOwnedOnly={filter} ownedCount={owned.length} query={query} setQuery={setQuery} disabled={pending}/>
        <div className={styles.listHeading}><span>{ownedOnly?'Contactos com chamadas':'Todos os contactos'}</span><small>{list.length} resultado{list.length===1?'':'s'}</small></div>
        <div className={styles.contactList}>
          {list.map(c=>{const quantity=stocks[c.id]||0;return <button type="button" key={c.id} className={styles.contactRow} data-founder={isFounderContact(c)} data-coming-soon={!isVoiceArchive(c.id)&&!isCallAvailable(c.id)} aria-pressed={selected===c.id} disabled={pending} style={accent(c)} onClick={()=>setSelected(c.id)}>
            <ContactPortrait contact={c}/><span className={styles.rowText}><b>{c.name}</b><small>{c.specialty}</small></span><span className={styles.rowEnd}><span className={styles.rowStock} data-owned={isCallAvailable(c.id)&&quantity>0}>{isVoiceArchive(c.id)?<><AudioLines size={12}/><span>Voz original</span></>:!isCallAvailable(c.id)?<><Lock size={12}/><span>Em construção</span></>:quantity>0?<>×{pretty(quantity)}</>:<><Lock size={12}/><span>Loja</span></>}</span><span className={styles.radioMark}>{selected===c.id&&<Check size={15}/>}</span></span></button>})}
          {list.length===0&&<div className={styles.empty}>{query?'Sem resultados para esta pesquisa.':'Não tens chamadas destes contactos.'} <button type="button" disabled={pending} onClick={()=>filter(false)}>Ver todos</button></div>}
        </div>
      </div>
      {pending&&<div className={styles.outgoing} role="status" aria-live="polite"><div className={styles.outgoingPortrait}><ContactPortrait contact={CALL_CONTACTS.find(c=>c.id===openingId)||chosen} eager/></div><span>CHAMADA A SAIR</span><h3>{(CALL_CONTACTS.find(c=>c.id===openingId)||chosen).name}</h3><div className={styles.outgoingStatus}><i/> A estabelecer ligação…</div><p>Pode demorar alguns segundos. A ajuda só é descontada quando estiver pronta.</p>{dialCancelable&&<button type="button" className={styles.cancelDial} onClick={onClose}><PhoneOff size={23}/><span>Cancelar chamada</span></button>}</div>}
      <footer className={styles.footer}>
        <div className={styles.sectionHeading}><div><h3>{chosen.id==='AID_019'?'Gravação de arquivo':!available?'Contacto em construção':count>0?'Iniciar chamada':'Contacto sem chamadas'}</h3></div><small>{isVoiceArchive(chosen.id)?'Gratuito':!available?'Brevemente':count>0?'Até 60 seg.':'Disponível na loja'}</small></div>
        {error&&<div className={styles.error} role="alert"><b>Não foi possível ligar</b><p>{error}</p></div>}
        <button type="button" className={styles.callCta} disabled={pending||(!isVoiceArchive(chosen.id)&&(!available||!count))} onClick={()=>isVoiceArchive(chosen.id)?ventura.play():onSelect(chosen.id,true,true)}>
          <div className={styles.callIcon}>{pending?<Loader2 size={22} className={styles.spin}/>:<PhoneCall size={22}/>}</div><span className={styles.callText}><b>{chosen.id==='AID_019'?(ventura.playing?'Parar excerto':'Ouvir excerto original'):!available?'Em construção':pending?'A estabelecer ligação…':count?'Ligar a '+chosen.name:'Adquire uma chamada na loja'}</b><small>{chosen.id==='AID_019'?'Reproduz dentro do jogo · sem custos':!available?'Ainda não disponível · sem custos':pending?'Só descontamos quando estiver pronta.':'Fala pelo microfone e ouve o contacto'}</small></span><ArrowRight size={20}/></button>
        {!isVoiceArchive(chosen.id)&&<div className={styles.alternatives}><button type="button" disabled={pending||!count} onClick={()=>onSelect(chosen.id,true,false)}><MessageCircle size={19}/><span><b>Texto + voz</b><small>Sem microfone</small></span></button><button type="button" disabled={pending||!count} onClick={()=>onSelect(chosen.id,false)}><AudioLines size={19}/><span><b>Pista gravada</b><small>Sem conversa IA</small></span></button></div>}
        <p className={styles.disclosure}><ShieldCheck size={13}/><span>{isVoiceArchive(chosen.id)?'Excerto real de uma intervenção pública; não é uma resposta à pergunta nem uma chamada do próprio.':'Uma chamada por partida. Avatar IA do fundador e caricaturas IA não oficiais; vozes sintéticas. O microfone é enviado à IA na chamada por voz.'}</span></p>
      </footer>
    </div>
  </div>,document.body)
}
