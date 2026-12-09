'use client'
import React from 'react'
import { Activity, Radio, Users, Gamepad2, Swords, Trophy, Coins, ShieldCheck, AlertTriangle, Brain, MessageSquare, Clock, Target, CreditCard, ArrowRight } from 'lucide-react'

const fmt=(n:any)=>typeof n==='number'?n.toLocaleString('pt-PT'):'—'
const when=(d:any)=>d?new Date(d).toLocaleString('pt-PT',{timeZone:'Europe/Lisbon',dateStyle:'short',timeStyle:'short'}):'—'
const card='rounded-2xl border border-emerald-300/15 bg-[#101e29]/90 p-4 shadow-lg shadow-black/20'
const activityLabel:Record<string,string>={browsing:'A navegar',playing:'A jogar',duel:'Em duelo'}
const tiles=[
  ['online','Online agora','jogadores',Radio],['totalUsers','Perfis na base de dados','identidades',Users],['playing','A jogar quiz','multiplayer',Gamepad2],
  ['duelling','Em duelo','multiplayer',Swords],['activeMatchesCount','Salas de duelo','multiplayer',Swords],['queue','Fila de espera','multiplayer',Clock],
  ['completedMatchesCount','Quizzes processados','estatisticas',Trophy],['eventParticipants','Coroa · participantes','eventos',Trophy],['totalQuestions','Perguntas oficiais','perguntas',Brain],['chaosQuestions','Modo Maluco · novas','perguntas',Brain],
  ['feedback','Tickets de suporte','feedback',MessageSquare],['reports','Denúncias registadas','comunidade',AlertTriangle],['missionUsers','Perfis com missões','missoes',Target],['purchases','Compras Google Play','monetizacao',CreditCard],
] as const
export function DashboardView({data,onNavigateToModule,error,isRefreshing,onRefresh,mode='dashboard'}:{data:any,onNavigateToModule:(moduleId:string)=>void,error?:string|null,isRefreshing?:boolean,onRefresh?:()=>void,mode?:string}){
  const k=data?.kpis
  return <div className="space-y-5">
    <section className="relative overflow-hidden rounded-3xl border border-emerald-500/25 bg-gradient-to-br from-emerald-950 via-slate-950 to-slate-900 p-5 sm:p-8 shadow-xl">
      <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-amber-400/10 blur-3xl pointer-events-none"/>
      <div className="relative">
        <div className="flex flex-wrap gap-2 items-center text-xs uppercase tracking-widest font-black text-amber-300"><ShieldCheck size={16}/> ACORDA PORTUGAL · ACESSO PRIVADO</div>
        <h1 className="text-2xl sm:text-4xl font-black text-white mt-3">{mode==='dashboard'?'Sala de Comando':mode==='estatisticas'?'Estatísticas reais':mode==='alertas'?'Central de alertas':'Monitorização territorial'}</h1>
        <p className="text-sm text-slate-300 mt-2">Ricardo, acompanha a atividade efetiva do jogo e entra diretamente em cada módulo de administração.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className={'text-xs font-bold px-3 py-2 rounded-full border '+(error?'border-red-500/40 text-red-300':'border-emerald-500/40 text-emerald-300')}>
            {error?'Dados indisponíveis':data?'● Monitorização a cada 15 s':'A obter dados…'}
          </span>
          <span className="text-xs text-slate-400">Última leitura: {when(data?.updatedAt)}{isRefreshing?' · a atualizar':''}</span>
          {onRefresh&&<button onClick={onRefresh} disabled={isRefreshing} className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold">Atualizar agora</button>}
        </div>
      </div>
    </section>
    {error&&<div role="alert" className="rounded-xl border border-red-500/40 bg-red-950/50 p-4 text-sm text-red-200">{error} {data?'Os valores abaixo pertencem à última leitura válida.':''}</div>}
    {!data&&!error&&<p className="text-sm text-slate-400">A ligar ao servidor…</p>}
    {mode==='dashboard'&&<button onClick={()=>onNavigateToModule("identidades")} className="w-full text-left rounded-2xl border border-amber-400/40 bg-gradient-to-r from-[#233a30] to-[#101e29] p-4 flex items-center gap-3"><ShieldCheck size={26} className="text-amber-300 shrink-0"/><div className="flex-1"><b className="text-white">Central de identidades</b><p className="text-xs text-slate-300">Verifica registos Google, email e perfis sem conta Firebase.</p></div><ArrowRight size={20} className="text-amber-300"/></button>}
    {mode==='dashboard'&&<div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{tiles.map(([key,label,tab,Icon])=><button key={key} onClick={()=>onNavigateToModule(tab)} className={card+' text-left hover:border-emerald-400/50 transition-colors'}>
      <div className="text-xs text-slate-400 flex gap-2 items-center"><Icon className="text-emerald-300 shrink-0" size={16}/>{label}</div><div className="mt-2 text-2xl font-black text-white tabular-nums">{fmt(k?.[key])}</div>
    </button>)}</div>}
    {(mode==='dashboard'||mode==='distritos')&&<section className={card}>
      <div className="flex items-center justify-between gap-2 mb-4"><h2 className="font-black text-white text-lg flex items-center gap-2"><Radio size={20} className="text-emerald-400"/> Jogadores em direto</h2><button className="text-xs text-emerald-300 font-bold" onClick={()=>onNavigateToModule('jogadores')}>Gerir jogadores →</button></div>
      <p className="text-xs text-slate-400 mb-3">Presença autenticada, com expiração em 45 segundos. Não são contados bots.</p>
      {!data?<p className="text-sm text-slate-400">Sem leitura disponível.</p>:data.players?.length?<div className="divide-y divide-white/10">{data.players.map((p:any)=><div key={p.uid} className="py-3 flex flex-wrap justify-between gap-2 text-sm"><div><b className="text-white">{p.name}</b><p className="text-xs text-slate-400">{p.district} · {p.uid}</p></div><div className="text-emerald-300 font-bold">{activityLabel[p.activity]||p.activity}<div className="text-xs text-slate-400 font-normal">{when(p.lastSeen)}</div></div></div>)}</div>:<p className="text-sm text-slate-400">Nenhum jogador com presença ativa neste momento.</p>}
    </section>}
    {(mode==='dashboard'||mode==='estatisticas'||mode==='distritos')&&<div className="grid lg:grid-cols-2 gap-4">
      {mode!=='distritos'&&<section className={card}><h2 className="font-black text-white mb-3">Precisão nos quizzes recentes</h2><div className="text-3xl text-amber-300 font-black">{data?.stats?.accuracy==null?'—':fmt(data.stats.accuracy)+'%'}</div><p className="text-xs text-slate-400">Amostra de {fmt(data?.stats?.sampleGames)} partidas processadas (máx. 100).</p><div className="mt-4 space-y-2">{data?.stats?.categories?.map(([cat,n]:any)=><div className="flex justify-between gap-2 text-xs text-slate-300" key={cat}><span>{cat}</span><b>{fmt(n)}</b></div>)}</div></section>}
      <section className={card}><h2 className="font-black text-white mb-3">Distritos ligados agora</h2>{data?.stats?.districts?.length?data.stats.districts.map(([district,n]:any)=><div key={district} className="py-2 border-b border-white/5 flex justify-between text-sm"><span>{district}</span><b className="text-emerald-300">{fmt(n)}</b></div>):<p className="text-sm text-slate-400">{data?'Sem distritos com jogadores online.':'Sem dados.'}</p>}</section>
    </div>}
    {(mode==='dashboard'||mode==='estatisticas')&&<section className={card}><h2 className="font-black text-white mb-3 flex gap-2 items-center"><Activity size={18} className="text-emerald-300"/> Últimos quizzes validados</h2>
      <div className="max-h-96 overflow-auto divide-y divide-white/10">{data?.recentGames?.length?data.recentGames.slice(0,30).map((g:any)=><div key={g.id} className="py-3 flex flex-wrap justify-between gap-2 text-xs"><div><b className="text-white">{g.category||'Quiz'}</b><p className="text-slate-400 break-all">{g.userId} · {when(g.date)}</p></div><b className="text-emerald-300">{g.correctAnswers}/{g.totalQuestions} · +{fmt(g.xpEarned)} XP · +{fmt(g.coinsEarned)} Acordas</b></div>):<p className="text-sm text-slate-400">{data?'Ainda sem quizzes processados.':'Sem dados.'}</p>}</div>
    </section>}
    {(mode==='dashboard'||mode==='alertas')&&<div className="grid lg:grid-cols-2 gap-4">
      <section className={card}><h2 className="font-black text-white flex gap-2 items-center mb-3"><AlertTriangle size={18} className="text-amber-300"/> Alertas registados</h2>{data?.recentAlerts?.length?data.recentAlerts.map((a:any)=><div className="border-b border-white/10 py-2" key={a.id}><b className="text-amber-300 text-sm">{a.title}</b><p className="text-xs text-slate-300">{a.message}</p><small className="text-slate-400">{when(a.timestamp)}</small></div>):<p className="text-sm text-slate-400">{data?'Nenhum alerta registado. Isto não substitui os logs do alojamento.':'Sem dados.'}</p>}</section>
      <section className={card}><h2 className="font-black text-white mb-3 flex gap-2 items-center"><ShieldCheck size={18} className="text-emerald-300"/> Auditoria recente</h2>{data?.recentAudit?.length?data.recentAudit.map((a:any)=><div key={a.id} className="border-b border-white/5 py-2 text-xs"><b className="text-white">{a.action}</b><p className="text-slate-400">{a.entity} · {when(a.timestamp)} · {a.status}</p></div>):<p className="text-sm text-slate-400">{data?'Sem ações recentes.':'Sem dados.'}</p>}<button onClick={()=>onNavigateToModule('auditoria')} className="text-xs font-bold text-emerald-300 mt-3 flex gap-1 items-center">Abrir auditoria <ArrowRight size={14}/></button></section>
    </div>}
    {mode==='dashboard'&&<section className={card}><h2 className="font-black text-white mb-3 flex gap-2 items-center"><Coins size={18} className="text-amber-300"/> Operações recentes da loja e cofres</h2>{data?.recentTransactions?.length?data.recentTransactions.map((t:any)=><div key={t.id} className="border-b border-white/10 py-2 flex flex-wrap justify-between gap-2 text-xs"><span>{t.type} · {t.reason} · {when(t.date)}</span><b className="text-amber-300">{fmt(t.amount)} Acordas</b></div>):<p className="text-sm text-slate-400">{data?'Sem operações registadas nesta coleção.':'Sem dados.'}</p>}<button onClick={()=>onNavigateToModule('economia')} className="text-emerald-300 text-xs mt-3 font-bold">Gerir economia →</button></section>}
  </div>
}
