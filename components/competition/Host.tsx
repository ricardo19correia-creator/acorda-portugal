import { Mic2 } from 'lucide-react'
import s from './competition.module.css'
export function Host({message}:{message:string}){
  return <div className={s.host}><span className={s.hostMark}><Mic2 size={20}/></span><span>VASCO · APRESENTADOR<small>{message}</small></span></div>
}
