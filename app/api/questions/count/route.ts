import { NextResponse } from 'next/server'
import { QuestionRegistry } from '@/lib/question-system/registry'
import { MAIN_CATEGORIES } from '@/lib/categories-data'
import { uniquePlayableQuestions } from '@/lib/question-system/fresh-selection'
import { isVisualCategory, visualQuestionPool } from '@/lib/visual-questions'
import { FUTURE_CATEGORY } from '@/lib/future-entry'
import { getOpenFutureCount } from '@/lib/future-catalog-count'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const registry = QuestionRegistry.getInstance()
    const allQuestions = registry.getAllQuestions()
    const totalCount = Array.isArray(allQuestions) ? allQuestions.length : 0

    const now = Date.now()
    const categories = Object.fromEntries(MAIN_CATEGORIES.map(({slug}) => {
      const bank = registry.getTemaCompleto(slug)
      const pool = isVisualCategory(slug)
        ? visualQuestionPool(undefined, bank)
        : bank.filter(question => !isVisualCategory(question.category))
      return [slug, uniquePlayableQuestions(pool, new Set(), now).length]
    }))
    const futureCount = await getOpenFutureCount(now).catch(() => undefined)
    if (typeof futureCount === 'number') categories[FUTURE_CATEGORY.slug] = futureCount

    return NextResponse.json(
      {
        success: true,
        total: totalCount,
        count: totalCount,
        categories,
      },
      {
        headers: {
          'Cache-Control': process.env.FUTURE_DAILY_ENABLED === '1' ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    )
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'Erro ao obter contagem de perguntas.',
        total: 0,
        count: 0,
      },
      { status: 500 }
    )
  }
}
