import data from './municipal-presenters-data.json'
export type MunicipalPresenter={city:string;district:string;name:string;photo?:string;verified?:boolean}
export const municipalKey=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
const aliases:Record<string,string>={'vila da praia da vitoria':'praia da vitoria','regiao autonoma dos acores':'acores','regiao autonoma da madeira':'madeira','ilha da madeira':'madeira','ilha de sao miguel':'acores','sao miguel':'acores'}
const key=(s:string)=>aliases[municipalKey(s)]||municipalKey(s)
export function municipalPresenter(city?:string|null,district?:string|null):MunicipalPresenter|undefined{
  if(!city)return
  const matching=(data as MunicipalPresenter[]).filter(row=>key(row.city)===key(city))
  if(matching.length===1)return matching[0]
  return matching.find(row=>key(row.district)===key(district||''))
}
export const municipalPresenterCount=data.length
/** Match known short names to current directory names without guessing a face. */
export function sameMunicipalPerson(a:string,b:string){
 const other=new Set(municipalKey(b).split(' '))
 return municipalKey(a).split(' ').filter(x=>x.length>2).every(x=>other.has(x))
}
