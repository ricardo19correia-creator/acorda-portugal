import { SHARE_ART_VERSION } from './progress-share-version'

/** One signed, server-rendered PNG is used for preview, download and native share. */
export async function renderProgressCard(shareUrl:string,signal?:AbortSignal):Promise<Blob>{
  const pathname=new URL(shareUrl).pathname
  if(!/^\/progresso\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(pathname))throw new Error('Partilha indisponível')
  const response=await fetch(pathname+'/imagem?formato=cartao&v='+SHARE_ART_VERSION,{signal})
  if(!response.ok||!response.headers.get('content-type')?.includes('image/png'))throw new Error('Imagem indisponível')
  const blob=await response.blob()
  if(!blob.size)throw new Error('Imagem indisponível')
  return blob
}
