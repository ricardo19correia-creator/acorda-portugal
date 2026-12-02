'use client';
import React, { useId } from 'react';
import { getFrameById } from '@/data/frames';
import { cn } from '@/lib/utils';
export interface LivingFrameRendererProps {
 frameId?: string | null; children: React.ReactNode; className?: string;
 size?: 'xs'|'sm'|'md'|'lg'|'xl'; showOrnaments?: boolean;
}
export function LivingFrameRenderer({frameId,children,className='',size='md',showOrnaments=true}:LivingFrameRendererProps){
 const uid=useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const f=getFrameById(frameId);
 if(!f)return <div className={cn('relative w-full h-full rounded-[inherit] overflow-hidden',className)}>{children}</div>;
 const a=f.accentColor,b=f.secondaryColor||'#ffffff', t=f.type;
 const compact=size==='xs'||size==='sm';
 const tier=['Raro','Épico','Lendário','Mítico'].indexOf(f.rarity)+1;
 const n=compact?6:8+tier*4;
 const shape='M25 10 H75 L90 25 V75 L75 90 H25 L10 75 V25 Z';
 return <div className={cn('relative isolate flex aspect-square w-full h-full items-center justify-center overflow-visible',className)} style={{padding:'13%'}}>
 <svg aria-hidden="true" viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 w-full h-full overflow-visible" style={{filter:compact?undefined:'drop-shadow(0 0 5px '+a+'88)'}}>
 <defs>
 <linearGradient id={uid+'metal'} x1="0" y1="0" x2="1" y2="1"><stop stopColor={b}/><stop offset=".22" stopColor="#111827"/><stop offset=".48" stopColor={a}/><stop offset=".68" stopColor="#080b12"/><stop offset="1" stopColor={b}/></linearGradient>
 <linearGradient id={uid+'energy'} x1="0" y1="1" x2="0" y2="0"><stop stopColor={a}/><stop offset=".55" stopColor={b}/><stop offset="1" stopColor={b} stopOpacity="0"/></linearGradient>
 </defs>
 <ellipse cx="50" cy="51" rx="48" ry="48" fill="none" stroke={a} strokeWidth={tier*2} opacity=".22" className="motion-safe:animate-[livingFrameHalo_3s_ease-in-out_infinite]"/>
 {tier>=3 && !compact && <g className="motion-safe:animate-[livingFrameOrbit_12s_linear_infinite]" style={{transformOrigin:'50px 50px'}}><ellipse cx="50" cy="50" rx="58" ry="43" fill="none" stroke={a} strokeWidth="1.5" strokeDasharray="22 8 3 8"/><circle cx="108" cy="50" r="3" fill={b}/><circle cx="-8" cy="50" r="2" fill={b}/></g>}
 {tier===4 && !compact && <g className="motion-safe:animate-[livingFrameOrbit_18s_linear_infinite_reverse]" style={{transformOrigin:'50px 50px'}}><ellipse cx="50" cy="50" rx="47" ry="61" fill="none" stroke={b} strokeWidth="2" strokeDasharray="4 12 30 12"/><path d="M50 -16 L55 -10 50 -4 45 -10Z M50 104 L55 110 50 116 45 110Z" fill={b}/></g>}
 <path d={shape} fill="none" stroke="#05080e" strokeWidth="19" strokeLinejoin="round"/>
 <path d={shape} fill="none" stroke={'url(#'+uid+'metal)'} strokeWidth="14" strokeLinejoin="bevel"/>
 <path d={shape} transform="translate(2 3)" fill="none" stroke="#000" strokeWidth="5" opacity=".55"/>
 <path d={shape} transform="translate(-1 -2)" fill="none" stroke={b} strokeWidth="2" opacity=".65"/>
 <path d={shape} fill="none" stroke={a} strokeWidth="1.5" strokeLinejoin="bevel"/>
 <path d="M27 17 H73 L83 27 V73 L73 83 H27 L17 73 V27 Z" fill="none" stroke={b} strokeWidth="1.5"/>
 <path d={shape} fill="none" stroke={b} strokeWidth="3" strokeDasharray="9 21" className="motion-safe:animate-[livingFrameFlow_5s_linear_infinite]"/>
 {showOrnaments && Array.from({length:n},(_,i)=>{
 const angle=i*360/n; const delay=-(i%7)*.47;
 return <g key={i} transform={'translate(50 50) rotate('+angle+') translate(0 -45)'}>
 <g style={{animationDelay:delay+'s',animationDuration:(1.8+(i%5)*.45)+'s',transformBox:'fill-box',transformOrigin:'center'}} className="motion-safe:animate-[livingFrameFloat_3s_ease-in-out_infinite]">
 {t==='fire'||t==='magma'||t==='solar'?<><path d="M-5 5 Q-9 -3 -2 -12 Q-3 -4 1 -6 Q5 -12 3 -18 Q12 -6 6 5 Z" fill={'url(#'+uid+'energy)'}/>{t==='magma'&&<path d="M-7 4 L-5 -3 2 -6 7 0 4 6Z" fill="#25252b" stroke={a} strokeWidth="1.5"/>}</>:t==='ice'||t==='crystal'||t==='rock'?<><path d="M-7 5 L-5 -5 0 -15 7 -3 5 5Z" fill={t==='rock'?'#383b43':a} stroke={b} strokeWidth="1"/><path d="M0 -15 L0 4 7 -3" fill={b} opacity=".55"/></>:t==='lightning'||t==='plasma'?<path d="M-6 6 L3 -2 -1 -4 7 -14 2 -3 6 -1 -2 6" fill="none" stroke={b} strokeWidth="2" strokeLinejoin="round"/>:t==='water'||t==='storm'?<path d="M-9 5 Q-8 -9 5 -10 Q-1 -5 6 -2 Q10 0 8 5 Q0 0 -9 5Z" fill={a} stroke={b} strokeWidth="1.2"/>:t==='nature'?<><path d="M0 6 Q-12 -4 -5 -12 Q6 -10 0 6 Q10 -8 12 -5 Q12 4 0 6" fill={a} stroke={b}/></>:t==='royal'||t==='armillary'||t==='azulejo'||t==='dragon'?<><path d="M-8 5 L-7 -5 -2 -2 0 -13 3 -2 8 -5 8 5Z" fill={'url(#'+uid+'metal)'} stroke={b}/><circle cy="1" r="2" fill={a}/></>:t==='cyber'||t==='toxic'?<><path d="M-7 5 V-4 H-2 V-10 H5 V-3 H8 V5" fill="#101722" stroke={a} strokeWidth="2"/><rect x="-2" y="-3" width="4" height="4" fill={b}/></>:<><path d="M-6 5 Q-9 -8 0 -12 Q9 -8 6 5" fill="none" stroke={a} strokeWidth="2"/><circle cy="-7" r="2.5" fill={b}/></>}
 </g></g>})}
 {!compact && showOrnaments && Array.from({length:6+tier*4},(_,i)=><g key={'p'+i} transform={'translate(50 50) rotate('+i*360/(6+tier*4)+') translate(0 -55)'}><circle r={1+tier*.3} fill={b} className="motion-safe:animate-[livingFrameFloat_4s_ease-in-out_infinite]" style={{animationDelay:-i*.4+'s'}}/></g>)}
 </svg>
 <div className="relative z-10 w-full h-full overflow-hidden rounded-[22%] bg-slate-950 shadow-inner">{children}</div>
 <style>{'@keyframes livingFrameOrbit{to{transform:rotate(360deg)}} @keyframes livingFrameHalo{0%,100%{opacity:.12;stroke-width:2}50%{opacity:.45;stroke-width:6}} @keyframes livingFrameFlow{to{stroke-dashoffset:-120}} @keyframes livingFrameFloat{0%,100%{transform:translateY(0) scale(.85);opacity:.75}50%{transform:translateY(-3px) scale(1.08);opacity:1}}'}</style>
 </div>;
}
export default LivingFrameRenderer;
