import { redirect } from 'next/navigation'

// The catalog now belongs to the official play lobby. Preserve old bookmarks.
export default function CategoriasPage() {
  redirect('/jogar?tab=categorias#categorias')
}
