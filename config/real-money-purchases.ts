/** New monetary purchases are disabled by default during closed testing.
 * Restoration and verification of existing receipts deliberately do not use this flag.
 * Enable only through an explicitly planned future release and provider configuration.
 */
export const REAL_MONEY_PURCHASES_ENABLED = process.env.NEXT_PUBLIC_REAL_MONEY_PURCHASES_ENABLED === '1'
export const REAL_MONEY_PURCHASES_UNAVAILABLE = 'As compras com dinheiro real ainda não estão disponíveis. Serão ativadas numa futura atualização.'
