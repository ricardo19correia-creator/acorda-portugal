import { createHash } from 'node:crypto'

export const GHOST_POOL_SIZE = 12
export const GHOST_COOLDOWN_MS = 4 * 60_000
export const PRESET_RIVALS = [
  { name: 'Lince do Atlântico', district: 'Viana do Castelo', skill: 'normal' },
  { name: 'Falcão da Serra', district: 'Vila Real', skill: 'hard' },
  { name: 'Brisa do Mondego', district: 'Coimbra', skill: 'easy' },
  { name: 'Maré de Sines', district: 'Setúbal', skill: 'normal' },
  { name: 'Farol das Ilhas', district: 'Açores', skill: 'hard' },
  { name: 'Guarda do Douro', district: 'Porto', skill: 'easy' },
  { name: 'Névoa do Minho', district: 'Braga', skill: 'normal' },
  { name: 'Andorinha do Tejo', district: 'Lisboa', skill: 'easy' },
  { name: 'Eco de Trás-os-Montes', district: 'Bragança', skill: 'hard' },
  { name: 'Pinhal Alentejano', district: 'Évora', skill: 'normal' },
  { name: 'Vento da Madeira', district: 'Madeira', skill: 'hard' },
  { name: 'Raposa da Ria', district: 'Aveiro', skill: 'normal' },
] as const

const lisbon = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Lisbon', year:'numeric', month:'2-digit', day:'2-digit',
  hour:'2-digit', minute:'2-digit', hourCycle:'h23',
})
const patterns = [
  [8, 13, 19], [10, 15, 21], [9, 14, 20], [11, 16, 22], [8, 17, 20], [9, 15, 23],
  [10, 14, 18], [11, 16, 21], [12, 17, 22], [9, 13, 20], [10, 16, 19], [11, 18, 21],
] as const

/** Stable minute buckets shared by all server instances, shifted each Lisbon day. */
export function ghostOnShift(uid: string, slot: number, now: number): boolean {
  const values = Object.fromEntries(lisbon.formatToParts(now).map(p=>[p.type,p.value]))
  const minute = Number(values.hour)*60+Number(values.minute)
  const key = `${values.year}-${values.month}-${values.day}`
  const day = createHash('sha256').update(uid+'|'+key).digest()
  if (day[0]! % 13 === 0) return false
  const windows = patterns[slot % patterns.length] || patterns[0]
  return windows.some((hour,i)=>{
    const from = hour*60+(day[i+1]!%61)-30
    const to = from+45+(day[i+4]!%66)
    return minute>=from&&minute<to
  })
}

export function canJoinGhost(input: { uid: string; slot: number; state: string; finishedAt?: number; roomActive?: boolean }, now: number) {
  return input.state==='active' && !input.roomActive &&
    (input.finishedAt === undefined || now >= input.finishedAt + GHOST_COOLDOWN_MS) &&
    ghostOnShift(input.uid,input.slot,now)
}
