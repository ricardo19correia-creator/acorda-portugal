import { getAdminFirestore } from '@/lib/firebase-admin'
export interface GameServiceSettings { maintenanceMode:boolean;maintenanceMessage:string;multiplayerEnabled:boolean;duelsEnabled:boolean;matchmakingEnabled:boolean }
let cache:{until:number;settings:GameServiceSettings}|null=null
export async function readGameServiceSettings():Promise<GameServiceSettings>{
  if(cache&&cache.until>Date.now())return cache.settings
  const d=(await getAdminFirestore().collection('adminSettings').doc('global').get()).data()||{}
  const settings={maintenanceMode:d.maintenanceMode===true,maintenanceMessage:typeof d.maintenanceMessage==='string'?d.maintenanceMessage.slice(0,500):'Jogo em manutenção temporária.',multiplayerEnabled:d.multiplayerEnabled!==false,duelsEnabled:d.duelsEnabled!==false,matchmakingEnabled:d.matchmakingEnabled!==false}
  cache={until:Date.now()+5000,settings};return settings
}
export function clearGameServiceCache(){cache=null}
export async function matchStartBlock(multiplayer=false){
  const s=await readGameServiceSettings()
  if(s.maintenanceMode)return s.maintenanceMessage
  if(multiplayer&&(!s.multiplayerEnabled||!s.duelsEnabled||!s.matchmakingEnabled))return 'O matchmaking está temporariamente suspenso pela administração.'
  return null
}
