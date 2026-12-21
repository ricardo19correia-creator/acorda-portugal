'use client'
import { useCallback,useEffect,useRef,useState,Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Swords, Search, ShieldCheck, Share2, Users, Trophy, ArrowRight, Flag, X, RefreshCw } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { useAuth } from '@/components/auth-provider'
import { competitionRequest,shareText } from '@/components/competition/client'
import { getArenaAssets } from '@/lib/arena-assets'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { Host } from '@/components/competition/Host'
import { leagueFor, ROUND_MS, type PublicQuestion } from '@/lib/competition-core'
import s from '@/components/competition/competition.module.css'
import ms from '@/components/quiz/match-arena.module.css'
import { AnswerOption, type AnswerState } from '@/components/quiz/answer-option'
import { ArenaAtmosphere } from '@/components/quiz/arena-vista'
import { StudioFrame } from '@/components/quiz/studio-frame'
import { RoundSpectacle, LockMeter, type RoundState } from '@/components/quiz/round-spectacle'
import { getArenaPresentation } from '@/lib/arena-presentation'
import { setGlobalArenaMatchActive } from '@/lib/game-active-state'
import { cleanQuestionPrompt } from '@/src/lib/cleanPrompt'
import { Clock } from 'lucide-react'
import { MatchResultStage, ResultDuelHero, resultStyles as rs } from '@/components/quiz/match-result-stage'
type View={id:string;state:string;kind:string;round:number;total:number;deadline:number;serverNow:number;winner:string|null;reason:string|null;players:{uid:string;name:string;district:string;rating:number;score:number;answered:boolean;arena:string}[];question:PublicQuestion|null;selected:number|null;reveal:{correct:number;explanation:string}|null;reward:{xp:number;coins:number;rating:number}|null}
function Competitive(){
  const {user,authResolved}=useAuth(),params=useSearchParams()
  const [code,setCode]=useState(params.get('codigo')||''),[match,setMatch]=useState<View|null>(null),[searching,setSearching]=useState(false),[wait,setWait]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[now,setNow]=useState(Date.now()),[offset,setOffset]=useState(0),[notice,setNotice]=useState('')
  const running=useRef<Promise<void>|null>(null),uid=user?.uid,mid=match?.id,phase=match?.state
  const run=useCallback(async(body:Record<string,unknown>,quiet=false)=>{
    if(quiet&&running.current)return
    if(!quiet){setBusy(true);setError('')}
    while(running.current)await running.current
    let release!:()=>void
    running.current=new Promise<void>(resolve=>{release=resolve})
    try{
      const data=await competitionRequest(body)
      if(data.match){const v=data.match as View;const received=Date.now();setMatch(v);setSearching(false);setNow(received);setOffset(v.serverNow-received);setError('')}
      else if(data.state==='search'){setWait(data.wait||0);setSearching(true)}
      else if(data.state==='idle'){setSearching(false);setMatch(null)}
    }catch(e){setError((e as Error).message);if(!quiet)setSearching(false)}
    finally{running.current=null;release();if(!quiet)setBusy(false)}
  },[])
  useEffect(()=>{if(uid)void run({mode:'queue',action:'resume'})},[uid,run])
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),350);return()=>clearInterval(t)},[])
  useEffect(()=>{if(!uid||(!searching&&!mid)||phase==='finished'||phase==='cancelled')return;const t=setInterval(()=>{if(mid)void run({mode:'match',action:'poll',id:mid},true);else void run({mode:'queue',action:'search'},true)},mid?1000:2500);return()=>clearInterval(t)},[uid,searching,mid,phase,run])

  const active=phase==='playing'||phase==='reveal'
  useEffect(()=>{setGlobalArenaMatchActive(active);return()=>setGlobalArenaMatchActive(false)},[active])

  const exit=async()=>{if(match&&['playing','reveal','waiting'].includes(match.state)){if(!confirm('Sair desta partida? Se estiver em curso, conta como desistência.'))return;await run({mode:'match',action:'surrender',id:match.id})}else if(searching)await run({mode:'queue',action:'cancel'});else setMatch(null)}
  const seconds=Math.max(0,Math.ceil(((match?.deadline||0)-(now+offset))/1000)),q=match?.question,arena=match?getArenaAssets(match.players.find(p=>p.uid===uid)?.arena):null
  if(!authResolved)return <div className={s.shell}><SiteHeader/><main className={s.main}>A sincronizar sessão…</main></div>
  if(!user)return <div className={s.shell}><SiteHeader/><main className={s.main}><div className={s.hero}><p className={s.eyebrow}>Liga nacional · 1v1</p><h1>Arena Competitiva</h1><p>Desafia jogadores reais e constrói o teu rating. Todos jogam com as mesmas perguntas e sem vantagens compradas.</p><Link className={s.primary} href={'/entrar?redirect='+encodeURIComponent('/jogar/competitivo'+(code?'?codigo='+code:''))}>Iniciar sessão <ArrowRight size={17}/></Link> <Link className={s.button} href="/jogar/treino">Experimentar primeiro</Link></div></main></div>
  return <div className={s.shell}>{(!match||['waiting','finished','cancelled'].includes(match.state))&&<SiteHeader/>}<main className={s.main}>
    {error&&<div className={s.notice+' '+s.error} role="alert">{error} <button className={s.button} onClick={()=>{setError('');if(mid)void run({mode:'match',action:'poll',id:mid})}}>Tentar novamente</button></div>}
    {!match?<><header className={s.hero}><div className={s.eyebrow}><ShieldCheck size={17}/> 1v1 · Liga Portuguesa</div><h1>Arena Competitiva</h1><p>O mesmo tempo. As mesmas perguntas. Nenhuma ajuda paga. O teu talento decide.</p><Link className={s.button} href="/competicao?tab=liga"><Trophy size={17}/> Ver a liga</Link></header>
      {searching?<section className={s.card}><video className={s.queueVideo} src="/videos/multiplayer-matchmaking.mp4" autoPlay loop muted playsInline/><h2>À procura de um adversário real…</h2><p>{Math.floor(wait/1000)} segundos · Procuramos primeiro jogadores com rating semelhante. Podes jogar com amigos por código, sem alterar a liga.</p>{wait>=28000&&<p className={s.notice}>Ainda não encontrámos ninguém compatível. Podes continuar à espera ou experimentar o Desafio Diário.</p>}<div className={s.actions}><button className={s.button} onClick={exit}><X size={16}/> Cancelar procura</button><Link className={s.button} href="/competicao?tab=diario" onClick={()=>void run({mode:'queue',action:'cancel'})}>Desafio Diário</Link></div></section>:
      <div className={s.grid}><section className={s.card}><Swords className={s.icon}/><h2>Duelo oficial</h2><p>10 perguntas, 30 segundos por ronda, rating Elo e recompensas por mérito (pelo menos 3 respostas de cada jogador). Sem bots.</p><button disabled={busy} className={s.primary} onClick={()=>run({mode:'queue',action:'search'})}><Search size={18}/> Procurar adversário</button></section>
      <section className={s.card}><Users className={s.icon}/><h2>Desafiar amigo</h2><p>Cria uma sala privada e partilha o convite. As partidas amigáveis não alteram a liga.</p><button className={s.button} disabled={busy} onClick={()=>run({mode:'queue',action:'create'})}>Criar sala</button><input value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="Código de sala" maxLength={12} aria-label="Código de sala"/><button disabled={busy||code.length!==12} className={s.primary} onClick={()=>run({mode:'queue',action:'join',code})}>Entrar na sala</button></section></div>}
      <div className={s.actions}><Link className={s.button} href="/jogar/duelo?casual=1">Modo livre com ajudas (não classificativo)</Link><Link className={s.button} href="/competicao?tab=clubes">Grupos de amigos</Link></div>
    </>:match.state==='waiting'?<div className={s.quiz}><div className={s.quizPanel}><Users className={s.icon}/><h2>Sala privada</h2><p>O teu amigo pode abrir o convite ou escrever o código.</p><div className={s.code}>{match.id}</div><div className={s.actions}><button className={s.primary} onClick={async()=>{try{await shareText('Desafia-me no Acorda Portugal! '+location.origin+'/jogar/competitivo?codigo='+match.id);setNotice('Convite pronto a partilhar.')}catch{setNotice('Copia o código da sala.')}}}><Share2 size={16}/> Partilhar convite</button><a className={s.button} target="_blank" rel="noopener noreferrer" href={'https://wa.me/?text='+encodeURIComponent('Desafia-me no Acorda Portugal! '+location.origin+'/jogar/competitivo?codigo='+match.id)}>WhatsApp</a><button className={s.button} onClick={exit}>Cancelar</button></div><p>{notice||'À espera de um amigo…'}</p></div></div>:
    match.state==='finished'||match.state==='cancelled'?<MatchResultStage tone={match.winner===uid?'gold':match.winner===null?'jade':'ember'} theme="competitive" mode="ARENA COMPETITIVA" matchKey={match.id}>
      <main className={rs.main}><div className={rs.duelSpotlight}>
        <ResultDuelHero theme="competitive" tone={match.winner===uid?'gold':match.winner===null?'jade':'ember'} title={match.state==='cancelled'?'PARTIDA CANCELADA':match.winner===uid?'VITÓRIA!':match.winner===null?'EMPATE!':'DERROTA'} caption={match.reason||'Resultado oficial'}/>
        <div className={rs.duelPlayers}>{match.players.map(p=><div key={p.uid} className={rs.panel+' '+rs.duelPlayer} data-winner={match.winner===p.uid} data-player-side={p.uid===uid?'own':'other'}><b>{p.name}{p.uid===uid?' · TU':''}</b><small>{p.district}</small><strong>{p.score.toLocaleString('pt-PT')}</strong><small>PONTOS</small></div>)}</div>
      </div><div className={rs.side}>
        {match.reward&&<section className={rs.rewards} aria-label="Recompensas"><div className={rs.panel+' '+rs.reward}><div><b>+{match.reward.xp}</b><small>XP ganho</small></div></div><div className={rs.panel+' '+rs.reward}><div><b>+{match.reward.coins}</b><small>Açordas</small></div></div><div className={rs.panel+' '+rs.reward}><div><b>{match.reward.rating}</b><small>Rating</small></div></div></section>}
        <div className={rs.status}>{match.state==='cancelled'?'Partida cancelada':match.reward?'Resultado confirmado':'Resultado oficial'}</div>
        {notice&&<p className={rs.status} role="status">{notice}</p>}{error&&<p className={rs.status} data-state="error" role="alert">{error}</p>}
      </div></main>
      <footer className={rs.actions}><button className={rs.primaryButton} onClick={()=>{setMatch(null);setSearching(false)}}><RefreshCw size={17}/> Novo desafio</button><div className={rs.actionRow}>{match.state==='finished'&&<button className={rs.secondaryButton} disabled={busy} onClick={()=>{setNotice('Partilha o novo código com o teu adversário para uma desforra amigável.');void run({mode:'queue',action:'create'})}}><Swords size={17}/> Desforra</button>}<Link href="/competicao?tab=liga" className={rs.secondaryButton}>Classificação</Link><Link href="/competicao?tab=trofeus" className={rs.secondaryButton}>Troféus</Link></div></footer>
    </MatchResultStage>:
    <div className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-[#050b13]" data-competitive-live>
      <div className={ms.duel} data-match-stage="pulso-da-nacao-v2-competitivo" data-round-state={match.state==='reveal'?(match.selected===-1?'timeout':match.selected===match.reveal?.correct?'correct':'wrong'):match.selected!==null?'locked':'idle'} style={getArenaPresentation(arena?.duelBackground).style}>
        <ArenaAtmosphere path={arena?.duelBackground} feedback={match.state==='reveal'?(match.selected===-1?'timeout':match.selected===match.reveal?.correct?'correct':'wrong'):match.selected!==null?'locked':'idle'}/>
        <RoundSpectacle state={(match.state==='reveal'?(match.selected===-1?'timeout':match.selected===match.reveal?.correct?'correct':'wrong'):match.selected!==null?'locked':'idle') as RoundState}/>
        <div className={ms.duelTitle}>
          <img src="/brand/logo.png" alt="Acorda Portugal"/>
          <span>{match.kind==='ranked'?'Duelo nacional · Liga portuguesa':'Duelo de amigos'}<small>{arena?.name||'Arena oficial'}</small></span>
          <button type="button" className={ms.action} onClick={exit} disabled={busy} aria-label="Desistir da partida"><Flag size={14}/> Desistir</button>
        </div>
        {error&&<div className={s.notice+' '+s.error} role="alert">{error} <button type="button" onClick={()=>void run({mode:'match',action:'poll',id:match.id})}>Tentar novamente</button></div>}
        <div className={ms.duelLayout}>
          <div className={ms.duelLeft}>
            <div className={ms.duelHud} style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) auto minmax(0,1fr)',alignItems:'center',gap:8}}>
              {[...match.players].sort((a,b)=>Number(b.uid===uid)-Number(a.uid===uid)).map((p,i)=><div key={p.uid} style={{gridColumn:i===0?1:3,gridRow:1}} className={'flex min-w-0 items-center gap-2 '+(i===0?'':'flex-row-reverse text-right')}>
                <div className="shrink-0"><UserAvatar playerId={p.uid} name={p.name} size="sm" isCurrentUser={uid===p.uid} showBadge={false}/></div>
                <div className="min-w-0 flex-1"><b className="block truncate text-xs sm:text-sm text-amber-50" title={p.name}>{p.name}{uid===p.uid?' (tu)':''}</b><span className="block text-[10px] text-amber-200/80">{leagueFor(p.rating).name}</span><strong className="block text-xl leading-none font-black text-amber-200 tabular-nums">{p.score} <small className="text-[9px] text-white/70">pts</small></strong><span className="block text-[10px] text-emerald-100/90">{p.answered?'Já respondeu':'A responder'}</span></div>
              </div>)}
              <div style={{gridColumn:2,gridRow:1}} className="flex flex-col items-center text-amber-200 font-black"><span className="text-lg italic drop-shadow-lg">VS</span><span className="text-[10px] tabular-nums">{match.round+1}/{match.total}</span></div>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs font-bold text-amber-100"><span className="uppercase tracking-wider">{match.state==='reveal'?'Resultado':match.selected!==null?'Resposta registada':'Pergunta '+(match.round+1)+'/'+match.total}</span><span className={'flex items-center gap-1 rounded-full border px-3 py-1 font-mono tabular-nums '+(seconds<=5&&match.state==='playing'?'border-rose-400 bg-rose-950/90 text-rose-200':'border-amber-300/70 bg-slate-950/80 text-amber-100')}><Clock size={14}/>{match.state==='reveal'?'Revelação':seconds+' s'}</span></div>
              <div className="h-2 w-full overflow-hidden rounded-full border border-amber-300/50 bg-slate-950/90 p-px"><div className={'h-full rounded-full transition-[width] duration-300 '+(seconds<=5&&match.state==='playing'?'bg-rose-500':'bg-gradient-to-r from-emerald-500 via-emerald-300 to-amber-200')} style={{width:match.state==='reveal'?'100%':Math.min(100,seconds/(ROUND_MS/1000)*100)+'%'}}/></div>
            </div>
            <div className={ms.duelPrompt}>
              <div className={ms.duelQuestion} data-feedback={match.state==='reveal'?(match.selected===-1?'timeout':match.selected===match.reveal?.correct?'correct':'wrong'):match.selected!==null?'locked':'idle'}>
                <StudioFrame/><h1 className="break-words text-center text-white">{cleanQuestionPrompt(q?.question||'A preparar a arena…')}</h1>
              </div>
              {match.state==='playing'&&match.selected!==null&&<div className={ms.feedback} data-state="locked" role="status"><span className={ms.lockDot}/> Resposta registada · A aguardar adversário <LockMeter/></div>}
              {match.state==='playing'&&match.selected===null&&seconds===0&&<div className={ms.feedback} data-state="locked" role="status">Tempo esgotado · A sincronizar a ronda…</div>}
              {match.state==='reveal'&&<div className={ms.feedback} data-state={match.selected===-1?'timeout':match.selected===match.reveal?.correct?'correct':'wrong'} role="status">{match.selected===-1?'Tempo esgotado':match.selected===match.reveal?.correct?'Resposta certa!':'Resposta incorreta'}</div>}
            </div>
          </div>
          <div className={ms.duelRight}>
            <div className={ms.options} data-resolving={match.state==='playing'&&match.selected!==null}>
              {q?.options.map((o,i)=>{
                const selected=match.selected===i
                const state:AnswerState=match.reveal?(match.reveal.correct===i?'correct':selected?'wrong':'muted'):selected?'selected':'idle'
                return <AnswerOption key={i} optionKey={(['A','B','C','D'] as const)[i]} text={o} state={state} isSelected={selected} disabled={busy||match.selected!==null||match.state!=='playing'||seconds<=0} onSelect={()=>void run({mode:'match',action:'answer',id:match.id,round:match.round,choice:i})}/>
              })}
            </div>
            {match.reveal?.explanation&&<p className="rounded-lg border border-amber-200/30 bg-slate-950/85 px-3 py-2 text-center text-xs text-amber-50" role="status">{match.reveal.explanation}</p>}
          </div>
        </div>
      </div>
    </div>}

  </main></div>
}
export default function Page(){return <Suspense fallback={<div className={s.main}>A carregar a arena…</div>}><Competitive/></Suspense>}
