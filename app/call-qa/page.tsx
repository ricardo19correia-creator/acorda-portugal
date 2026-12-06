'use client'
import React,{useState} from 'react'
import {CallChooser,ContactStore} from '@/components/quiz/call-directory'
import {LunaCallModal} from '@/components/quiz/luna-call-modal'
import {prepareLunaAudio} from '@/lib/luna-audio'
import {type LunaSession} from '@/lib/luna'
export default function Fixture(){
 const [stocks,setStocks]=useState<Record<string,number>>({AID_009:3,AID_010:2,AID_011:1})
 const [view,setView]=useState<'store'|'choose'|'call'>('store'),[session,setSession]=useState<LunaSession|null>(null),[pending,setPending]=useState(false),[error,setError]=useState('')
 const start=async(id:string)=>{setPending(true);try{await prepareLunaAudio(id);setSession({callId:'a'.repeat(64),contactId:id,expiresAt:Date.now()+30000,stock:stocks[id]-1,ai:false});setView('call')}catch(e){setError(String(e))}finally{setPending(false)}}
 return <div style={{minHeight:'100dvh',background:'radial-gradient(at 20% 5%,#152a50,#07101c 70%)',padding:'8px',color:'white'}}>
 <button id="open" onClick={()=>setView('choose')} style={{padding:10,background:'#194d4b',color:'white'}}>Ligar</button>
 <ContactStore stocks={stocks} balance={100000} buying={null} onBuy={id=>setStocks(s=>({...s,[id]:(s[id]||0)+1}))}/>
 {view==='choose'&&<CallChooser stocks={stocks} pending={pending} openingId={null} error={error} onClose={()=>setView('store')} onSelect={start}/>}
 {view==='call'&&session&&<LunaCallModal session={session} onClose={()=>setView('store')}/>}
 </div>
}
