'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { ChevronDown, ChevronRight, Loader2, Search, Sparkles, X } from 'lucide-react'
import { MAIN_CATEGORIES, type CategoryGroup, type MainCategory } from '@/lib/categories-data'
import { FUTURE_CATEGORY } from '@/lib/future-entry'
import styles from './JogarHub.module.css'

const GROUPS: { id: CategoryGroup | 'todos'; label: string }[] = [
  { id: 'todos', label: 'Todas as categorias' },
  { id: 'portugal', label: 'Portugal e futebol' },
  { id: 'atualidade_politica', label: 'Atualidade e sociedade' },
  { id: 'conhecimento', label: 'Conhecimento geral' },
  { id: 'cultura_entretenimento', label: 'Cultura e desporto' },
  { id: 'especial_caos', label: 'Temas especiais' },
]

// Artwork is deliberately separate from the question data: every cover has the
// exact slug used by the official quiz registry and its own optimized WebP.
const CATEGORY_ART: Record<string, { subtitle: string; accent: string; shortName?: string }> = {
  'academia-acorda': { subtitle: 'Escola e código da estrada', accent: '#a5e0b5' },
  portugal: { subtitle: 'Identidade e tradições', accent: '#a5e0b5' },
  'futebol-portugues': { subtitle: 'Clubes e seleção', accent: '#f0a29b' },
  historia: { subtitle: 'Reis e grandes épocas', accent: '#ead098' },
  gastronomia: { subtitle: 'Sabores de Portugal', accent: '#e9c483' },
  geografia: { subtitle: 'Territórios e paisagens', accent: '#a6d9cd' },
  atualidade: { shortName: 'Atualidade', subtitle: 'Portugal e mundo', accent: '#a4dded' },
  cultura: { subtitle: 'Artes e património', accent: '#d8b8ea' },
  'portugal-politico': { subtitle: 'Democracia e instituições', accent: '#e4cf9c' },
  'empresas-portuguesas': { subtitle: 'Marcas e inovação', accent: '#acd9be' },
  'ciencia-tecnologia': { subtitle: 'Descobertas e futuro', accent: '#94dfef' },
  personalidades: { subtitle: 'Figuras que marcaram', accent: '#e8d198' },
  mundo: { subtitle: 'Um planeta por descobrir', accent: '#aeccec' },
  desporto: { subtitle: 'Atletas e competições', accent: '#f0aaa8' },
  humor: { subtitle: 'O lado divertido', accent: '#eac08a' },
  musica: { subtitle: 'Do fado aos festivais', accent: '#d5b6eb' },
  'cinema-tv': { subtitle: 'Filmes, séries e televisão', accent: '#eba79f' },
  'desafio-visual': { subtitle: 'Imagens e observação', accent: '#9ddce8' },
  'modo-maluco': { subtitle: 'Lógica, caos e surpresas', accent: '#e8afd9' },
  [FUTURE_CATEGORY.slug]: { subtitle: FUTURE_CATEGORY.subtitle, accent: '#86f0d7' },
}
const order = Object.keys(CATEGORY_ART)
const futureDisplayCategory: MainCategory = {
  id: FUTURE_CATEGORY.slug, slug: FUTURE_CATEGORY.slug, name: FUTURE_CATEGORY.name, emoji: '🔮',
  group: 'especial_caos', tone: 'emerald', icon: Sparkles, description: FUTURE_CATEGORY.subtitle,
  difficultyDefault: 'Variado', subcategories: [], tags: ['prever', 'previsões', 'futuro', 'palpites'],
}
// The prediction category is part of the visible catalog, not the static quiz registry.
const categories = [...MAIN_CATEGORIES, futureDisplayCategory].sort((a, b) => {
  const rank = (slug: string) => order.includes(slug) ? order.indexOf(slug) : order.length
  return rank(a.slug) - rank(b.slug)
})

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-PT').trim()

