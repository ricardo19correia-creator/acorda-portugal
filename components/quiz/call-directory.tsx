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

function VenturaArchive() {
  const [track,setTrack]=useState<'original'|'montagem'|null>(null)
  const [failed,setFailed]=useState(false)
  const choose=(value:'original'|'montagem')=>{setFailed(false);setTrack(value)}
  return <section aria-label="Gravações de arquivo do André Ventura" style={{border:'1px solid #6d5940',borderRadius:12,padding:12,margin:'8px 0',background:'#161b20',color:'#f5e8ce'}}>
    <b>Voz original · Arquivo</b>
    <p style={{fontSize:12,margin:'6px 0'}}>Apenas gravações reais de uma intervenção pública. A chamada sintética está desativada. Os excertos locais aguardam a reposição dos ficheiros originais. Não são respostas às perguntas do jogo.</p>
    <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
      <button type="button" disabled={track==='original'&&!failed} onClick={()=>choose('original')} style={{padding:8,borderRadius:8,border:'1px solid #8b744d',background:'#2b241a',color:'#f5e8ce'}}>Gravação completa</button>
      <button type="button" disabled={track==='montagem'&&!failed} onClick={()=>choose('montagem')} style={{padding:8,borderRadius:8,border:'1px solid #8b744d',background:'#2b241a',color:'#f5e8ce'}}>Excertos de arquivo</button>
    </div>
    {track&&!failed&&<audio key={track} controls preload="metadata" style={{width:'100%',marginTop:8}} src={'/audio/ventura-archive/'+track+'.mp3'} onError={()=>setFailed(true)}/>}
    {failed&&<p role="status" style={{fontSize:12}}>O ficheiro de áudio ainda não está disponível nesta versão.</p>}
    <a href="https://youtube.com/shorts/2zJD8mW9oGk" target="_blank" rel="noopener noreferrer" style={{display:'inline-block',marginTop:8,color:'#f5d399',textDecoration:'underline',fontSize:12}}>Abrir vídeo de referência no YouTube</a>
  </section>
}

export function ContactStore({stocks,balance,buying,onBuy,goalId,onGoal,focusQuery}:{stocks:CallStocks;balance:number;buying:string|null;onBuy:(id:string)=>void;goalId?:string;onGoal?:(id:string)=>void;focusQuery?:string}) {
  const [ownedOnly,setOwnedOnly]=useState(false)
  const [query,setQuery]=useState(focusQuery || '')
  const [group,setGroup]=useState('Todos os temas')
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
        <div className={styles.storeAction}>{isVoiceArchive(c.id)?<><button type="button" onClick={()=>window.open('https://youtube.com/shorts/2zJD8mW9oGk','_blank','noopener,noreferrer')}><AudioLines size={16}/> Ouvir original</button><small>Vídeo de arquivo · gratuito</small></>:!isCallAvailable(c.id)?<><button type="button" disabled><Lock size={16}/> Brevemente</button><small>Indisponível · sem custos</small></>:<><button type="button" disabled={buying!==null||balance<c.price} onClick={()=>onBuy(c.id)} aria-label={`Comprar uma chamada de ${c.name} por ${c.price} Açordas`}>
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
  const dialog=useRef<HTMLDivElement|null>(null)
  const before=useRef<HTMLElement|null>(null)
  const pendingRef=useRef(pending&&!dialCancelable);pendingRef.current=pending&&!dialCancelable
  const chosen=CALL_CONTACTS.find(c=>c.id===selected)||CALL_CONTACTS[0]
  const available=isCallAvailable(chosen.id)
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
        {chosen.id==='AID_019'&&!pending&&<VenturaArchive/>}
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
        <button type="button" className={styles.callCta} disabled={pending||(!isVoiceArchive(chosen.id)&&(!available||!count))} onClick={()=>isVoiceArchive(chosen.id)?window.open('https://youtube.com/shorts/2zJD8mW9oGk','_blank','noopener,noreferrer'):onSelect(chosen.id,true,true)}>
          <div className={styles.callIcon}>{pending?<Loader2 size={22} className={styles.spin}/>:<PhoneCall size={22}/>}</div><span className={styles.callText}><b>{chosen.id==='AID_019'?'Ouvir gravação original':!available?'Em construção':pending?'A estabelecer ligação…':count?'Ligar a '+chosen.name:'Adquire uma chamada na loja'}</b><small>{chosen.id==='AID_019'?'Abre o vídeo de arquivo · sem custos':!available?'Ainda não disponível · sem custos':pending?'Só descontamos quando estiver pronta.':'Fala pelo microfone e ouve o contacto'}</small></span><ArrowRight size={20}/></button>
        {!isVoiceArchive(chosen.id)&&<div className={styles.alternatives}><button type="button" disabled={pending||!count} onClick={()=>onSelect(chosen.id,true,false)}><MessageCircle size={19}/><span><b>Texto + voz</b><small>Sem microfone</small></span></button><button type="button" disabled={pending||!count} onClick={()=>onSelect(chosen.id,false)}><AudioLines size={19}/><span><b>Pista gravada</b><small>Sem conversa IA</small></span></button></div>}
        <p className={styles.disclosure}><ShieldCheck size={13}/><span>{isVoiceArchive(chosen.id)?'Gravação pública de arquivo; não é uma chamada nem uma resposta do próprio ao jogador.':'Uma chamada por partida. Avatar IA do fundador e caricaturas IA não oficiais; vozes sintéticas. O microfone é enviado à IA na chamada por voz.'}</span></p>
      </footer>
    </div>
  </div>,document.body)
}
