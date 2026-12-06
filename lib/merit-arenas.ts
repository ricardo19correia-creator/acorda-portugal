/** Permanent merit reward IDs and cinematographic scene descriptions.
 * The v2 color and depth plates are generated from the same shaded 3D set.
 * Existing earned rewards and saved v1 arena URLs remain compatible. */
export type MeritMotion='orbit'|'rise'|'waves'|'scan'|'confetti'|'sparks'
export type MeritArenaDesign={
  slug:string; chapter:string; backdrop:string; primary:string; secondary:string;
  ambient:string; motion:MeritMotion; effect:string; description:string;
}
const design=(slug:string,chapter:string,backdrop:string,primary:string,secondary:string,ambient:string,motion:MeritMotion,effect:string,description:string):MeritArenaDesign=>({slug,chapter,backdrop:'/arenas/'+backdrop,primary,secondary,ambient,motion,effect,description})
export const MERIT_ARENAS:readonly MeritArenaDesign[]=[
  design('portugal','Coração Lusitano','Génese Lusitana.jfif','#f3ca74','#49f5af','#092923','orbit','Aurora lusitana','Um miradouro monumental sobre Portugal, com pedra trabalhada, bronze, profundidade e uma aurora dourada em movimento.'),
  design('futebol-portugues','Glória no Relvado','Estádio do Fim dos Tempos.jfif','#b9ffd6','#f3ce80','#092724','confetti','A noite da final','Estádio à beira do Atlântico, projetores de competição, fogo de artifício e atmosfera de uma grande final.'),
  design('historia','Fortaleza dos Séculos','Cidadela de Guimarães.jpg','#ffc77a','#ff7654','#302018','sparks','Muralhas e brasas','Muralhas históricas ao anoitecer, cantaria, archotes e brasas que percorrem o ar.'),
  design('gastronomia','Banquete Real','Tasca da Saudade.jpg','#ffc075','#f5e5ad','#2b1c13','rise','Luz de adega','Salão português em pedra e madeira, materiais artesanais, luz quente e vapor ambiente.'),
  design('geografia','Terra e Oceano','Floresta dos Açores.jpg','#57f2c5','#a7d6ff','#0c302c','waves','Névoa atlântica','Miradouro científico sobre uma floresta atlântica, com névoa, luz aquática e profundidade natural.'),
  design('atualidade','Central do Amanhã','Metrópole Tejo.jfif','#66daff','#ffdb84','#0b2333','scan','Sinais em direto','Central de notícias panorâmica sobre uma Lisboa futurista, com sinais e luzes de transmissão vivos.'),
  design('cultura','Roseta de Portugal','Terreiro Dourado.jpg','#80c4ff','#f2d394','#13263a','orbit','Azulejo e ouro','Palco de pedra e azulejo português sobre o Terreiro do Paço, com luz móvel e filigrana em bronze.'),
  design('portugal-politico','Conselho da República','Hemiciclo dos Fundadores.jpg','#ffdb92','#71dfb2','#1b2b28','rise','Hemiciclo nacional','Salão cívico monumental, mármore e arquitetura clássica, iluminado por luz ambiente dinâmica. Sem símbolos partidários.'),
  design('empresas-portuguesas','Cidadela do Progresso','Baixa Futurista.jpg','#80e6ff','#f6c971','#0a2836','scan','Metrópole financeira','Pavilhão de tecnologia e negócios sobre uma cidade viva de Portugal, com metal, sinais e luzes em movimento.'),
  design('ciencia-tecnologia','Reator Quântico','Nexus Neural.jpg','#74e8ff','#bb8cff','#131a3c','orbit','Energia quântica','Câmara de investigação com um portal de energia, arquitetura óptica e correntes luminosas em profundidade.'),
  design('personalidades','Panteão das Lendas','Panteão dos Reis.jpg','#fadb93','#bd9df5','#241b32','rise','Legado monumental','Galeria comemorativa de pedra e bronze, com vista sobre um monumento iluminado e poeiras douradas no ar.'),
  design('mundo','Horizonte Planetário','Vértice Cósmico.jpg','#77d8ff','#b3dc89','#0a203d','orbit','Céu profundo','Observatório panorâmico sobre um horizonte de montanhas e estrelas em movimento.'),
  design('desporto','Olimpo dos Campeões','Glória Eterna.jpg','#ffd36e','#fe8f64','#2e1d24','sparks','Celebração dos campeões','Pista e estádio iluminados, celebração de vitória, holofotes móveis e fogo de artifício em profundidade.'),
  design('humor','Palco da Comédia','Tribunal Barroco.jpg','#ffce62','#fa81be','#392338','confetti','Noite de espetáculo','Teatro de comédia com veludo, madeira, dourados, focos de palco e confettis luminosos.'),
  design('musica','Alma do Fado','Alfama 2077.jpg','#ffd18a','#c98bff','#29162d','waves','Ritmo de Alfama','Palco de música sobre Alfama futurista, madeira, mistura de som visual e iluminação coreografada.'),
  design('cinema-tv','Estúdio das Estrelas','Galeria dos Espelhos.jpg','#f9d38c','#7fcfff','#2a1e2b','scan','Estreia cinematográfica','Estúdio de cinema num salão imperial, veludo e metal polido, com focos e poeira luminosa.'),
  design('desafio-visual','O Olho do Atlântico','Observatório das Profundezas.jfif','#91fff3','#6dadff','#0a2432','scan','Observatório subaquático','Estação de observação submarina, refletores óticos, caústicas e partículas em vários planos de profundidade.'),
  design('modo-maluco','Paradoxo Infinito','Fenda do Tempo.jpg','#e59aff','#52f5df','#2f1642','confetti','Fenda dimensional','Câmara interdimensional com anéis de energia, luz espectral e partículas que orbitam num espaço vivo.'),
  design('trono','Trono da Nação','Sala do Trono.jpg','#ffdc85','#62f6b6','#32231b','sparks','Coroação suprema','Salão real monumental, tapete cerimonial, bronze polido, luz régia e atmosfera dourada viva. A recompensa máxima da Jornada.'),
]
const bySlug=new Map(MERIT_ARENAS.map(a=>[a.slug,a]))
export function getMeritArena(idOrPath?:string|null):MeritArenaDesign|undefined{
  if(!idOrPath)return
  let value=idOrPath.trim().toLowerCase()
  try{value=decodeURI(value)}catch{}
  if(value==='arena_journey_1000'||value==='journey_1000')return bySlug.get('trono')
  if(value.startsWith('arena_mastery_'))return bySlug.get(value.slice('arena_mastery_'.length))
  if(value.startsWith('mastery_'))return bySlug.get(value.slice('mastery_'.length))
  // Legacy duel snapshots and saved localStorage paths remain valid.
  const match=value.match(/^\/images\/(?:mastery|merit-v1|merit-v2)\/([a-z0-9-]+)\.(?:svg|webp)(?:\?.*)?$/)
  return match?bySlug.get(match[1]):undefined
}
export const meritPoster=(slug:string)=>'/images/merit-v2/'+slug+'.webp'
export const meritDepth=(slug:string)=>'/images/merit-v2/'+slug+'-depth.webp'
export const meritStage=(arena:MeritArenaDesign)=>'/arena-stage/'+encodeURIComponent(arena.backdrop.split('/').pop()!.replace(/\.[^.]+$/,'.webp'))

/** Merit ownership is retained by its stable reward ID, never by a pretty URL.
 * Profile and server document shapes both contain these arrays. */
export function canUseMeritArena(value:string|null|undefined,profile:unknown):boolean{
  const d=getMeritArena(value);if(!d)return true
  const p=profile as {inventory?:{arenas?:unknown};unlockedArenas?:unknown}|null|undefined
  const id=d.slug==='trono'?'arena_journey_1000':'arena_mastery_'+d.slug
  return [p?.inventory?.arenas,p?.unlockedArenas].some(list=>Array.isArray(list)&&list.includes(id))
}
