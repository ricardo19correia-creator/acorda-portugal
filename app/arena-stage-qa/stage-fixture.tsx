'use client'
import React from 'react'
import { ArenaAtmosphere } from '@/components/quiz/arena-vista'
import { StudioFrame } from '@/components/quiz/studio-frame'
import { MusicControl, useAudio } from '@/context/AudioContext'
import { useMatchSoundscape } from '@/hooks/use-match-soundscape'
import { MATCH_LOCK_MS } from '@/lib/match-presentation'
import { AnswerOption } from '@/components/quiz/answer-option'
import { QuizPowerUpsBar } from '@/components/quiz/quiz-powerups-bar'
import { getArenaPresentation } from '@/lib/arena-presentation'
import s from '@/components/quiz/match-arena.module.css'
import { Star,ArrowLeft,FastForward,Volume2 } from 'lucide-react'
const arenas:Record<string,string>={Coliseu:'Coliseu das Chamas.jfif',Terreiro:'Terreiro Dourado.jpg',Fortaleza:'Fortaleza Glaciar.jfif',Evento:'porto-lisboa-arena.jpg'}
export function StageFixture({arena}:{arena?:string}){
 const [selected,setSelected]=React.useState<number|null>(null)
 const [revealed,setRevealed]=React.useState(false)
 const [active,setActive]=React.useState(true)
 const round=selected===null?'idle':!revealed?'locked':selected===2?'correct':'wrong'
 const {playCue}=useMatchSoundscape(active,round==='locked'?'locking':round==='idle'?'thinking':'revealed')
 const choose=(i:number)=>{if(selected!==null)return;setSelected(i);playCue('lock');setTimeout(()=>{setRevealed(true);playCue(i===2?'correct':'wrong')},MATCH_LOCK_MS)}
 const reset=()=>{setSelected(null);setRevealed(false)}
 const file=arenas[arena||'']||arenas.Coliseu, name=file.replace(/\.[^.]+$/,''), path='/arenas/'+file
 return <div style={{position:'fixed',inset:0,zIndex:999999,background:'#080d17'}}><style>{'#mobile-bottom-dock {display:none!important}'}</style>
  <div className={s.shell} data-round-state={round} style={getArenaPresentation(path).style}>
   <ArenaAtmosphere path={path}/>
   <div className={s.console}>
    <header className={s.hud}><img className={s.brand} src="/brand/logo.png" alt="Acorda Portugal"/><div className={s.player}><div className={s.avatar}><img src="/brand/logo.png" alt="" style={{width:30}}/></div><div className={s.playerData}><b>Jogador de teste</b><small>Nível 11</small><div className={s.xpTrack}><i style={{width:'80%'}}/></div></div></div><div className={s.score}><small>Pontuação</small><b><Star/>873</b></div><MusicControl match/></header>
    <div className={s.progress}><span className={s.progressText}>Pergunta <strong>04/10</strong></span><div className={s.segments}>{Array.from({length:10},(_,i)=><i key={i} data-state={i<3?'correct':i===3?'current':'future'}/>)}</div></div>
    <main className={s.main}>
     <section className={s.questionZone}><div className={s.arenaHero}><div className={s.arenaDeck}><div className={s.arenaTitle}><span className={s.eyebrow}>Desafio Nacional</span><b>{name}</b></div><div className={s.timer} data-state="normal" style={{'--progress':'73%'} as React.CSSProperties}><div className={s.timerRing}><div className={s.timerCore}><strong>44</strong><small>Seg</small></div></div></div></div><div className={s.stageSpace}/></div><div className={s.questionCard} data-feedback={round}><StudioFrame/><div className={s.questionMeta}><span>Desafio Nacional</span><span>Normal</span></div><div className={s.questionBody}><h1 data-long="true">Que pão tradicional do concelho de Peniche, moldado com farinha de trigo e levedura natural, era levado pelos pescadores para o mar em viagens de vários dias?</h1></div></div>{round!=='idle'&&<div className={s.feedback} data-state={round}>{round==='locked'?'Resposta bloqueada · A revelar…':round==='correct'?'Resposta certa!':'Resposta incorreta'}</div>}</section>
     <section className={s.controlZone}><div className={s.options} data-resolving={round==='locked'}>{['Bolo Lêvedo','Pão Alentejano','Pão de Forno de Peniche (Biscoito de Marujo)','Broa de Milho'].map((text,i)=><AnswerOption key={i} optionKey={(['A','B','C','D'] as const)[i]} state={selected===null?'idle':!revealed?i===selected?'selected':'idle':i===2?'correct':i===selected?'wrong':'muted'} text={text} isSelected={selected===i} disabled={selected!==null} onSelect={()=>choose(i)}/>)}</div><QuizPowerUpsBar stock5050={498} stockFreeze={503} stockPublicVote={391} stockLuna={8} used5050={false} onUse5050={()=>{}} onUsePublicVote={()=>{}} onUseFreeze={()=>{}} onUseLuna={()=>{}}/></section>
    </main>
    <footer className={s.footer}><button className={s.action} onClick={()=>setActive(false)}><ArrowLeft/>Desistir</button><div className={s.footerBrand}><img src="/images/portuguese-royal-crest.jpg" alt=""/></div><button className={s.action} onClick={reset}>Passar pergunta<FastForward/></button></footer><p className={s.beta}>Beta público · Em desenvolvimento</p>
   </div>
  </div>
 </div>
}


