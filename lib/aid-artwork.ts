/** Official artwork registry. All surfaces must resolve aid images by canonical item ID.
 * Keep visual identity independent of quantity, game mode, price and inventory state.
 * Call contacts use their own canonical portraits from lib/luna.ts instead.
 */
export const AID_ARTWORK = {
  AID_001: '/assets/shop/aids/aid-pista-historica.webp',
  AID_002: '/images/vault/rewards/ajuda-5050.webp',
  AID_003: '/images/vault/rewards/ajuda-publico.webp',
  AID_004: '/images/vault/rewards/congelar-15s.webp',
  AID_005: '/images/shop/aids/aid-segunda-oportunidade.webp',
  AID_006: '/images/shop/aids/aid-eliminacao-tripla.webp',
  AID_007: '/images/shop/aids/aid-resposta-rapida.webp',
  AID_008: '/images/shop/aids/aid-protecao-sequencia.webp',
} as const

export type ArtworkAidId = keyof typeof AID_ARTWORK
