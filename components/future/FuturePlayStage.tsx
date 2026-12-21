'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Clock3, Radar, Zap, ShoppingCart, ShoppingBag, Euro, CloudRain, Wind, Droplet, Thermometer, Plane, Rocket, Satellite, Cpu, Monitor, BookOpen, Film, Music, Mic, Trophy, Landmark, Vote, Briefcase, Home, Coins, Fuel, Package, Ship, BarChart3, Users, GraduationCap, HeartPulse, Shield, Laptop, MapPin, CircleDot, Flag, Camera, CalendarDays, Building2, Radio, X, Maximize2 } from 'lucide-react'
import s from './FuturePlayStage.module.css'
import { FutureSceneArt } from './FutureSceneArt'

export type FuturePlayableQuestion = {
  id:string
  category?:string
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

// Illustration is selected from the actual subject, not a prediction or its answers.
// All categories have their own artwork; recognized subjects receive specific motifs.
const subjects = {
 retail:{label:'Comércio a retalho',asset:'empresas-portuguesas',icons:[ShoppingCart,ShoppingBag,Euro]},
 consumer:{label:'Confiança dos consumidores',asset:'empresas-portuguesas',icons:[Users,ShoppingBag,Euro]},
 energy:{label:'Rede elétrica',asset:'ciencia-tecnologia',icons:[Zap,Building2,BarChart3]},
 renewable:{label:'Energia hídrica e eólica',asset:'geografia',icons:[Droplet,Wind,Zap]},
 rain:{label:'Precipitação',asset:'geografia',icons:[CloudRain,Droplet,MapPin]},
 temperature:{label:'Temperatura e clima',asset:'geografia',icons:[Thermometer,Wind,MapPin]},
 climate:{label:'Fenómenos climáticos',asset:'geografia',icons:[Wind,Thermometer,Droplet]},
 jobs:{label:'Emprego e mercado de trabalho',asset:'empresas-portuguesas',icons:[Briefcase,Users,BarChart3]},
 housing:{label:'Habitação',asset:'portugal',icons:[Home,Building2,Coins]},
 aviation:{label:'Aviação e rotas aéreas',asset:'geografia',icons:[Plane,MapPin,CalendarDays]},
 trade:{label:'Comércio internacional',asset:'mundo',icons:[Ship,Package,Coins]},
 oil:{label:'Mercado petrolífero',asset:'empresas-portuguesas',icons:[Fuel,Ship,BarChart3]},
 inflation:{label:'Inflação e preços',asset:'empresas-portuguesas',icons:[Euro,ShoppingBag,BarChart3]},
 banking:{label:'Banca e taxas de juro',asset:'empresas-portuguesas',icons:[Landmark,Coins,BarChart3]},
 finance:{label:'Economia e finanças',asset:'empresas-portuguesas',icons:[Euro,Coins,BarChart3]},
 market:{label:'Mercado bolsista',asset:'empresas-portuguesas',icons:[Building2,BarChart3,Coins]},
 election:{label:'Eleições e participação',asset:'portugal-politico',icons:[Vote,Users,Flag]},
 education:{label:'Educação e escolas',asset:'cultura',icons:[GraduationCap,BookOpen,CalendarDays]},
 parliament:{label:'Assembleia e legislação',asset:'portugal-politico',icons:[Landmark,BookOpen,CalendarDays]},
 defence:{label:'Defesa nacional',asset:'portugal-politico',icons:[Shield,Flag,Landmark]},
 health:{label:'Saúde internacional',asset:'mundo',icons:[HeartPulse,Users,Landmark]},
 diplomacy:{label:'Relações internacionais',asset:'mundo',icons:[Flag,Landmark,Users]},
 rocket:{label:'Missões e lançamentos espaciais',asset:'ciencia-tecnologia',icons:[Rocket,Satellite,CalendarDays]},
 satellite:{label:'Satélites e exploração espacial',asset:'ciencia-tecnologia',icons:[Satellite,CircleDot,Rocket]},
 telescope:{label:'Observação espacial',asset:'ciencia-tecnologia',icons:[Satellite,Camera,CircleDot]},
 chip:{label:'Processadores e inteligência artificial',asset:'ciencia-tecnologia',icons:[Cpu,Laptop,Monitor]},
 screen:{label:'Televisores e ecrãs',asset:'ciencia-tecnologia',icons:[Monitor,Cpu,Radio]},
 computer:{label:'Computadores e inovação',asset:'ciencia-tecnologia',icons:[Laptop,Monitor,Cpu]},
 tech:{label:'Ciência e tecnologia',asset:'ciencia-tecnologia',icons:[Cpu,Satellite,Radio]},
 football:{label:'Futebol',asset:'futebol-portugues',icons:[CircleDot,Trophy,Flag]},
 basketball:{label:'Basquetebol',asset:'desporto',icons:[CircleDot,Trophy,Users]},
 tennis:{label:'Ténis · United Cup',asset:'desporto',icons:[CircleDot,Trophy,Users]},
 sports:{label:'Competição desportiva',asset:'desporto',icons:[Trophy,Flag,CalendarDays]},
 exhibit:{label:'Exposições e património',asset:'cultura',icons:[Camera,Landmark,CalendarDays]},
 theatre:{label:'Teatro e espetáculos',asset:'cultura',icons:[Mic,Landmark,CalendarDays]},
 literature:{label:'Literatura e prémios',asset:'cultura',icons:[BookOpen,Trophy,CalendarDays]},
 concert:{label:'Concertos e música ao vivo',asset:'musica',icons:[Music,Mic,CalendarDays]},
 musicAward:{label:'Música e festivais',asset:'musica',icons:[Mic,Music,Trophy]},
 musicChart:{label:'Música e classificações',asset:'musica',icons:[Music,Radio,BarChart3]},
 cinema:{label:'Cinema e estreias',asset:'cinema-tv',icons:[Film,Camera,CalendarDays]},
 boxoffice:{label:'Cinema e bilheteira',asset:'cinema-tv',icons:[Film,Users,BarChart3]},
 screenAward:{label:'Cinema e prémios',asset:'cinema-tv',icons:[Film,Trophy,Camera]},
 people:{label:'Personalidades',asset:'personalidades',icons:[Users,Camera,CalendarDays]},
 geography:{label:'Território e geografia',asset:'geografia',icons:[MapPin,Flag,CloudRain]},
 portugal:{label:'Portugal',asset:'portugal',icons:[Flag,Landmark,MapPin]},
 world:{label:'Mundo',asset:'mundo',icons:[Flag,MapPin,Radio]},
 news:{label:'Atualidade',asset:'atualidade',icons:[Radio,CalendarDays,Camera]},
 culture:{label:'Cultura e património',asset:'cultura',icons:[Landmark,BookOpen,Camera]},
 visual:{label:'Desafio visual',asset:'desafio-visual',icons:[Camera,MapPin,CalendarDays]},
} as const
type Subject=keyof typeof subjects
export function futureArtSubject(question:Pick<FuturePlayableQuestion,'title'|'id'|'category'>,theme=''):Subject {
 const title=question.title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 const category=question.category||''
 const id=question.id
 if(/retalho|faturacao.*sonae/.test(title))return 'retail'
 if(/confianca dos consumidores/.test(title))return 'consumer'
 if(/hidric|eolic|fonte abastecera/.test(title))return 'renewable'
 if(/eletricidade|eletrico|rede eletrica/.test(title))return 'energy'
 if(/precipitacao|chuvoso|chuva/.test(title))return 'rain'
 if(/mais quente|temperatura/.test(title))return 'temperature'
 if(/el nino|climatico/.test(title))return 'climate'
 if(/desemprego|vagas de emprego|taxa de emprego/.test(title))return 'jobs'
 if(/habitac/.test(title))return 'housing'
 if(/voos?|aviacao|\btap\b/.test(title))return 'aviation'
 if(/petroleo/.test(title))return 'oil'
 if(/inflacao/.test(title))return 'inflation'
 if(/exportac|defice comercial|balanca de bens/.test(title))return 'trade'
 if(/reserva federal|taxa diretora|millennium|credito/.test(title))return 'banking'
 if(/bolsa|bolsista|acoes na primeira sessao/.test(title))return 'market'
 if(/financiamento|excedente externo|divida publica|rendibilidade|\bpib\b|crescimento mundial|lucro anual|regime fiscal/.test(title))return 'finance'
 if(/eleicao intercalar|mais votos/.test(title))return 'election'
 if(/escolas|escolaridade/.test(title))return 'education'
 if(/defesa nacional/.test(title))return 'defence'
 if(/oms nomeara/.test(title))return 'health'
 if(/conselho de seguranca|cerimonia de posse/.test(title))return 'diplomacy'
 if(/starliner|descolara.*abril/.test(title))return /telescopio/.test(title)?'telescope':'rocket'
 if(/telescopio/.test(title))return 'telescope'
 if(/satelite|minissatelite|orbitador|bepicolombo|nave/.test(title))return 'satellite'
 if(/processador|unidade dedicada a ia/.test(title))return 'chip'
 if(/televisao comercial|micro rgb/.test(title))return 'screen'
 if(/computador/.test(title))return 'computer'
 if(id.startsWith('liga-')||category==='futebol-portugues')return 'football'
 if(id.startsWith('fpb-')||id.startsWith('visual-fpb-')||/basquetebol/.test(title))return 'basketball'
 if(id.startsWith('pers-uc27-')||/united cup|primeiro set|perder um set/.test(title))return 'tennis'
 if(/booker|poetry|que livro/.test(title))return 'literature'
 if(/exposic|museu imaginario/.test(title))return 'exhibit'
 if(/festival da cancao|grammy|eurovisao|sanremo/.test(title))return 'musicAward'
 if(/top 10 britanico|singles/.test(title))return 'musicChart'
 if(/orquestra|concerto|gulbenkian.*apresenta|agrupamento/.test(title)&&category==='musica')return 'concert'
 if(/oscar|globo de ouro|critics choice/.test(title))return 'screenAward'
 if(/espectadores|rankings de fim de semana|bilheteira/.test(title))return 'boxoffice'
 if(category==='cinema-tv')return 'cinema'
 if(category==='cultura'&&/espetaculo|teatro|memorial|dressing room|fantasma/.test(title))return 'theatre'
 if(category==='portugal-politico'||/plenari|votacao final|primeiro-ministro/.test(title))return 'parliament'
 switch(category){
  case 'cultura':return 'culture'
  case 'musica':return 'concert'
  case 'geografia':return 'geography'
  case 'ciencia-tecnologia':return 'tech'
  case 'empresas-portuguesas':return 'finance'
  case 'personalidades':return 'people'
  case 'desporto':return 'sports'
  case 'desafio-visual':return 'visual'
  case 'portugal':return 'portugal'
  case 'mundo':return 'world'
 }
 return theme==='Portugal'?'portugal':'news'
}
function QuestionArt({question,theme}:{question:FuturePlayableQuestion;theme:string}){
 const subject=futureArtSubject(question,theme)
 const art=subjects[subject]
 const seed=Array.from(question.id).reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0)
 const hue=seed%31-15
 return <div className={s.scene} data-art-subject={subject} aria-hidden="true">
   <div className={s.scenePhoto} style={{backgroundImage:`url(/images/merit-v2/${art.asset}.webp)`,filter:`hue-rotate(${hue}deg)`}}/>
   <div className={s.sceneGrid}/>
   <div className={s.cinemaArt}><FutureSceneArt subject={subject} id={question.id}/></div>
   <div className={s.sceneCaption}>{art.label} · Ilustração temática</div><div className={s.scanLine}/>
 </div>
}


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
  const infoDialog=useRef<HTMLDialogElement>(null)
  const mediaDialog=useRef<HTMLDialogElement>(null)
  const playingBody=useRef<HTMLDivElement>(null)
  const playingContent=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const body=playingBody.current
    const content=playingContent.current
    if(!body||!content)return
    let frame=0
    let disposed=false
    const fit=()=>{
      if(disposed)return
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(()=>{
        delete body.dataset.fit
        content.style.transform='none'
        const available=content.clientHeight
        if(available<=0)return
        if(content.scrollHeight>available+1)body.dataset.fit='compact'
        if(content.scrollHeight>available+1)body.dataset.fit='tight'
        const required=Math.max(available,content.scrollHeight)
        const scale=Math.min(1,available/required)
        content.style.transform=scale<1?`scale(${scale})`:'none'
      })
    }
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(fit)
    observer?.observe(body)
    const changes=typeof MutationObserver==='undefined'?null:new MutationObserver(fit)
    changes?.observe(content,{childList:true,subtree:true,characterData:true})
    window.addEventListener('resize',fit)
    window.visualViewport?.addEventListener('resize',fit)
    void document.fonts?.ready.then(fit)
    fit()
    return()=>{disposed=true;cancelAnimationFrame(frame);observer?.disconnect();changes?.disconnect();window.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('resize',fit)}
  },[question.id])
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
        <button type="button" className={s.back} onClick={onBack} disabled={busy}><ArrowLeft size={17}/><span>{theme}</span></button>
        <span className={s.index}>{pad(index+1)} <span>/ {pad(total)}</span></span>
      </nav>
      <section className={s.console} aria-labelledby="future-question">
        <header className={s.instrument}>
          <div className={s.glyph} aria-hidden="true"><Radar size={24}/></div>
          <div><p className={s.kicker}>DESAFIA O FUTURO</p><p className={s.signal}><i data-open={status==='open'}/>{label[status]}</p></div>
          <div className={s.window}><Clock3 size={15}/><div><span>{status==='open'?'Fecha às':'Fecho'}</span><time dateTime={new Date(question.closesAt).toISOString()}>{closingFormat.format(question.closesAt)}</time></div></div>
        </header>
        <div ref={playingBody} className={s.body} data-many={question.options.length>=4}><div ref={playingContent} className={s.bodyInner}>
          <div className={s.questionArea}>
          <p className={s.overline}>Previsão {pad(index+1)}</p>
          <h1 id="future-question">{question.title}</h1>
          {!question.visual&&<QuestionArt question={question} theme={theme}/>}
          {question.visual&&<figure className={s.visual}>
            {question.visual.kind==='image'
              // eslint-disable-next-line @next/next/no-img-element
              ?<img src={question.visual.url} alt={question.visual.accessibleClue} decoding="async" referrerPolicy="no-referrer"/>
              :<video src={question.visual.url} aria-label={question.visual.accessibleClue} playsInline muted preload="metadata"/>}
            <button type="button" className={s.mediaExpand} onClick={()=>mediaDialog.current?.showModal()}><Maximize2 size={14}/> Ver imagem / vídeo</button>
          </figure>}
          </div>
          <div className={s.answerArea}>
          <fieldset className={s.options} disabled={busy||status!=='open'}>
            <legend>Escolhe o teu palpite</legend>
            {question.options.map((option,i)=><label className={s.option} data-picked={picked===i} key={i}>
              <input type="radio" name={'future-'+question.id} checked={picked===i} value={i} onChange={()=>setPicked(i)}/>
              <span className={s.letter}>{String.fromCharCode(65+i)}</span>
              <span>{option}</span>
              {i===saved&&<small>Guardado</small>}
            </label>)}
          </fieldset>
          <button type="button" className={s.details} onClick={()=>infoDialog.current?.showModal()}>▸ Como será confirmado?</button>
          {status!=='open'&&question.aiChoice!==undefined&&<p className={s.result}>Palpite da IA: {question.options[question.aiChoice]}</p>}
          {status==='resolved'&&question.result&&<p className={s.result}>Resultado oficial: <strong>{question.options[question.result.choice]}</strong> <a href={question.result.evidence} target="_blank" rel="noreferrer">Ver fonte</a></p>}
          </div>
        </div></div>
        <div className={s.actionArea}>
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
    <dialog ref={infoDialog} className={s.dialog} aria-labelledby="future-confirm-title">
      <button type="button" className={s.dialogClose} onClick={()=>infoDialog.current?.close()} aria-label="Fechar"><X size={20}/></button>
      <h2 id="future-confirm-title">Como será confirmado?</h2>
      <p>{question.criterion}</p><a href={question.source} target="_blank" rel="noreferrer">Fonte de referência</a>
    </dialog>
    {question.visual&&<dialog ref={mediaDialog} className={s.dialog} aria-label="Imagem ou vídeo da pergunta">
      <button type="button" className={s.dialogClose} onClick={()=>mediaDialog.current?.close()} aria-label="Fechar"><X size={20}/></button>
      {question.visual.kind==='image'
        // eslint-disable-next-line @next/next/no-img-element
        ?<img src={question.visual.url} alt={question.visual.accessibleClue} referrerPolicy="no-referrer"/>
        :<video src={question.visual.url} controls playsInline preload="none" aria-label={question.visual.accessibleClue}/>}
      <p>{question.visual.accessibleClue} · <a href={question.visual.source} target="_blank" rel="noreferrer">{question.visual.rights}</a></p>
    </dialog>}
  </section>
}
