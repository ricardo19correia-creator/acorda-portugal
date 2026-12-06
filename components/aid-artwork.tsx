import { AID_ARTWORK, type ArtworkAidId } from '@/lib/aid-artwork'

/** One image for each aid, whether earned, owned, bought or used. */
export function AidArtwork({ aidId, className = 'w-full h-full object-contain', alt = '' }: {
  aidId: ArtworkAidId
  className?: string
  alt?: string
}) {
  return <img src={AID_ARTWORK[aidId]} alt={alt} className={className} width={560} height={560}
    draggable={false} decoding="async" data-aid-art={aidId} />
}
