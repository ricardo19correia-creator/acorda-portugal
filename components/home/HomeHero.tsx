'use client'
import { useEffect, useRef } from 'react'
import { Play, Swords, ChevronRight } from 'lucide-react'
interface HomeHeroProps { onStartGame: (route: string) => void; isAuthenticated: boolean }
export function HomeHero({ onStartGame, isAuthenticated }: HomeHeroProps) {
 const canvas=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  const el=canvas.current,ctx=el?.getContext('2d');if(!el||!ctx)return
  let frame=0,w=0,h=0;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const resize=()=>{const b=el.getBoundingClientRect(),d=Math.min(devicePixelRatio,1.5);w=b.width;h=b.height;el.width=w*d;el.height=h*d;ctx.setTransform(d,0,0,d,0,0)}
  const ro=new ResizeObserver(resize);ro.observe(el);resize()
  const draw=(ms:number)=>{const t=ms/1000;ctx.clearRect(0,0,w,h);const x=w*.5,y=h*.49,R=Math.min(w,h)*.34
   const glow=ctx.createRadialGradient(x,y,0,x,y,R*1.6);glow.addColorStop(0,'#e7b54a30');glow.addColorStop(.55,'#00dba522');glow.addColorStop(1,'#0000');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h)
   for(let j=0;j<5;j++){ctx.save();ctx.translate(x,y);ctx.rotate(t*(j%2?-.21:.17)+j*.65);ctx.scale(1,.35+j*.13);const r=R*(.76+j*.13);ctx.lineWidth=2+j%2;ctx.strokeStyle=j%2?'#f4c66b':'#37ffc5';ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=12;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*1.65);ctx.stroke();ctx.shadowBlur=0;for(let k=0;k<24;k++){const a=k*Math.PI/12;ctx.beginPath();ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);ctx.lineTo(Math.cos(a)*(r+7),Math.sin(a)*(r+7));ctx.stroke()}ctx.restore()}
   for(let i=0;i<70;i++){const a=i*2.399+t*(.15+i%5*.04),r=R*(.6+(i%17)/17);const px=x+Math.cos(a)*r,py=y+Math.sin(a)*r*.85;ctx.fillStyle=i%3?'#ffe1a0':'#3affbf';ctx.globalAlpha=.25+.65*(.5+.5*Math.sin(t*2+i));ctx.fillRect(px,py,2+i%3,2+i%3)}ctx.globalAlpha=1
   if(!reduced)frame=requestAnimationFrame(draw)
  };frame=requestAnimationFrame(draw);return()=>{cancelAnimationFrame(frame);ro.disconnect()}
 },[])
 return (
 <section aria-label="Menu principal" className="relative isolate w-full max-w-6xl mx-auto min-h-[350px] sm:min-h-[440px] flex flex-col md:flex-row items-center overflow-hidden px-3 sm:px-10 py-8">
  <div aria-hidden="true" className="absolute inset-0 -z-10 pointer-events-none">
   <div className="absolute inset-0 bg-gradient-to-r from-[#020b08]/95 via-[#020b08]/65 to-transparent" style={{maskImage:'linear-gradient(to bottom,transparent,black 12%,black 85%,transparent)'}} />
   <div className="absolute right-[5%] top-[8%] hidden md:block w-[340px] h-[340px] rounded-full border border-amber-300/30 motion-safe:animate-[spin_35s_linear_infinite]"><div className="absolute inset-4 rounded-full border border-dashed border-amber-300/40"/><div className="absolute inset-10 rounded-full border border-emerald-300/30"/><div className="absolute inset-x-0 top-1/2 h-px bg-amber-200/30"/><div className="absolute inset-y-0 left-1/2 w-px bg-amber-200/30"/></div>
   {Array.from({length:18},(_,i)=><span key={i} className="absolute h-1 w-1 rounded-full bg-amber-200 shadow-[0_0_12px_#fbbf24] motion-safe:animate-pulse" style={{left:((i*37+11)%100)+'%',top:((i*23+7)%100)+'%',animationDelay:(i%7)*0.4+'s'}} />)}
  </div>
  <div className="w-full md:w-[65%] relative z-10">
   <div className="flex items-center gap-3 mb-5"><span className="flex h-1.5 w-12"><span className="w-2/5 bg-emerald-500"/><span className="w-3/5 bg-red-600"/></span><span className="text-[10px] sm:text-xs font-black uppercase tracking-[.25em] text-amber-200">O desafio de uma nação</span></div>
   <h1 className="font-display font-black uppercase leading-[.85] tracking-[-.045em] text-[clamp(3rem,9vw,7.5rem)]" style={{filter:'drop-shadow(0 5px 12px #000)'}}><span className="block text-white">ACORDA</span><span className="block bg-gradient-to-b from-[#fff8d8] via-[#f2c56b] to-[#9c641e] bg-clip-text text-transparent">PORTUGAL</span></h1>
   <div className="mt-5 flex items-center gap-3 text-amber-100 font-black uppercase tracking-[.25em] text-xs sm:text-lg"><span className="h-px w-8 bg-amber-400"/>Desafio Nacional</div>
   <p className="mt-5 text-white/90 text-sm sm:text-lg font-semibold">O teu conhecimento. A tua terra. A tua conquista.</p>
   <div className="mt-7 flex flex-wrap gap-3">
    <button type="button" onClick={()=>onStartGame('/jogar')} className="group relative overflow-hidden flex items-center justify-center gap-3 min-h-14 px-8 sm:px-12 bg-gradient-to-b from-[#fff0b0] via-[#e5b750] to-[#a76d20] text-black font-display font-black text-xl uppercase tracking-wider shadow-[0_0_35px_rgba(234,179,8,.35)] hover:brightness-125 transition active:scale-95 focus-visible:outline-2 focus-visible:outline-white" style={{clipPath:'polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px)'}}><Play className="fill-current" size={22}/>{isAuthenticated?'Jogar agora':'Entrar na arena'}<ChevronRight size={20}/></button>
    <button type="button" onClick={()=>onStartGame('/jogar/duelo')} className="flex items-center justify-center gap-2 min-h-14 px-5 border border-rose-400/60 bg-black/60 text-rose-100 font-black uppercase tracking-wider hover:bg-rose-900/70 transition focus-visible:outline-2 focus-visible:outline-white"><Swords size={20}/> Duelo 1v1</button>
   </div>
   <p className="mt-4 text-[10px] uppercase tracking-widest text-white/70">Beta pública · Em desenvolvimento</p>
  </div>
  <div aria-hidden="true" className="relative w-full md:absolute md:right-0 md:top-0 md:w-[48%] md:h-full h-[230px] pointer-events-none">
   <canvas ref={canvas} className="absolute inset-0 w-full h-full"/>
   <div className="absolute inset-0 flex items-center justify-center" style={{perspective:700}}><div className="ap-core"><svg viewBox="0 0 180 210" className="w-32 sm:w-44 drop-shadow-[0_0_24px_#e8bc65]"><defs><linearGradient id="apMetal" x2="1" y2="1"><stop stopColor="#fff5c9"/><stop offset=".45" stopColor="#a77525"/><stop offset=".7" stopColor="#f9d984"/><stop offset="1" stopColor="#5c3810"/></linearGradient></defs><path d="M90 5L171 32V111Q166 167 90 205Q14 167 9 111V32Z" fill="#081d19" stroke="url(#apMetal)" strokeWidth="9"/><path d="M90 22L151 43V111Q146 151 90 184Q34 151 29 111V43Z" fill="#102c26" stroke="#b48b45" strokeWidth="2"/><path d="M90 22L151 43V111Q146 151 90 184Z" fill="#711c24"/><text x="90" y="119" textAnchor="middle" fill="url(#apMetal)" fontSize="66" fontWeight="900">PT</text></svg></div></div>
  </div>
  <style>{'.ap-core{animation:apCore 6s ease-in-out infinite;transform-style:preserve-3d}@keyframes apCore{0%,100%{transform:translateY(-8px) rotateY(-18deg)}50%{transform:translateY(8px) rotateY(18deg)}}@media(prefers-reduced-motion:reduce){.ap-core{animation:none}}'}</style>
 </section>
 )
}
