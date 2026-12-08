'use client'
import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Play, RotateCcw, Trophy } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { Host } from '@/components/competition/Host'
import { speakHost } from '@/components/competition/client'
import s from '@/components/competition/competition.module.css'
const questions=[
  {question:'Qual é a capital de Portugal?',options:['Coimbra','Lisboa','Porto','Faro'],correct:1,explanation:'Lisboa é a capital portuguesa.'},
  {question:'Qual destas ilhas pertence ao arquipélago dos Açores?',options:['Porto Santo','Berlenga','São Miguel','Madeira'],correct:2,explanation:'São Miguel é a maior ilha dos Açores.'},
  {question:'Em que ano aconteceu a Revolução dos Cravos?',options:['1974','1986','1910','1640'],correct:0,explanation:'A Revolução dos Cravos aconteceu a 25 de abril de 1974.'},
  {question:'Qual é o rio que atravessa a cidade do Porto?',options:['Tejo','Mondego','Sado','Douro'],correct:3,explanation:'O rio Douro separa o Porto de Vila Nova de Gaia.'},
  {question:'Qual foi o navegador português que chegou à Índia por mar em 1498?',options:['Pedro Álvares Cabral','Vasco da Gama','Bartolomeu Dias','Fernão de Magalhães'],correct:1,explanation:'Vasco da Gama chegou a Calecute em 1498.'}
]
export default function Treino(){
  const [started,setStarted]=useState(false),[index,setIndex]=useState(0),[choice,setChoice]=useState<number|null>(null),[score,setScore]=useState(0)
  const q=questions[index]
  function start(){setStarted(true);setIndex(0);setChoice(null);setScore(0);speakHost('Bem-vindo à arena. Vamos a isto!')}
  return <div className={s.shell}><SiteHeader/><main className={s.main}><div className={s.quiz}>
    <div className={s.quizPanel}>
      <div className={s.eyebrow}>🇵🇹 Acorda Portugal · Demonstração</div>
      {!started?<><Host message="Bem-vindo à primeira partida!"/><h2>Mostra o que sabes sobre Portugal</h2><p>5 perguntas de demonstração. Sem conta, sem compras, ao teu ritmo.</p><div className={s.actions}><button className={s.primary} onClick={start}><Play size={18}/> Começar a jogar</button><Link className={s.button} href="/entrar?redirect=/jogar">Já tenho conta</Link></div></>:!q?<><Trophy className={s.icon}/><div className={s.result}>{score}/5</div><Host message={score===5?'Espetáculo! Portugal está contigo.':'Boa partida! Cada pergunta é uma oportunidade de aprender.'}/><h2>O próximo nível é teu</h2><p>Cria uma conta para entrares nos desafios oficiais, guardares XP e representares a tua região. Esta demonstração não conta para o ranking.</p><div className={s.actions}><Link className={s.primary} href="/entrar?mode=register&redirect=/jogar">Criar conta gratuita <ArrowRight size={17}/></Link><button className={s.button} onClick={start}><RotateCcw size={17}/> Repetir</button></div></>:<>
      <div className={s.clock}><span>Pergunta {index+1}/5</span><span>{score} certas</span></div><div className={s.bar}><i style={{width:(index/5*100)+'%'}}/></div>
      <Host message={choice===null?'É a tua vez.':choice===q.correct?'Resposta certa!':'Vamos aprender com esta.'}/>
      <h2>{q.question}</h2><div className={s.options}>{q.options.map((o,i)=><button key={o} className={s.option} disabled={choice!==null} data-state={choice!==null?(i===q.correct?'correct':i===choice?'wrong':'') : ''} onClick={()=>{setChoice(i);if(i===q.correct)setScore(v=>v+1);speakHost(i===q.correct?'Muito bem! Resposta certa.':'A resposta certa é '+q.options[q.correct])}}><b>{'ABCD'[i]}</b>{o}</button>)}</div>
      {choice!==null&&<><p className={s.notice}>{q.explanation}</p><button className={s.primary} onClick={()=>{setIndex(x=>x+1);setChoice(null)}}>{index===4?'Ver resultado':'Próxima pergunta'} <ArrowRight size={17}/></button></>}
    </>}
    </div><p className={s.muted}>Demonstração livre · Sem efeitos no progresso oficial.</p>
  </div></main></div>
}
