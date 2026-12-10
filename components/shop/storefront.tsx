'use client'

import Link from 'next/link'
import { ArrowDownUp, ArrowRight, Bookmark, Check, ChevronRight, Coins, Compass, Crown, Gamepad2, Grid2X2, Headphones, Layers, MessageSquare, PhoneCall, Search, Sparkles, Target, Trophy, User, X, Zap } from 'lucide-react'
import { AID_ARTWORK } from '@/lib/aid-artwork'
import styles from './storefront.module.css'

export const STORE_TABS = [
  { id: 'destaques', label: 'Destaques', icon: Compass },
  { id: 'ajudas', label: 'Ajudas', icon: Zap },
  { id: 'contactos', label: 'Linha Nacional', icon: Headphones },
  { id: 'arenas', label: 'Arenas', icon: Gamepad2 },
  { id: 'avatars', label: 'Avatares', icon: User },
  { id: 'molduras', label: 'Molduras', icon: Sparkles },
  { id: 'titulos', label: 'Títulos', icon: Trophy },
  { id: 'taunts', label: 'Reações 1v1', icon: MessageSquare },
  { id: 'todos', label: 'Catálogo', icon: Grid2X2 },
  { id: 'comprar_acordas', label: 'Açordas', icon: Coins },
] as const
export type StoreTab = typeof STORE_TABS[number]['id']
export const isStoreTab = (value: string | null): value is StoreTab => STORE_TABS.some(tab => tab.id === value)
export type StoreSort = 'catalogo' | 'preco-asc' | 'preco-desc'
export type StoreAvailability = 'todos' | 'acessivel' | 'por-adquirir'
export const formatAcordas = (value: number) => value.toLocaleString('pt-PT')
export const foldShopSearch = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-PT').trim()

export interface StoreGoalItem {
  id: string
  name: string
  priceValue: number
  category: StoreTab
  image?: string
  rarity?: string
  badge?: string
}
export function storeGoalProgress(price: number, balance: number) {
  const safePrice = Math.max(0, Number.isFinite(price) ? price : 0)
  const safeBalance = Math.max(0, Number.isFinite(balance) ? balance : 0)
  return { missing: Math.max(0, safePrice - safeBalance), percent: safePrice ? Math.min(100, Math.floor(100 * safeBalance / safePrice)) : 100 }
}
export function StoreHeader({ tab, navigate, signedIn, authResolved, loading, balance }: {
  tab: StoreTab; navigate: (tab: StoreTab) => void; signedIn: boolean; authResolved: boolean; loading: boolean; balance: number
}) {
  return <>
    <header className={styles.storeHeader}>
      <div><span className={styles.kicker}><span/> ACORDA PORTUGAL</span><h1>Loja <span>nacional</span></h1><p>{tab==='molduras'?'MOLDURAS DE AVATAR · Coleciona e mostra o teu conhecimento com estilo.':`${STORE_TABS.find(t=>t.id===tab)?.label || 'Coleção nacional'} · Prepara-te para a próxima vitória.`}</p></div>
      {signedIn ? <button className={styles.wallet} onClick={() => navigate('comprar_acordas')} type="button" aria-label="Ver pacotes de Açordas"><Coins size={19}/><span><small>O teu saldo</small><b>{loading ? '…' : formatAcordas(balance)}</b></span><ChevronRight size={17}/></button>
        : <Link className={styles.wallet} href="/entrar"><User size={18}/><span><small>Conta</small><b>{authResolved ? 'Entrar' : 'A verificar…'}</b></span></Link>}
    </header>
    <nav className={styles.navigation} aria-label="Secções da loja">
      {STORE_TABS.slice(0,8).map(({id,label,icon:Icon}) => <button key={id} type="button" data-selected={tab===id} aria-current={tab===id?'page':undefined} onClick={()=>navigate(id)}><Icon aria-hidden="true" size={20}/><span>{label}</span></button>)}
    </nav>
    <div className={styles.secondaryNav}><button type="button" aria-pressed={tab==='todos'} onClick={()=>navigate('todos')}><Grid2X2 size={15}/> Catálogo completo {tab==='todos'&&<Check size={14}/>}</button><Link href="/perfil?tab=inventario" aria-label="A minha coleção"><Layers size={15}/> Coleção <ChevronRight size={14}/></Link><button type="button" aria-pressed={tab==='comprar_acordas'} onClick={()=>navigate('comprar_acordas')}><Coins size={15}/> Açordas <ChevronRight size={14}/></button></div>
  </>
}

