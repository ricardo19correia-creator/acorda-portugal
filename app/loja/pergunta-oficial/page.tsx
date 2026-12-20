import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { StoreSectionTitle } from '@/components/shop/storefront'
import { OfficialQuestionPanel } from '@/components/shop/official-question-panel'
import styles from '@/components/shop/storefront.module.css'

export default function OfficialQuestionPage() {
  if (process.env.NEXT_PUBLIC_OFFICIAL_QUESTIONS_ENABLED !== '1') notFound()
  return <main className={styles.shopPage} data-store-design="prestige-v5">
    <div className={styles.shell}>
      <Link className={styles.goalShortcut} href="/loja"><span><ChevronLeft size={17}/> Voltar à loja</span></Link>
      <StoreSectionTitle eyebrow="COMUNIDADE" title="A Tua Pergunta Oficial"
        description="Propõe uma curiosidade sobre Portugal. Vês a pergunta pronta antes de decidir se a queres publicar." />
      <OfficialQuestionPanel />
    </div>
  </main>
}
