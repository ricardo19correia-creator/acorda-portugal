'use client'
import { MeritArenaScene } from '@/components/merit-arena-scene'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Crown, ChevronRight, Check, Gift, Lock, Trophy } from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { SiteHeader } from '@/components/site-header'
import { journeyProgress, JOURNEY_FINAL_ARENA_ID, JOURNEY_MAX, MASTERY_CATEGORIES, MASTERY_TARGETS, masteryLevel, masteryReward, JOURNEY_MILESTONES, journeyReward, type JourneyReward } from '@/lib/journey'
import s from './Journey.module.css'
type Snapshot={xp:number;coins:number;claimed:string[];ready:string[];categories:Record<string,number>}
export default function JourneyBoard(){
  const {user,authResolved}=useAuth()
  const [data,setData]=useState<Snapshot|null>(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState<string|null>(null)
  const [selected,setSelected]=useState<string|null>(null)
  const [notice,setNotice]=useState('')
  const refresh=useCallback(async()=>{
    if(!user){setData(null);return}
    try{setError('');const token=await user.getIdToken();const r=await fetch('/api/journey',{headers:{Authorization:'Bearer '+token},cache:'no-store'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Erro na sincronização.');setData(d)}
    catch(e){setError(e instanceof Error?e.message:'Erro na sincronização.')}
  },[user])
  useEffect(()=>{void refresh()},[refresh])
  const claim=async(reward:JourneyReward)=>{
    if(!user||busy)return
    setBusy(reward.id);setError('');setNotice('')
    try{const r=await fetch('/api/journey',{method:'POST',headers:{Authorization:'Bearer '+await user.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({claimId:reward.id})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Não foi possível recolher.');setData(d);setNotice(d.claimedNow?'Prémio recebido: '+reward.label:'Este prémio já foi recebido.')}
    catch(e){setError(e instanceof Error?e.message:'Erro na sincronização.')}
    finally{setBusy(null)}
  }
  const prog=data?journeyProgress(data.xp):null
  const renderClaim=(reward:JourneyReward)=>
    data?.claimed.includes(reward.id)?<span className={s.state}><Check size={12} style={{display:'inline'}}/> Recebido</span>:
    data?.ready.includes(reward.id)?<button className={s.claim} disabled={!!busy} onClick={()=>void claim(reward)}>{busy===reward.id?'A recolher…':<><Gift size={14}/> Recolher</>}</button>:
    <span className={s.state}><Lock size={12} style={{display:'inline'}}/> {data?'Por desbloquear':'Por confirmar'}</span>
  return <main className={s.page} data-journey-board={"national-"+JOURNEY_MAX}>
    <SiteHeader/>
    <div className={s.content}>
      <section className={s.hero}><div className={s.heroTop}><div><span className={s.kicker}>Acorda Portugal · Progressão oficial</span><h1>Jornada<br/>Nacional</h1><p>Conhece. Evolui. Deixa a tua marca.</p></div><div className={s.medal}><Crown aria-hidden="true"/></div></div>
        {prog?<><div className={s.level}>{prog.level}<small> / {JOURNEY_MAX.toLocaleString('pt-PT')}</small></div><div className={s.track} role="progressbar" aria-label="Progresso para o próximo nível" aria-valuenow={Math.round(prog.percent)}><i style={{width:prog.percent+'%'}}/></div><div className={s.info}><span>{prog.xp.toLocaleString('pt-PT')} XP</span><span>{prog.level===JOURNEY_MAX?'Nível máximo':prog.remaining.toLocaleString('pt-PT')+' XP para subir'}</span></div><div className={s.stats}><div className={s.stat}><b>{Object.values(data!.categories).filter(c=>c>=90).length}/18</b><span>Maestrias máximas</span></div><div className={s.stat}><b>{data!.ready.length}</b><span>Prémios disponíveis</span></div><div className={s.stat}><b>{data!.claimed.length}</b><span>Prémios recebidos</span></div></div></>:<p>{authResolved&&!user?'Inicia sessão para evoluíres e desbloqueares prémios.':'A confirmar o teu progresso…'}</p>}
      </section>
      {notice&&<div className={s.notice} role="status">{notice}</div>}
      {error&&<div className={s.notice+' '+s.error} role="alert">{error} <button className={s.retry} onClick={()=>void refresh()}>Tentar novamente</button></div>}
      {authResolved&&!user&&<Link href="/entrar" className={s.claim}>Iniciar sessão <ChevronRight size={14}/></Link>}
      <section><div className={s.sectionHeading}><h2>Prémios por nível</h2><small>{JOURNEY_MILESTONES.length} prémios únicos</small></div><p className={s.muted}>O teu XP anterior conta integralmente. O prestígio histórico não muda.</p><div className={s.milestones}>{JOURNEY_MILESTONES.map(level=>{const r=journeyReward(level);return <article key={level} className={s.milestone}><span className={s.kicker}>Nível</span><strong>{level}</strong><p>{r.label}</p>{renderClaim(r)}</article>})}</div><div className={s.meritReward}><MeritArenaScene arena={JOURNEY_FINAL_ARENA_ID}/><span>TRONO DA NAÇÃO · NÍVEL {JOURNEY_MAX}</span></div></section>
      <section><div className={s.sectionHeading}><h2>Maestrias</h2><small>18 categorias · 10 níveis</small></div><p className={s.muted}>Cada pergunta oficial acertada pela primeira vez desde esta atualização conta para a sua categoria. Os acertos repetidos não dão progresso adicional.</p>
        <div className={s.grid}>{MASTERY_CATEGORIES.map(([slug,name,icon,color])=>{
          const count=data?.categories[slug]??0, level=masteryLevel(count), active=selected===slug
          return <div key={slug} style={{display:'contents'}}><button className={s.tile} data-active={active} aria-expanded={active} onClick={()=>setSelected(active?null:slug)}><div className={s.art} style={{backgroundImage:'url("/images/categories/'+slug+'.webp")'}}><span className={s.badge}>{icon}</span><span className={s.tier} style={{color}}>{data?'NV '+level+'/10':'MAESTRIA'}</span></div><div className={s.tileBody}><b>{name}</b><div className={s.track}><i style={{width:(data?count/90*100:0)+'%'}}/></div><small>{data?.claimed.includes('mastery_'+slug+'_5')?'🏅 Especialista · ':''}{data?count+'/90 acertos':'Explorar prémios'} {data?.ready.some(id=>id.startsWith('mastery_'+slug+'_'))?' · 🎁':''}</small></div></button>
          {active&&<article className={s.details}><div className={s.row}><h3>{icon} {name}</h3><button className={s.retry} onClick={()=>setSelected(null)}>Fechar</button></div><div className={s.meritReward}><MeritArenaScene arena={'arena_mastery_'+slug}/><span>RECOMPENSA MÁXIMA · MAESTRIA 10</span></div><Link className={s.play} href={'/jogar?cat='+slug}>Jogar esta categoria <ChevronRight size={15}/></Link>{MASTERY_TARGETS.map((target,i)=>{const r=masteryReward(slug,i+1);return <div className={s.rewardRow} key={r.id}><span>{i+1}</span><div><b>{r.label}</b><small>{target} respostas distintas</small></div>{renderClaim(r)}</div>})}</article>}</div>
        })}</div>
      </section>
      <aside className={s.notice}><Trophy size={18} style={{display:'inline',color:'#e4c17b'}}/> Os prémios de mérito não estão à venda. As molduras, os títulos e as arenas recolhidos ficam na tua coleção. O XP de perguntas difíceis é calculado no servidor, segundo a dificuldade oficial disponível em cada tema.</aside>
      <Link href="/jogar" className={s.play}>Voltar à central de jogo <ChevronRight size={16}/></Link>
    </div>
  </main>
}
