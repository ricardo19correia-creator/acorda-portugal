'use client'

import { useState } from 'react'
import type { User } from 'firebase/auth'
import { requestUsername } from '@/lib/username-client'
import { parseUsername } from '@/lib/username-policy'

export function UsernameOnboarding({user,suggestedName,onSaved,onLogout}:{
  user:User;suggestedName?:string|null;onSaved:(name:string)=>void;onLogout:()=>void
}) {
  const [name,setName]=useState(suggestedName?.slice(0,24)||'')
  const [error,setError]=useState(()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('nome')==='ocupado'?'Esse nome de utilizador já está ocupado. Escolhe outro.':'')
  const [busy,setBusy]=useState(false)
  return <section role="dialog" aria-modal="true" aria-labelledby="username-onboarding-title"
    className="fixed inset-0 z-[9999] grid place-items-center overflow-auto bg-slate-950/95 p-4">
    <form className="w-full max-w-md space-y-4 rounded-2xl border border-emerald-500/40 bg-slate-900 p-6 text-white"
      onSubmit={async e=>{
        e.preventDefault()
        if(busy)return
        setBusy(true);setError('')
        try {
          const saved=await requestUsername(user,{name:parseUsername(name).name,initial:true})
          onSaved(saved.displayName)
        }catch(e){setError(e instanceof Error?e.message:'Não foi possível guardar o nome.')}
        finally{setBusy(false)}
      }}>
      <h2 id="username-onboarding-title" className="text-xl font-bold">Escolhe o teu nome de utilizador</h2>
      <p className="text-sm text-slate-300">O primeiro nome é grátis. É assim que vais aparecer no jogo e nos rankings.</p>
      <label htmlFor="first-player-username" className="block text-sm">Nome de utilizador</label>
      <input id="first-player-username" autoComplete="nickname" autoFocus maxLength={24} required disabled={busy}
        className="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2" value={name} onChange={e=>setName(e.target.value)}/>
      {error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-lg bg-emerald-400 px-4 py-2 font-semibold text-slate-950">
        {busy?'A guardar…':'Guardar nome'}
      </button>
      <button type="button" disabled={busy} onClick={onLogout} className="text-sm underline">Terminar sessão</button>
    </form>
  </section>
}
