/** Individual art direction for every official arena. The geometry is independent
 * of the controls: the panoramic art is always contained, never zoomed or stretched. */
import type { CSSProperties } from 'react'
import { getMeritArena,meritPoster } from './merit-arenas'
import { ARENA_DIMENSIONS } from '@/src/data/arenaCatalog'

type ArenaPalette = readonly [primary: string, secondary: string, atmosphere: string]
const PALETTES: Record<string, ArenaPalette> = {
  'Abismo Zero.jfif': ['#6bd9ff','#a5d7eb','#061926'],
  'Alfama 2077.jpg': ['#ec87ff','#44e3ed','#191123'],
  'Arena Cibernética.png': ['#52efb9','#e4c378','#071e23'],
  'Atlântida Lusitana.jfif': ['#64e2d4','#dfbc7d','#081e28'],
  'Baixa Futurista.jpg': ['#79dcf5','#ffc17e','#18252e'],
  'Bastião do Douro.jpg': ['#ffcc92','#e9a978','#25180f'],
  'Baía do Funchal.jpg': ['#79d7ff','#f7cb75','#0a2035'],
  'Cabo da Descoberta.jpg': ['#7addf2','#e1bf85','#102b38'],
  'Caldeira de Magma.jpg': ['#ff9453','#ffcc67','#2a110c'],
  'Campos de Aljubarrota.jpg': ['#f4d398','#a4b9ad','#202820'],
  'Canal dos Moliceiros.jpg': ['#f9d263','#6ee3da','#183145'],
  'Caravelas do Infante.jpg': ['#69cfff','#eed59c','#071e32'],
  'Cidadela de Guimarães.jpg': ['#ffbc73','#c59e8b','#291b15'],
  'Cidadela dos Céus.jfif': ['#ffe2a6','#a8d7ff','#182334'],
  'Coliseu das Chamas.jfif': ['#77bdff','#ff6379','#091a39'],
  'Costa Esmeralda.jpg': ['#f5d28f','#72cddf','#101f28'],
  'Cúpula do Atlântico.jfif': ['#79c9ff','#b3eaff','#09233c'],
  'Dimensão Flutuante.jpg': ['#ffda82','#73defa','#1a2e47'],
  'Estádio do Fim dos Tempos.jfif': ['#77d5fa','#87edaa','#112838'],
  'Fenda do Tempo.jpg': ['#cea1ff','#5fe3ff','#1a1238'],
  'Floresta dos Açores.jpg': ['#9de29d','#e4d7a2','#14291d'],
  'Fornalha das Sete Cidades.jpg': ['#ff8154','#9ddba5','#281910'],
  'Fortaleza Glaciar.jfif': ['#88dcff','#c6b6ff','#152c47'],
  'Fúria da Nazaré.jpg': ['#52efdc','#ffbf79','#123639'],
  'Galeria dos Espelhos.jpg': ['#ffd393','#cd9b55','#2d1b12'],
  'Glória Eterna.jpg': ['#ffe29b','#74e5a5','#16291f'],
  'Génese Lusitana.jfif': ['#ffc486','#72d9df','#282130'],
  'Hemiciclo dos Fundadores.jpg': ['#efdaaa','#9dbdff','#272333'],
  'Margem do Futuro.jpg': ['#9ed0ff','#ffcfa6','#14263e'],
  'Metrópole Tejo.jfif': ['#8ddaff','#e9c2a3','#122e3e'],
  'Muralhas de Prata.jpg': ['#ffbe91','#dfac77','#2d1d1b'],
  'Nexus Neural.jpg': ['#5ddcff','#e7acff','#111b3d'],
  'O Coração da Nação.jfif': ['#d3e6ee','#efcb99','#1b2b35'],
  'Observatório das Profundezas.jfif': ['#58d8ff','#83efd9','#081f30'],
  'Palácio da Nação.jfif': ['#7df0b8','#ff8a86','#20282d'],
  'Panteão dos Reis.jpg': ['#ffcf83','#52dcd2','#111e2c'],
  'Plataforma Astral.jfif': ['#c5a5ff','#efbd85','#221937'],
  'Promontório de Sagres.jpg': ['#87ddd7','#edd9ab','#1d2b2b'],
  'Sala do Trono.jpg': ['#ffdb8d','#fc7c80','#301a18'],
  'Santuário das Quedas.jfif': ['#ffbd79','#9fbdff','#2e1d24'],
  'Solarpunk Lisboa.jpg': ['#83e3a9','#a3e6ff','#17332e'],
  'Tasca da Saudade.jpg': ['#f7c182','#dba16b','#2d190e'],
  'Templo dos Relâmpagos.jfif': ['#92d7ff','#78f0b5','#10253b'],
  'Terreiro Dourado.jpg': ['#ffd18b','#f4ac70','#322114'],
  'Tribunal Barroco.jpg': ['#ffcf82','#e58b71','#351a13'],
  'Vigia da Tormenta.jfif': ['#9ddaff','#c0d3ef','#112a40'],
  'Vigília de Camões.jpg': ['#75dcf7','#e8cf8f','#0b2132'],
  'Vértice Cósmico.jpg': ['#a4caff','#b5aaff','#101e3b'],
  'lisboa Imperial.jpg': ['#ffd19b','#c4acef','#292137'],
  'porto-lisboa-arena.jpg': ['#78baff','#ff6c7f','#111b36'],
  'portugal 2077.jpg': ['#73d3fe','#45e0bc','#0b1b2b'],
}
/* Manual portrait focal points from the original 51 arena compositions.
 * Desktop keeps the full-width camera. Mobile frames the actual focal landmark. */
