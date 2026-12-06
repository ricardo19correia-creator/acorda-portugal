import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { verifyProgressShare } from '@/lib/progress-share-token'
import { ProgressPoster, ProgressLinkCover, SHARE_ART_VERSION, type ShareArtworkAssets } from '@/lib/progress-share-art'

export const runtime='nodejs'
type RenderAssets=ShareArtworkAssets & {fonts: {name:string;data:Buffer;weight:400|800;style:'normal'}[]}
let artwork:Promise<RenderAssets>|undefined
function loadArtwork(){
  if(!artwork) artwork=(async()=>{
    // Read only the original, versioned game artwork; no user-uploaded images
    // or remote URLs can be injected into the renderer.
    const [arena,emblem,logo,regular,bold]=await Promise.all([
      readFile(path.join(process.cwd(),'public/images/lobby-armilar-landscape.webp')).then(b=>sharp(b).resize(1440).jpeg({quality:86}).toBuffer()),
      readFile(path.join(process.cwd(),'public/images/lobby-armillary.webp')).then(b=>sharp(b).resize(400).png().toBuffer()),
      readFile(path.join(process.cwd(),'public/logo-oficial.png')).then(b=>sharp(b).resize(150).png().toBuffer()),
      readFile(path.join(process.cwd(),'lib/share-fonts/open-sans-Regular.woff.base64'),'utf8').then(s=>Buffer.from(s,'base64')),
      readFile(path.join(process.cwd(),'lib/share-fonts/open-sans-ExtraBold.woff.base64'),'utf8').then(s=>Buffer.from(s,'base64')),
    ])
    return {arena:'data:image/jpeg;base64,'+arena.toString('base64'),emblem:'data:image/png;base64,'+emblem.toString('base64'),logo:'data:image/png;base64,'+logo.toString('base64'),fonts:[{name:'Open Sans',data:regular,weight:400 as const,style:'normal' as const},{name:'Open Sans',data:bold,weight:800 as const,style:'normal' as const}]}
  })().catch(error=>{artwork=undefined;throw error})
  return artwork
}
export async function GET(request:Request,{params}:{params:Promise<{token:string}>}) {
  const {token}=await params
  const p=verifyProgressShare(token)
  if(!p)return new Response('Partilha indisponível',{status:404})
  const portrait=new URL(request.url).searchParams.get('formato')==='cartao'
  try{
    const assets=await loadArtwork()
    const response=new ImageResponse(portrait?<ProgressPoster p={p} assets={assets}/>:<ProgressLinkCover p={p} assets={assets}/>,{
      width:portrait?1080:1200,height:portrait?1350:630,fonts:assets.fonts,
    })
    return new Response(await response.arrayBuffer(),{headers:{'Content-Type':'image/png','Cache-Control':'public, max-age=86400','X-Share-Artwork':SHARE_ART_VERSION,'X-Content-Type-Options':'nosniff'}})
  }catch(error){
    console.error('[PROGRESS ART]',error)
    return new Response('Imagem indisponível. Tenta novamente.',{status:503,headers:{'Cache-Control':'no-store'}})
  }
}