export function StoreSectionTitle({ eyebrow, title, description, onMore, moreLabel = 'Ver todos' }: { eyebrow?: string; title: string; description?: string; onMore?: () => void; moreLabel?: string }) {
  return <div className={styles.sectionTitle}><div>{eyebrow&&<span className={styles.kicker}>{eyebrow}</span>}<h2>{title}</h2>{description&&<p>{description}</p>}</div>{onMore&&<button type="button" onClick={onMore}>{moreLabel}<ArrowRight size={15}/></button>}</div>
}
export function StoreHero({ navigate }: { navigate: (tab: StoreTab) => void }) {
  return <section className={styles.hero} aria-label="Prepara a tua próxima partida">
    <div className={styles.heroCopy}><span className={styles.heroLabel}><Zap size={14}/> EQUIPAMENTO DE JOGO</span><h2>O teu<br/><em>arsenal.</em></h2><p>Três ajudas. Mais opções quando cada resposta conta.</p><button type="button" onClick={()=>navigate('ajudas')}>Preparar partida <ArrowRight size={17}/></button></div>
    <div className={styles.heroArt} aria-hidden="true"><div className={styles.orbit}/><div className={styles.plate}/><img className={styles.relicLeft} src={AID_ARTWORK.AID_003} alt=""/><img className={styles.relicRight} src={AID_ARTWORK.AID_004} alt=""/><img className={styles.relicMain} src={AID_ARTWORK.AID_002} alt=""/><div className={styles.heroSpark}/></div>
  </section>
}

export function GoalButton({ id, name, selected, onSelect }: { id: string; name: string; selected: boolean; onSelect: (id: string) => void }) {
  return <button className={styles.goalButton} type="button" aria-label={selected ? `Retirar objetivo: ${name}` : `Guardar como objetivo: ${name}`} aria-pressed={selected} title={selected?'Retirar objetivo':'Guardar objetivo'} onClick={()=>onSelect(id)}><Bookmark size={17} fill={selected?'currentColor':'none'}/></button>
}

export function StoreGoal({ item, balance, ready, owned, signedIn, onOpen, onClear, onBrowse, onBuy }: { item: StoreGoalItem | null; balance: number; ready: boolean; owned: boolean; signedIn: boolean; onOpen: () => void; onClear: () => void; onBrowse: () => void; onBuy?: () => void }) {
  const progress = item ? storeGoalProgress(item.priceValue,balance) : null
  return <section className={styles.goal} aria-label="O teu objetivo de compra">
    <div className={styles.goalHeader}><div className={styles.goalIcon}><Target size={23}/></div><div><span className={styles.kicker}>A TUA PRÓXIMA CONQUISTA</span><h2>O teu objetivo</h2></div>{item&&<button type="button" className={styles.clearGoal} onClick={onClear} aria-label="Remover objetivo"><X size={18}/></button>}</div>
    {item&&progress ? <>
      <div className={styles.goalItem}>{item.image&&<img src={item.image} alt="" loading="lazy"/>}<div><b>{item.name}</b><small>{formatAcordas(item.priceValue)} Açordas</small></div><button type="button" onClick={onOpen} aria-label="Ver item"><ChevronRight size={19}/></button></div>
      {ready ? <><div className={styles.goalStatus}><span>{owned?'Já faz parte da tua coleção':progress.missing===0?'Saldo suficiente':`Faltam ${formatAcordas(progress.missing)} Açordas`}</span><b>{owned?100:progress.percent}%</b></div><div className={styles.progress} role="progressbar" aria-label="Progresso do objetivo" aria-valuenow={owned?100:progress.percent} aria-valuemin={0} aria-valuemax={100}><i style={{width:`${owned?100:progress.percent}%`}}/></div></>:<p className={styles.goalDescription}>A carregar o saldo da tua conta…</p>}
      <div className={styles.goalActions}>{owned ? <button type="button" onClick={onClear}>Escolher outro objetivo <ArrowRight size={15}/></button> : ready&&progress.missing===0 ? <button type="button" onClick={onBuy??onOpen}>{onBuy?'Ver compra':'Ver objetivo'} <ArrowRight size={15}/></button> : <Link href="/jogar">Jogar e ganhar <ArrowRight size={15}/></Link>}<Link className={styles.secondaryLink} href="/cofre">Cofre diário</Link></div>
    </> : <><p className={styles.goalDescription}>{signedIn?'Marca um item com o símbolo de favorito e acompanha quanto falta para o poderes adquirir.':'Explora o catálogo. Inicia sessão para guardares o teu próximo objetivo.'}</p><div className={styles.goalActions}><button type="button" onClick={onBrowse}>Escolher objetivo <ArrowRight size={15}/></button><Link className={styles.secondaryLink} href="/jogar">Ganhar Açordas</Link></div></>}
    <small className={styles.goalNote}>Preferência guardada neste dispositivo · só moeda virtual</small>
  </section>
}

