'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import Link from 'next/link'
import {Swords,Users,Trophy,CalendarDays,ShieldCheck,ArrowRight,Flag,RefreshCw,Clock} from 'lucide-react'
import {SiteHeader} from '@/components/site-header'
import {useAuth} from '@/components/auth-provider'
import {auth} from '@/lib/firebase'
import {MatchPresenter} from '@/components/quiz/match-presenter'
import type {PublicQuestion} from '@/lib/competition-core'
import type {RoyaleMode} from '@/lib/royale-core'
import s from '@/components/competition/competition.module.css'
type Room={id:string;mode:RoyaleMode;capacity:number;state:string;serverNow:number;startAt:number;expiresAt:number;deadline:number;round:number;total:number;winner:string|null;rewarded:boolean;reason:string|null;players:{uid:string;name:string;district:string;status:string;answered:boolean;score:number}[];myStatus:string;selected:number|null;question:PublicQuestion|null;reveal:{correct:number;explanation:string}|null}
type Schedule={id:string;startAt:number;opensAt:number}
const label=(m:RoyaleMode)=>m==='weekly'?'Grande Desafio Nacional':'Battle Royale '+m
const dateText=(n:number)=>new Intl.DateTimeFormat('pt-PT',{timeZone:'Europe/Lisbon',weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}).format(new Date(n))
export default function RoyalePage(){
  const {user,authResolved}=useAuth(),uid=user?.uid
  const [room,setRoom]=useState<Room|null>(null),[schedule,setSchedule]=useState<Schedule|null>(null),[offset,setOffset]=useState(0),[now,setNow]=useState(Date.now()),[busy,setBusy]=useState(false),[error,setError]=useState('')
  const lock=useRef<Promise<void>|null>(null),generation=useRef(0)
  const request=useCallback(async(body:Record<string,unknown>,quiet=false)=>{
    if(!uid||(quiet&&lock.current))return
    const g=generation.current
    if(!quiet){setBusy(true);setError('')}
    while(lock.current)await lock.current
    if(generation.current!==g)return
    let release!:()=>void
    lock.current=new Promise<void>(resolve=>{release=resolve})
    try{
      const current=auth.currentUser
      if(!current||current.uid!==uid)return
      const token=await current.getIdToken()
      if(auth.currentUser?.uid!==uid||generation.current!==g)return
      const res=await fetch('/api/royale',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},credentials:'same-origin',cache:'no-store',body:JSON.stringify(body)})
      const data=await res.json()
      if(auth.currentUser?.uid!==uid||generation.current!==g)return
      if(!res.ok)throw new Error(data.error||'Erro na sincronização.')
      setRoom(data.room);setSchedule(data.schedule);setOffset(data.serverNow-Date.now());setError('')
    }catch(e){if(generation.current===g&&auth.currentUser?.uid===uid)setError(e instanceof Error?e.message:'Erro na sincronização.')}
    finally{lock.current=null;release();if(!quiet&&generation.current===g)setBusy(false)}
  },[uid])
  useEffect(()=>{
    generation.current++;setRoom(null);setSchedule(null);setError('');setBusy(false)
    if(!uid)return
    void request({action:'status'},true)
    const timer=setInterval(()=>{if(!document.hidden)void request({action:'status'},true)},2500)
    return()=>{clearInterval(timer);generation.current++}
  },[uid,request])
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(timer)},[])
  const serverNow=now+offset
  const seconds=Math.max(0,Math.ceil(((room?.deadline||0)-serverNow)/1000))
  const waitingSeconds=Math.max(0,Math.ceil(((room?.startAt||0)-serverNow)/1000))
  const active=room?.players.filter(p=>p.status==='active').length||0
  const eligible=!!schedule&&serverNow>=schedule.opensAt&&serverNow<schedule.startAt
  const leave=()=>{if(!room)return;if(['playing','reveal'].includes(room.state)&&room.myStatus==='active'&&!confirm('Sair agora significa desistir da competição. Continuar?'))return;void request({action:'leave'})}
  if(!authResolved)return <div className={s.shell}><SiteHeader/><main className={s.main}>A sincronizar sessão…</main></div>
  if(!uid||user?.isAnonymous)return <div className={s.shell}><SiteHeader/><main className={s.main}><section className={s.hero}><span className={s.eyebrow}>Competição nacional · Eliminação</span><h1>Battle Royale</h1><p>Compete contra jogadores reais. Sobrevive às rondas e disputa o troféu nacional.</p><Link className={s.primary} href="/entrar?redirect=/jogar/royale">Entrar para competir <ArrowRight size={18}/></Link></section></main></div>
  const q=room?.question,finished=room?.state==='finished'||room?.state==='cancelled'
  return <div className={s.shell}>{(!room||room.state==='waiting'||finished)&&<SiteHeader/>}<main className={s.main}>
    {error&&<div role="alert" className={s.notice+' '+s.error}>{error} <button className={s.button} disabled={busy} onClick={()=>request({action:'status'})}><RefreshCw size={15}/> Atualizar</button></div>}
    {!room?<><header className={s.hero}><span className={s.eyebrow}>🇵🇹 Sobrevive. Domina. Conquista.</span><h1>Arena de Eliminação</h1><p>O servidor controla perguntas, tempo e classificação. Em cada ronda, avança a melhor metade. Acertos primeiro, depois total de respostas certas, velocidade nas respostas corretas e desempate aleatório se tudo for igual. Sem ajudas pagas.</p></header>
      <div className={s.grid}>{(['20','50'] as const).map(mode=><section className={s.card} key={mode}><Swords className={s.icon}/><h2>Battle Royale {mode}</h2><p>Até {mode} jogadores reais. Início quando a sala enche ou após dois minutos se houver pelo menos quatro jogadores; expira ao fim de cinco minutos se não houver participantes suficientes.</p><button className={s.primary} disabled={busy} onClick={()=>request({action:'join',mode})}><Users size={18}/> Entrar na arena</button></section>)}</div>
      <section id="weekly" className={s.hero}><CalendarDays className={s.icon}/><span className={s.eyebrow}>Evento oficial semanal · 50 lugares</span><h2>Grande Desafio Nacional</h2><p>Domingos às 20:00 de Portugal continental. Inscrições entre as 19:50 e as 20:00; mínimo quatro jogadores reais. Uma arena, um campeão.</p><p>{schedule?'Próxima sessão: '+dateText(schedule.startAt):'A sincronizar horário do servidor…'}</p><button disabled={busy||!eligible} className={s.primary} onClick={()=>request({action:'join',mode:'weekly'})}><Trophy size={18}/>{eligible?'Inscrever-me agora':'Inscrições fechadas'}</button><small>O vencedor recebe o troféu se pelo menos quatro jogadores responderem e o campeão acertar pelo menos uma pergunta.</small></section><Link className={s.button} href="/competicao?tab=trofeus">A minha sala de troféus</Link>
    </>:room.state==='waiting'?<section className={s.quizPanel}><Users className={s.icon}/><h2>{label(room.mode)}</h2><div className={s.result}>{room.players.length}/{room.capacity}</div><p>{room.mode==='weekly'?'Início oficial: '+dateText(room.startAt):waitingSeconds>0?'Início possível em '+waitingSeconds+' segundos':'À espera de pelo menos quatro jogadores'}</p><p>Jogadores reais inscritos</p><div className={s.rows}>{room.players.map(p=><div key={p.uid} className={s.row}><Users size={17}/><span>{p.name}{p.uid===uid?' (tu)':''}<small>{p.district?' · '+p.district:''}</small></span><b>Pronto</b></div>)}</div><button className={s.button} disabled={busy} onClick={leave}>Sair da sala</button></section>:
    finished?<section className={s.quizPanel}><Trophy className={s.icon}/><h2>{room.state==='cancelled'?'Competição cancelada':room.winner===uid?'Campeão!':room.winner?'Competição concluída':'Sem campeão'}</h2><p>{room.reason}</p>{room.winner&&<p>Vencedor: <strong>{room.players.find(p=>p.uid===room.winner)?.name}</strong></p>}<p>{room.winner===uid?(room.rewarded?'Troféu oficial guardado na tua coleção.':'Esta partida não cumpriu os requisitos para atribuir troféu.'):''}</p><div className={s.actions}><button disabled={busy} className={s.primary} onClick={leave}>Voltar às arenas</button><Link className={s.button} href="/competicao?tab=trofeus">Sala de troféus</Link></div></section>:
    <><section className={s.quizPanel}><div className={s.eyebrow}><ShieldCheck size={17}/> {label(room.mode)} · {active} sobreviventes</div><div className={s.clock}><span>Ronda {room.round+1}</span><span>{room.state==='reveal'?'Eliminação':seconds+' s'}</span></div><div className={s.bar}><i style={{width:room.state==='reveal'?'100%':Math.min(100,seconds/20*100)+'%'}}/></div>
    {room.myStatus!=='active'&&<p role="status" className={s.notice}>Foste eliminado. Podes acompanhar a partida até ao fim.</p>}
    <MatchPresenter categorySlug={q?.category||'portugal'} compact roundKey={room.id+':'+room.round} round={room.round} questionId={q?.id} prompt={q?.question||''} moment={room.state==='reveal'?room.selected===room.reveal?.correct?'correct':'wrong':room.selected!==null?'locked':'question'}/>
    <h2>{q?.question||'A preparar a próxima ronda…'}</h2><div className={s.options}>{q?.options.map((o,i)=><button key={i} className={s.option} disabled={busy||room.myStatus!=='active'||room.state!=='playing'||room.selected!==null||seconds<=0} data-state={room.reveal?(room.reveal.correct===i?'correct':room.selected===i?'wrong':''):room.selected===i?'selected':''} onClick={()=>request({action:'answer',room:room.id,round:room.round,choice:i})}><b>{'ABCD'[i]}</b>{o}</button>)}</div>
    {room.reveal&&<p className={s.notice}>{room.reveal.explanation}</p>}<button disabled={busy} className={s.button} onClick={leave}><Flag size={16}/> {room.myStatus==='active'?'Desistir':'Sair da arena'}</button></section>
    <section className={s.card}><h2>Classificação da ronda</h2><div className={s.rows}>{[...room.players].sort((a,b)=>Number(b.status==='active')-Number(a.status==='active')||b.score-a.score).map(p=><div key={p.uid} className={s.row}><span>{p.status==='active'?'🟢':'⚪'}</span><span>{p.name}{p.uid===uid?' (tu)':''}<small> · {p.status==='active'?(p.answered?'Já respondeu':'Em jogo'):p.status==='left'?'Desistiu':'Eliminado'}</small></span><b>{p.score}</b></div>)}</div></section></>}
  </main></div>
}
