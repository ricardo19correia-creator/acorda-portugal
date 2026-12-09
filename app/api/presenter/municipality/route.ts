import {NextResponse} from 'next/server'
import {municipalKey,municipalPresenter,sameMunicipalPerson} from '@/lib/municipal-presenters'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const SOURCE='https://anmp.pt/municipios/municipios/contactos/?cod=MUN'
type DirectoryRow={city:string;name:string;address:string}
const entities:Record<string,string>={amp:'&',nbsp:' ',quot:'"',apos:"'",aacute:'á',agrave:'à',atilde:'ã',acirc:'â',eacute:'é',ecirc:'ê',iacute:'í',oacute:'ó',otilde:'õ',ocirc:'ô',uacute:'ú',ccedil:'ç'}
function plain(s:string){return s.replace(/<[^>]*>/g,' ').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(_,code:string)=>{if(code[0]==='#'){const n=code[1].toLowerCase()==='x'?parseInt(code.slice(2),16):parseInt(code.slice(1),10);return Number.isFinite(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):''}const lower=code.toLowerCase();const c=entities[lower]||' ';return code[0]===code[0].toUpperCase()?c.toUpperCase():c}).replace(/\s+/g,' ').trim()}
let cached:{rows:DirectoryRow[];at:number}|undefined
let inFlight:Promise<DirectoryRow[]>|undefined
async function directory(){
 if(cached&&Date.now()-cached.at<86400000)return cached.rows
 if(inFlight)return inFlight
 inFlight=(async()=>{
   try{
    const res=await fetch(SOURCE,{signal:AbortSignal.timeout(6000),next:{revalidate:86400}})
    if(!res.ok)throw Error('directory')
    const html=await res.text()
    const rows:DirectoryRow[]=[]
    for(const match of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
      const cells=Array.from(match[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),m=>plain(m[1]))
      if(cells.length>=3&&cells[0].length<=80&&cells[1].length>3&&cells[1].length<=120)rows.push({city:cells[0],name:cells[1],address:cells[2]})
    }
    if(rows.length<280)throw Error('incomplete directory')
    cached={rows,at:Date.now()};return rows
   }catch{return []}
   finally{inFlight=undefined}
 })()
 return inFlight
}
export async function GET(request:Request){
 const url=new URL(request.url)
 const city=url.searchParams.get('city')||'',district=url.searchParams.get('district')||''
 if(!city||city.length>80||district.length>80)return NextResponse.json({error:'Município indisponível'},{status:400})
 const record=municipalPresenter(city,district)
 if(!record)return NextResponse.json({presenter:null},{headers:{'Cache-Control':'public, max-age=300'}})
 const rows=await directory()
 const matches=rows.filter(row=>municipalKey(row.city)===municipalKey(record.city)||(record.city==='Praia da Vitória'&&municipalKey(row.city)==='vila da praia da vitoria'))
 const current=matches.length===1?matches[0]:matches.find(row=>record.district==='Madeira'?/\b9[0-4]\d{2}-\d{3}\b/.test(row.address):record.district==='Açores'?/\b9[5-9]\d{2}-\d{3}\b/.test(row.address):record.district==='Faro'?/\b8\d{3}-\d{3}\b/.test(row.address):false)
 const presenter=current?{...record,name:current.name,photo:record.photo&&sameMunicipalPerson(record.name,current.name)?record.photo:undefined,verified:true}:{...record,verified:false}
 return NextResponse.json({presenter},{headers:{'Cache-Control':current?'public, s-maxage=3600, stale-while-revalidate=86400':'public, max-age=60'}})
}
