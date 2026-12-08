'use client'
import { useCallback,useEffect,useRef,useState,Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Swords, Search, ShieldCheck, Share2, Users, Trophy, ArrowRight, Flag, X, RefreshCw } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { useAuth } from '@/components/auth-provider'
import { competitionRequest,shareText,speakHost } from '@/components/competition/client'
import { getArenaAssets } from '@/lib/arena-assets'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { Host } from '@/components/competition/Host'
import { leagueFor, type PublicQuestion } from '@/lib/competition-core'
import s from '@/components/competition/competition.module.css'
type View={id:string;state:string;kind:string;round:number;total:number;deadline:number;serverNow:number;winner:string|null;reason:string|null;players:{uid:string;name:string;district:string;rating:number;score:number;answered:boolean;arena:string}[];question:PublicQuestion|null;selected:number|null;reveal:{correct:number;explanation:string}|null;reward:{xp:number;coins:number;rating:number}|null}
function Competitive(){
  const {user,authResolved}=useAuth(),params=useSearchParams()
  const [code,setCode]=useState(params.get('codigo')||''),[match,setMatch]=useState<View|null>(null),[searching,setSearching]=useState(false),[wait,setWait]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[now,setNow]=useState(Date.now()),[offset,setOffset]=useState(0),[notice,setNotice]=useState('')
  const running=useRef<Promise<void>|null>(null),lastVoice=useRef(''),uid=user?.uid,mid=match?.id,phase=match?.state
  const run=useCallback(async(body:Record<string,unknown>,quiet=false)=>{
    if(quiet&&running.current)return
    if(!quiet){setBusy(true);setError('')}
    while(running.current)await running.current
    let release!:()=>void
    running.current=new Promise<void>(resolve=>{release=resolve})
    try{
      const data=await competitionRequest(body)
      if(data.match){const v=data.match as View;setMatch(v);setSearching(false);setOffset(v.serverNow-Date.now());setError('')}
      else if(data.state==='search'){setWait(data.wait||0);setSearching(true)}
      else if(data.state==='idle'){setSearching(false);setMatch(null)}
    }catch(e){setError((e as Error).message);if(!quiet)setSearching(false)}
    finally{running.current=null;release();if(!quiet)setBusy(false)}
  },[])
  useEffect(()=>{if(uid)void run({mode:'queue',action:'resume'})},[uid,run])
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),350);return()=>clearInterval(t)},[])
  useEffect(()=>{if(!uid||(!searching&&!mid)||phase==='finished'||phase==='cancelled')return;const t=setInterval(()=>{if(mid)void run({mode:'match',action:'poll',id:mid},true);else void run({mode:'queue',action:'search'},true)},2500);return()=>clearInterval(t)},[uid,searching,mid,phase,run])
  useEffect(()=>{if(!match)return;const key=match.id+':'+match.state+':'+match.round;if(lastVoice.current===key)return;lastVoice.current=key;if(match.state==='playing')speakHost(match.round===0?'A arena está pronta. Primeira pergunta!':'Pergunta '+(match.round+1));if(match.state==='finished')speakHost(match.winner===uid?'Parabéns, campeão!':match.winner?'Boa partida.':'Temos um empate!')},[match,uid])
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
    match.state==='finished'||match.state==='cancelled'?<div className={s.quiz}><div className={s.quizPanel}><Trophy className={s.icon}/><h2>{match.state==='cancelled'?'Partida cancelada':match.winner===uid?'Vitória!':match.winner===null?'Empate':'Derrota'}</h2><div className={s.result}>{match.players.find(p=>p.uid===uid)?.score||0} – {match.players.find(p=>p.uid!==uid)?.score||0}</div><Host message={match.reason||'Resultado oficial'}/>{match.reward&&<p>+{match.reward.xp} XP · +{match.reward.coins} Açordas · Rating {match.reward.rating}</p>}<div className={s.actions}><button className={s.primary} onClick={()=>{setMatch(null);setSearching(false)}}><RefreshCw size={17}/> Novo desafio</button><Link href="/competicao?tab=liga" className={s.button}>Ver classificação</Link></div></div></div>:
    <div className={s.quiz}><div className={s.eyebrow}>🇵🇹 {match.kind==='ranked'?'Duelo oficial':'Duelo de amigos'} · Sem ajudas</div><div className={s.players}>{match.players.map((p,i)=><div key={p.uid} style={{gridColumn:i===0?1:3}} className={s.player}><UserAvatar playerId={p.uid} name={p.name} size="sm" isCurrentUser={uid===p.uid} showBadge={false}/><b style={{display:'block'}}>{p.name}{uid===p.uid?' (tu)':''}</b><small> · {leagueFor(p.rating).name}</small><strong>{p.score}</strong><small>{p.answered?'Já respondeu':'A responder'}</small></div>)}<div className={s.vs} style={{gridColumn:2,gridRow:1}}>VS</div></div>
      <div className={s.quizPanel} style={arena?{backgroundImage:'linear-gradient(180deg,#071c22e8,#0b2523f5),url('+arena.duelBackground+')',backgroundSize:'cover',backgroundPosition:'center'}:undefined}><div className={s.mini}>{arena?.name||'Arena oficial'}</div><div className={s.clock}><span>Pergunta {match.round+1}/{match.total}</span><span>{match.state==='reveal'?'Resultado':seconds+' s'}</span></div><div className={s.bar}><i style={{width:match.state==='reveal'?'100%':Math.min(100,seconds/30*100)+'%'}}/></div><Host message={match.state==='reveal'?'Resultado desta ronda':match.selected!==null?'Resposta bloqueada. A aguardar o adversário.':'A resposta está nas tuas mãos.'}/><h2>{q?.question||'A preparar a arena…'}</h2><div className={s.options}>{q?.options.map((o,i)=><button key={i} className={s.option} disabled={busy||match.selected!==null||match.state!=='playing'||seconds<=0} data-state={match.reveal?(match.reveal.correct===i?'correct':match.selected===i?'wrong':''):match.selected===i?'selected':''} onClick={()=>run({mode:'match',action:'answer',id:match.id,round:match.round,choice:i})}><b>{'ABCD'[i]}</b>{o}</button>)}</div>{match.reveal&&<p className={s.notice}>{match.reveal.explanation}</p>}</div><button className={s.button} onClick={exit}><Flag size={16}/> Desistir</button>
    </div>}
  </main></div>
}
export default function Page(){return <Suspense fallback={<div className={s.main}>A carregar a arena…</div>}><Competitive/></Suspense>}
