import type { User } from 'firebase/auth'

export class UsernameRequestError extends Error {
  constructor(public readonly reason: string, message: string) { super(message) }
}
export async function requestUsername(user:Pick<User,'getIdToken'>,input:{name:string;expectedCurrentName?:string;confirmCost?:number;initial?:boolean}):Promise<{displayName:string;charge:number;coins:number;unchanged:boolean}> {
  const result=await fetch('/api/account/username',{
    method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+await user.getIdToken()},
    body:JSON.stringify(input),
  })
  const body=await result.json().catch(()=>null)
  if(!result.ok||typeof body?.displayName!=='string')
    throw new UsernameRequestError(body?.reason||'unknown',body?.error||'Não foi possível guardar o nome. Confirma a ligação e tenta novamente.')
  return body
}