export function FeaturedCollection({ item, eyebrow, description, onOpen, selected, onSelect, image }: { item: StoreGoalItem; eyebrow: string; description: string; onOpen: () => void; selected: boolean; onSelect: (id:string)=>void; image?: string }) {
  return <article className={styles.featuredCard}><div className={styles.featureArt}><img src={image||item.image} alt="" loading="lazy"/><div className={styles.featureGradient}/><span>{eyebrow}</span><GoalButton id={item.id} name={item.name} selected={selected} onSelect={onSelect}/></div><div className={styles.featureBody}><h3>{item.name}</h3><p>{description}</p><div><b><Coins size={15}/>{formatAcordas(item.priceValue)} <small>Açordas</small></b><button type="button" onClick={onOpen}>Ver <ChevronRight size={16}/></button></div></div></article>
}
/** The phone is a gameplay aid; the contact catalogue is only its purchase flow. */
export function CallAidShortcut({ contactCount, fromPrice, ownedCalls }: {
  contactCount: number; fromPrice: number; ownedCalls?: number
}) {
  return <Link href="/loja?tab=contactos" className={styles.callAidShortcut} data-aid="telefone">
    <span className={styles.callAidIcon} aria-hidden="true"><PhoneCall size={29}/></span>
    <div className={styles.callAidCopy}>
      <span className={styles.callAidLabel}>Linha Nacional · {contactCount} contactos</span>
      <h3>Ajuda do telefone</h3>
      <p>Liga a uma personagem IA para te ajudar com a pergunta.</p>
      <small>A partir de <b>{formatAcordas(fromPrice)} Açordas</b>{ownedCalls !== undefined && <> · {formatAcordas(ownedCalls)} {ownedCalls === 1 ? 'chamada disponível' : 'chamadas disponíveis'}</>}</small>
    </div>
    <span className={styles.callAidAction}><span>Escolher contacto</span><ChevronRight size={19}/></span>
  </Link>
}

export function StoreSearch({ query, setQuery, sort, setSort, availability, setAvailability, count }: {
  query:string;setQuery:(q:string)=>void;sort:StoreSort;setSort:(s:StoreSort)=>void;availability:StoreAvailability;setAvailability:(s:StoreAvailability)=>void;count:number
}) {
  return <div className={styles.searchPanel}><label className={styles.search}><Search size={19}/><input aria-label="Pesquisar produtos" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Pesquisar na loja…" type="search"/>{query&&<button type="button" aria-label="Limpar pesquisa" onClick={()=>setQuery('')}><X size={17}/></button>}</label><div className={styles.searchOptions}><label><ArrowDownUp size={15}/><select aria-label="Ordenar produtos" value={sort} onChange={e=>setSort(e.target.value as StoreSort)}><option value="catalogo">Em destaque</option><option value="preco-asc">Menor preço</option><option value="preco-desc">Maior preço</option></select></label><label><select aria-label="Filtrar disponibilidade" value={availability} onChange={e=>setAvailability(e.target.value as StoreAvailability)}><option value="todos">Todos os itens</option><option value="acessivel">Ao meu alcance</option><option value="por-adquirir">Por adquirir</option></select></label></div><small>{count} {count===1?'produto':'produtos'}</small></div>
}
