'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Clock3, Radar, Zap } from 'lucide-react'
import s from './FuturePlayStage.module.css'

export type FuturePlayableQuestion = {
  id:string
  title:string
  options:readonly string[]
  closesAt:number
  criterion:string
  source:string
  chosen?:number
  visual?:{kind:'image'|'video';url:string;source:string;rights:string;accessibleClue:string}
  status:'open'|'pending'|'resolved'|'cancelled'
  result?:{choice:number;evidence:string}
  aiChoice?:number
}
type Receipt={questionId:string;choice:number;xpEarned:number;totalXp:number}
type Props={
  theme:string; index:number; total:number; question:FuturePlayableQuestion; serverNow:number;
  onSave:(questionId:string,choice:number)=>Promise<Receipt>;
  onBack:()=>void; onNext:()=>void;
}
const timezone='Europe/Lisbon'
const closingFormat=new Intl.DateTimeFormat('pt-PT',{timeZone:timezone,dateStyle:'short',timeStyle:'short'})
const label={open:'Previsão aberta',pending:'À espera do resultado',resolved:'Resultado confirmado',cancelled:'Previsão anulada'}
const pad=(n:number)=>String(n).padStart(2,'0')

export function FuturePlayStage(props:Props){
  return <PredictionStage key={props.question.id} {...props}/>
}

function PredictionStage({theme,index,total,question,serverNow,onSave,onBack,onNext}:Props){
  const [picked,setPicked]=useState(question.chosen)
  const [saved,setSaved]=useState(question.chosen)
  const [award,setAward]=useState<Receipt|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [remaining,setRemaining]=useState(Math.max(0,question.closesAt-serverNow))
  const inFlight=useRef(false)
  useEffect(()=>{
    const start=performance.now()
    const update=()=>setRemaining(Math.max(0,question.closesAt-serverNow-(performance.now()-start)))
    update()
    const timer=setInterval(update,1000)
    return()=>clearInterval(timer)
  },[question.closesAt,serverNow])
  const status=question.status==='open'&&remaining<=0?'pending':question.status
  const canSave=status==='open'&&!busy&&picked!==undefined&&picked!==saved
  async function save(){
    if(!canSave||inFlight.current||picked===undefined)return
    inFlight.current=true
    setBusy(true);setError('');setAward(null)
    try{
      const receipt=await onSave(question.id,picked)
      if(receipt.questionId!==question.id||receipt.choice!==picked)throw new Error('Não foi possível confirmar a gravação. Tenta novamente.')
      setSaved(receipt.choice)
      setAward(receipt)
    }catch(error){setError(error instanceof Error?error.message:'Não foi possível guardar a previsão.')}
    finally{inFlight.current=false;setBusy(false)}
  }
  return <section className={s.stage} data-future-play="horizonte" aria-label="Desafia o Futuro">
    <div className={s.backdrop} aria-hidden="true"><div className={s.radar}/><div className={s.sweep}/></div>
    <div className={s.layout}>
      <nav className={s.nav} aria-label="Navegação da previsão">
        <button type="button" className={s.back} onClick={onBack} disabled={busy}><ArrowLeft size={17}/> {theme}</button>
        <span className={s.index}>{pad(index+1)} <span>/ {pad(total)}</span></span>
      </nav>
      <section className={s.console} aria-labelledby="future-question">
        <header className={s.instrument}>
          <div className={s.glyph} aria-hidden="true"><Radar size={24}/></div>
          <div><p className={s.kicker}>DESAFIA O FUTURO</p><p className={s.signal}><i data-open={status==='open'}/>{label[status]}</p></div>
          <div className={s.window}><Clock3 size={15}/><div><span>{status==='open'?'Fecha às':'Fecho'}</span><time dateTime={new Date(question.closesAt).toISOString()}>{closingFormat.format(question.closesAt)}</time></div></div>
        </header>
        <div className={s.body}>
          <p className={s.overline}>Previsão {pad(index+1)}</p>
          <h1 id="future-question">{question.title}</h1>
          {question.visual&&<figure className={s.visual}>
            {question.visual.kind==='image'
              // eslint-disable-next-line @next/next/no-img-element
              ?<img src={question.visual.url} alt={question.visual.accessibleClue} decoding="async" referrerPolicy="no-referrer"/>
              :<video src={question.visual.url} aria-label={question.visual.accessibleClue} controls playsInline preload="none"/>}
            <figcaption>{question.visual.accessibleClue} · <a href={question.visual.source} target="_blank" rel="noreferrer">{question.visual.rights}</a></figcaption>
          </figure>}
          <fieldset className={s.options} disabled={busy||status!=='open'}>
            <legend>Escolhe o teu palpite</legend>
            {question.options.map((option,i)=><label className={s.option} data-picked={picked===i} key={i}>
              <input type="radio" name={'future-'+question.id} checked={picked===i} value={i} onChange={()=>setPicked(i)}/>
              <span className={s.letter}>{String.fromCharCode(65+i)}</span>
              <span>{option}</span>
              {i===saved&&<small>Guardado</small>}
            </label>)}
          </fieldset>
          <details className={s.details}><summary>Como será confirmado?</summary><p>{question.criterion}</p><a href={question.source} target="_blank" rel="noreferrer">Fonte de referência</a></details>
          {status!=='open'&&question.aiChoice!==undefined&&<p className={s.result}>Palpite da IA: {question.options[question.aiChoice]}</p>}
          {status==='resolved'&&question.result&&<p className={s.result}>Resultado oficial: <strong>{question.options[question.result.choice]}</strong> <a href={question.result.evidence} target="_blank" rel="noreferrer">Ver fonte</a></p>}
          {error&&<p className={s.error} role="alert">{error}</p>}
          <div className={s.footer}>
            <button type="button" className={s.save} disabled={!canSave} onClick={()=>void save()}>{busy?'A guardar…':saved===undefined?'Guardar previsão':'Atualizar palpite'}<ArrowRight size={17}/></button>
            <button type="button" className={s.next} disabled={busy} onClick={onNext}>{index+1===total?'Concluir':'Próxima'}<ArrowRight size={16}/></button>
          </div>
          <div className={s.live} role="status" aria-live="polite">
            {award&&<span className={award.xpEarned>0?s.award:s.receipt}><Zap size={17}/>{award.xpEarned>0?`+${award.xpEarned} XP · Previsão guardada`:'Palpite atualizado · sem XP adicional'}</span>}
          </div>
        </div>
      </section>
    </div>
  </section>
}