export function CategoryCatalog({ loadingAction, onSelect }: {
  loadingAction: string | null
  onSelect: (slug: string) => void
}) {
  const searchParams = useSearchParams()
  const sectionRef = useRef<HTMLElement>(null)
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<CategoryGroup | 'todos'>('todos')
  const [counts, setCounts] = useState<Record<string, number>>({})
  const catalogTab = searchParams?.get('tab') === 'categorias'

  // Old catalog links now mount the same lobby, then scroll to its category grid.
  useEffect(() => {
    if (!catalogTab && window.location.hash !== '#categorias') return
    const id = requestAnimationFrame(() => sectionRef.current?.scrollIntoView({ block: 'start' }))
    return () => cancelAnimationFrame(id)
  }, [catalogTab])

  useEffect(() => {
    const controller = new AbortController()
    void fetch('/api/questions/count', { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (controller.signal.aborted || !data?.success || !data.categories) return
        const valid = Object.fromEntries(categories.flatMap(cat => {
          const count = data.categories[cat.slug]
          return Number.isInteger(count) && count >= 0 ? [[cat.slug, count]] : []
        }))
        setCounts(valid)
      })
      .catch(() => { /* Keep the catalog playable without invented counts. */ })
    return () => controller.abort()
  }, [])

  const filtered = useMemo(() => {
    const term = normalize(query)
    return categories.filter(cat => {
      if (group !== 'todos' && cat.group !== group) return false
      if (!term) return true
      const text = normalize([cat.name, cat.description, CATEGORY_ART[cat.slug]?.subtitle || '', ...cat.tags, ...cat.subcategories.map(sub => sub.name)].join(' '))
      return term.split(/\s+/).every(word => text.includes(word))
    })
  }, [group, query])

  const hasFilter = group !== 'todos' || Boolean(query.trim())
  const clearFilters = () => { setGroup('todos'); setQuery('') }

  return <section id="categorias" ref={sectionRef} className={styles.categoryCatalog} aria-labelledby="play-categories-heading" data-category-catalog="unified-v1">
    <div className={styles.sectionHeading}>
      <h2 id="play-categories-heading">Explora Portugal</h2>
      <span className={styles.categoryTotal}>{categories.length} categorias</span>
    </div>
    <div className={styles.categoryControls}>
      <div className={styles.categorySearch}>
        <Search aria-hidden="true" size={17}/>
        <input type="search" aria-label="Pesquisar categorias" placeholder="Pesquisar tema…" value={query} onChange={event => setQuery(event.target.value)} />
        {query && <button type="button" className={styles.clearSearch} aria-label="Limpar pesquisa" onClick={() => setQuery('')}><X size={15} aria-hidden="true"/></button>}
      </div>
      <div className={styles.categoryFilter}>
        <select aria-label="Filtrar categorias" value={group} onChange={event => setGroup(event.target.value as CategoryGroup | 'todos')}>
          {GROUPS.map(item => <option value={item.id} key={item.id}>{item.label}</option>)}
        </select>
        <ChevronDown size={16} aria-hidden="true"/>
      </div>
    </div>
    {hasFilter && <div className={styles.categoryResults}><span role="status">{filtered.length} de {categories.length} categorias</span><button type="button" onClick={clearFilters}>Mostrar todas</button></div>}
    {filtered.length ? <div className={styles.categoryGrid}>
      {filtered.map(cat => {
        const art = CATEGORY_ART[cat.slug]
        const Icon = cat.icon
        const count = counts[cat.slug]
        const selected = loadingAction === cat.slug
        const future = cat.slug === FUTURE_CATEGORY.slug
        const appearance = {
          className: styles.categoryCard,
          'data-category': cat.slug,
          style: { '--category-accent': art?.accent || '#b9dfc4' } as React.CSSProperties,
          'aria-label': `Jogar ${cat.name}`,
          title: cat.description,
        }
        const content = <>
          {/* Local art is decorative; the card's canonical title supplies its accessible name. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.categoryArt} src={future ? FUTURE_CATEGORY.image : cat.slug === 'academia-acorda' ? '/images/categories/academia-acorda.svg' : `/images/categories/${cat.slug}.webp`} alt="" loading="lazy" decoding="async" width={768} height={432}/>
          <span className={styles.categoryShade} aria-hidden="true"/>
          <span className={styles.categoryTop}>
            <span className={styles.categoryIcon}>{selected ? <Loader2 className={styles.spin} size={19} aria-hidden="true"/> : <Icon className={styles.categoryIconGlyph}/>}</span>
            {future ? <span className={styles.categoryCount}>Categoria {FUTURE_CATEGORY.number}</span> : Number.isInteger(count) ? <span className={styles.categoryCount}>{count.toLocaleString('pt-PT')} <small>perg.</small></span> : cat.special ? <span className={styles.categoryCount}>Especial</span> : null}
          </span>
          <span className={styles.categoryBottom}>
            <span className={styles.categoryCopy}><strong>{art?.shortName || cat.name}</strong><small>{art?.subtitle || cat.description}</small></span>
            <ChevronRight className={styles.categoryArrow} size={18} aria-hidden="true"/>
          </span>
        </>
        return future
          ? <Link key={cat.slug} href={FUTURE_CATEGORY.href} {...appearance}>{content}</Link>
          : <button key={cat.slug} type="button" onClick={()=>onSelect(cat.slug)} disabled={!!loadingAction} {...appearance}>{content}</button>
      })}
    </div> : <div className={styles.categoryEmpty}><Search aria-hidden="true" size={22}/><strong>Nenhuma categoria encontrada</strong><span>Experimenta outro tema ou elimina os filtros.</span><button type="button" onClick={clearFilters}>Ver todas as categorias</button></div>}
  </section>
}
