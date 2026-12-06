import { renderVisualDiagram, visualDiagramIds } from '@/lib/visual-diagrams'

export const dynamic = 'force-static'
export const dynamicParams = false
export function generateStaticParams() {
  return visualDiagramIds().map(id => ({ id }))
}
export async function GET(_request: Request, { params }: { params: Promise<{id:string}> }) {
  const svg = renderVisualDiagram((await params).id)
  if (!svg) return new Response('Imagem não encontrada', { status: 404 })
  return new Response(svg, { headers: {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  } })
}
