import s from './competition.module.css'
/** Neutral competition status; no virtual presenter. */
export function Host({message}:{message:string}){
  return <p className={s.notice} role="status">{message}</p>
}