const PORTRAIT_FOCUS: Record<string, number> = {
  'Abismo Zero.jfif': 50, 'Alfama 2077.jpg': 50, 'Arena Cibernética.png': 50,
  'Atlântida Lusitana.jfif': 50, 'Baixa Futurista.jpg': 59, 'Bastião do Douro.jpg': 49,
  'Baía do Funchal.jpg': 67, 'Cabo da Descoberta.jpg': 54, 'Caldeira de Magma.jpg': 60,
  'Campos de Aljubarrota.jpg': 58, 'Canal dos Moliceiros.jpg': 48, 'Caravelas do Infante.jpg': 38,
  'Cidadela de Guimarães.jpg': 66, 'Cidadela dos Céus.jfif': 65, 'Coliseu das Chamas.jfif': 50,
  'Costa Esmeralda.jpg': 52, 'Cúpula do Atlântico.jfif': 50, 'Dimensão Flutuante.jpg': 42,
  'Estádio do Fim dos Tempos.jfif': 29, 'Fenda do Tempo.jpg': 50, 'Floresta dos Açores.jpg': 53,
  'Fornalha das Sete Cidades.jpg': 53, 'Fortaleza Glaciar.jfif': 50, 'Fúria da Nazaré.jpg': 54,
  'Galeria dos Espelhos.jpg': 50, 'Glória Eterna.jpg': 34, 'Génese Lusitana.jfif': 54,
  'Hemiciclo dos Fundadores.jpg': 50, 'Margem do Futuro.jpg': 76, 'Metrópole Tejo.jfif': 57,
  'Muralhas de Prata.jpg': 67, 'Nexus Neural.jpg': 50, 'O Coração da Nação.jfif': 67,
  'Observatório das Profundezas.jfif': 74, 'Palácio da Nação.jfif': 50, 'Panteão dos Reis.jpg': 77,
  'Plataforma Astral.jfif': 50, 'Promontório de Sagres.jpg': 61, 'Sala do Trono.jpg': 50,
  'Santuário das Quedas.jfif': 54, 'Solarpunk Lisboa.jpg': 50, 'Tasca da Saudade.jpg': 74,
  'Templo dos Relâmpagos.jfif': 50, 'Terreiro Dourado.jpg': 47, 'Tribunal Barroco.jpg': 50,
  'Vigia da Tormenta.jfif': 50, 'Vigília de Camões.jpg': 40, 'Vértice Cósmico.jpg': 45,
  'lisboa Imperial.jpg': 35, 'porto-lisboa-arena.jpg': 50, 'portugal 2077.jpg': 59,
}
const FALLBACK = '/arenas/Terreiro Dourado.jpg'

export function getArenaPresentation(path?: string | null) {
  let original = path || FALLBACK
  try { original = decodeURI(original) } catch {}
  const merit=getMeritArena(original)
  if(merit){
    const stage=meritPoster(merit.slug)
    const style={'--arena-primary':merit.primary,'--arena-secondary':merit.secondary,'--arena-ambient':merit.ambient,'--arena-art':`url("${stage}")`,'--arena-aspect':String(16/9),'--arena-focal-x':'50%'} as CSSProperties
    return {original:stage,stage,aspect:16/9,portrait:false,style,known:true,merit}
  }
  const filename = original.split('/').pop() || 'Terreiro Dourado.jpg'
  const palette = PALETTES[filename] || PALETTES['Terreiro Dourado.jpg']
  const dimensions = ARENA_DIMENSIONS['/arenas/' + filename]
  const aspect = dimensions?.aspectRatio || 16 / 9
  const known = Boolean(PALETTES[filename])
  const stage = known ? '/arena-stage/' + encodeURIComponent(filename.replace(/\.[^.]+$/, '') + '.webp') : encodeURI(original)
  const style = {
    '--arena-primary': palette[0], '--arena-secondary': palette[1], '--arena-ambient': palette[2],
    '--arena-art': `url("${stage.replace(/"/g,'%22')}")`, '--arena-aspect': String(aspect),
    '--arena-focal-x': `${PORTRAIT_FOCUS[filename] ?? 50}%`,
  } as CSSProperties
  return { original: encodeURI(original), stage, aspect, portrait: aspect < 1, style, known,merit:undefined }
}
