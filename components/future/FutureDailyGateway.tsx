'use client'

import { useEffect,useState } from 'react'
import Link from 'next/link'
import type { User } from 'firebase/auth'
import { FuturePlayStage } from './FuturePlayStage'
import { MatchResultStage, ResultHero, resultStyles as rs } from '@/components/quiz/match-result-stage'
import type { WeeklyRow } from '@/lib/future-week'
import { futureArchiveStart,lisbonDate,type PublicForecast } from '@/lib/future-daily-edition'

type Board={state:'daily';day:string;serverNow:number;clientSeenAt:number;themes:[string,string][];questions:PublicForecast[];week:string;ranking:WeeklyRow[]}
type SaveReceipt={questionId:string;choice:number;xpEarned:number;totalXp:number}
const endpoint='/api/futuro/jogo'
export function FutureDailyGateway({user,authResolved,onAvailability,onPlayingChange}:{
  user:User|null;authResolved:boolean;onAvailability:(open:boolean)=>void;onPlayingChange:(playing:boolean)=>void
}){
  const [board,setBoard]=useState<Board|null>(null)
  const [error,setError]=useState('')
  const [retry,setRetry]=useState(0)
  const [theme,setTheme]=useState<string|null>(null)
  const [index,setIndex]=useState(0)
  const [completed,setCompleted]=useState(false)
  const [selectedDay,setSelectedDay]=useState('')
  useEffect(()=>{
    if(!authResolved)return
    const controller=new AbortController()
    setBoard(null);setTheme(null);setIndex(0);setCompleted(false);setError('');onPlayingChange(false)
    if(!selectedDay)onAvailability(false)
    void (async()=>{
      try{
        const token=user?await user.getIdToken():undefined
        if(controller.signal.aborted)return
        const res=await fetch(endpoint+(selectedDay?'?dia='+encodeURIComponent(selectedDay):''),{cache:'no-store',signal:controller.signal,headers:token?{Authorization:'Bearer '+token}:{}})
        const data=await res.json()
        if(!res.ok)throw new Error(data.error||'Erro na ligação.')
        if(!controller.signal.aborted&&data.state==='daily'){
          setBoard({...data,clientSeenAt:performance.now()});onAvailability(true)
        }else if(!controller.signal.aborted&&selectedDay){setError('Ainda não há uma edição para esse dia.')}
      }catch(error){if(!controller.signal.aborted)setError(error instanceof Error?error.message:'Erro na ligação.')}
    })()
    return()=>controller.abort()
  },[user,authResolved,retry,selectedDay,onAvailability,onPlayingChange])

  if(!board)return error?<div className="rounded-xl border border-rose-300/30 p-4" role="alert">
    {error}{selectedDay&&<button type="button" className="ml-3 text-cyan-200 underline" onClick={()=>setSelectedDay('')}>Voltar a hoje</button>}<button type="button" className="ml-3 text-cyan-200 underline" onClick={()=>setRetry(x=>x+1)}>Tentar novamente</button>
  </div>:null

  const active=board.questions.filter(q=>q.category===theme)
  const current=active[index]
  const themeName=board.themes.find(([id])=>id===theme)?.[1]||''
  const acertos=board.questions.filter(q=>q.status==='resolved'&&q.chosen!==undefined&&q.result?.choice===q.chosen).length
  const pendentes=board.questions.filter(q=>q.status==='pending'&&q.chosen!==undefined).length
  async function save(questionId:string,choice:number):Promise<SaveReceipt>{
    if(!user||!board)throw new Error('Inicia sessão para guardar a previsão.')
    const res=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+await user.getIdToken()},
      body:JSON.stringify({day:board.day,questionId,choice})})
    const data=await res.json()
    if(!res.ok)throw new Error(data.error||'Não foi possível guardar a previsão.')
    if(data.questionId!==questionId||data.choice!==choice||!Number.isSafeInteger(data.xpEarned)||data.xpEarned<0)throw new Error('Não foi possível confirmar a gravação.')
    setBoard(prev=>prev?.day===board.day?{...prev,questions:prev.questions.map(q=>q.id===questionId?{...q,chosen:choice}:q)}:prev)
    return data
  }
  const estimatedServerNow=board.serverNow+Math.max(0,performance.now()-board.clientSeenAt)
  const today=lisbonDate(estimatedServerNow)
  if(completed&&theme&&user){
    const saved=active.filter(q=>q.chosen!==undefined).length
    const resolved=active.filter(q=>q.chosen!==undefined&&q.status==='resolved').length
    const leave=()=>{setCompleted(false);setTheme(null);onPlayingChange(false)}
    return <MatchResultStage tone="jade" theme="future" mode="DESAFIA O FUTURO" matchKey={board.day+theme}><main className={rs.main}><div className={rs.spotlight}><ResultHero theme="future" tone="jade" title={saved===active.length?'PREVISÕES REGISTADAS!':'SESSÃO CONCLUÍDA'} caption="Os acertos só contam depois da confirmação oficial." category={themeName} score={saved} label="PREVISÕES GUARDADAS" matchKey={board.day+theme}/><section className={rs.metrics}><div className={rs.panel+' '+rs.metric}><div><small>Guardadas</small><b>{saved} / {active.length}</b></div></div><div className={rs.panel+' '+rs.metric}><div><small>Já verificadas</small><b>{resolved}</b></div></div></section></div></main><footer className={rs.actions}><button className={rs.primaryButton} onClick={leave}>Voltar aos temas</button><div className={rs.actionRow}><button className={rs.secondaryButton} onClick={()=>{setCompleted(false);setIndex(0)}}>Rever previsões</button><Link className={rs.secondaryButton} href="/jogar">Jogar</Link><Link className={rs.secondaryButton} href="/">Menu</Link></div></footer></MatchResultStage>
  }
  if(current&&user)return <FuturePlayStage theme={themeName} index={index} total={active.length} question={current}
    serverNow={estimatedServerNow} onBack={()=>{setTheme(null);onPlayingChange(false)}}
    onNext={()=>{if(index+1<active.length)setIndex(index+1);else {setCompleted(true)}}} onSave={save}/>

  return <section className="future-gateway space-y-5" aria-labelledby="temas-do-futuro">
    <div className="future-edition p-4">
      <h2 id="temas-do-futuro" className="text-xl font-bold">Temas da edição</h2>
      <label className="mt-2 flex items-center gap-2 text-sm text-slate-300">Data <input aria-label="Data da edição" className="rounded border border-cyan-500/30 bg-slate-900 p-1" type="date" min={futureArchiveStart(today)} max={today} value={selectedDay||board.day} onChange={e=>setSelectedDay(e.currentTarget.value)}/></label>
      {selectedDay&&selectedDay!==today&&<button type="button" className="mt-2 text-sm text-cyan-200 underline" onClick={()=>setSelectedDay('')}>Voltar à edição de hoje</button>}
      <p className="mt-1 text-sm text-slate-300">O primeiro palpite em cada pergunta dá XP. Os acertos contam quando sair o resultado oficial.</p>
      {user?<p className="future-confirmation mt-3 text-sm text-emerald-300">{acertos} acertos confirmados nesta edição · {pendentes} à espera de resultado</p>:
        <Link href="/entrar?redirect=%2Fjogar%2Ffuturo" className="mt-3 inline-block rounded-lg bg-emerald-300 px-4 py-2 font-bold text-slate-950">Entrar para jogar</Link>}
    </div>
    <details className="future-ranking p-4">
      <summary className="cursor-pointer font-bold">Ranking semanal</summary>
      {board.ranking.length?<ol className="mt-3 space-y-2">{board.ranking.map((r,i)=><li key={i} className="flex items-center justify-between gap-2 text-sm"><span>{r.rank}. {r.displayName}</span><strong>{r.points} acertos</strong></li>)}</ol>:
        <p className="mt-2 text-sm text-slate-300">Ainda não há resultados publicados nesta semana.</p>}
    </details>
    <div className="future-theme-list grid gap-3 sm:grid-cols-2">
      {board.themes.map(([id,name])=>{
        const entries=board.questions.filter(q=>q.category===id), selected=entries.filter(q=>q.chosen!==undefined).length
        const open=entries.filter(q=>q.status==='open').length
        const first=entries.findIndex(q=>q.status==='open'&&q.chosen===undefined)
        return <button type="button" key={id} disabled={!user} onClick={()=>{setIndex(first<0?0:first);setTheme(id);onPlayingChange(true)}}
          className="future-theme-card min-h-24 p-4 text-left text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300 disabled:opacity-70">
          <span aria-hidden="true" className="future-theme-art" style={{backgroundImage:`url(/images/categories/${id}.webp)`}}/><span aria-hidden="true" className="future-theme-emblem">{({portugal:"✦","futebol-portugues":"⚽",geografia:"◎",atualidade:"▤",cultura:"❖","portugal-politico":"⚜"} as Record<string,string>)[id]||"✧"}</span><span className="future-theme-copy"><strong className="block">{name}</strong><span className="text-sm text-emerald-200">{selected}/{entries.length} previstas · {open} abertas</span><span aria-hidden="true" className="future-mini-progress"><i style={{width:`${entries.length?selected/entries.length*100:0}%`}}/></span></span>
        </button>
      })}
    </div>
  </section>
}
