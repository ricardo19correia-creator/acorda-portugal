/** The 19 permanent merit rewards. The ID and unlock condition are unchanged.
 * The photographic stage is original game artwork; the foreground is a unique
 * procedural 3D sculpture, light rig and atmosphere for each reward. */
export type MeritMotion='orbit'|'rise'|'waves'|'scan'|'confetti'|'sparks'
export type MeritArenaDesign={
  slug:string; chapter:string; backdrop:string; primary:string; secondary:string;
  ambient:string; motion:MeritMotion; effect:string; description:string;
}
const design=(slug:string,chapter:string,backdrop:string,primary:string,secondary:string,ambient:string,motion:MeritMotion,effect:string,description:string):MeritArenaDesign=>({slug,chapter,backdrop:'/arenas/'+backdrop,primary,secondary,ambient,motion,effect,description})
export const MERIT_ARENAS:readonly MeritArenaDesign[]=[
  design('portugal','Coração Lusitano','Génese Lusitana.jfif','#f3ca74','#49f5af','#092923','orbit','Esfera armilar viva','Esfera armilar dourada, núcleo esmeralda e órbitas de luz sobre a paisagem portuguesa.'),
  design('futebol-portugues','Glória no Relvado','Estádio do Fim dos Tempos.jfif','#b9ffd6','#f3ce80','#092724','confetti','Troféu e estádio vivo','Troféu em movimento, bola facetada e chuva de confettis sob os holofotes da final.'),
  design('historia','Fortaleza dos Séculos','Cidadela de Guimarães.jpg','#ffc77a','#ff7654','#302018','sparks','Fortaleza de bronze','Uma fortaleza medieval de bronze, espadas cruzadas e brasas sobre as muralhas da História.'),
  design('gastronomia','Banquete Real','Tasca da Saudade.jpg','#ffc075','#f5e5ad','#2b1c13','rise','Banquete e vapor','Cloche de ouro, mesa farta e vapor luminoso num salão dedicado aos sabores portugueses.'),
  design('geografia','Terra e Oceano','Floresta dos Açores.jpg','#57f2c5','#a7d6ff','#0c302c','waves','Terreno em relevo','Ilha montanhosa tridimensional, bússola e ondas topográficas em movimento.'),
  design('atualidade','Central do Amanhã','Metrópole Tejo.jfif','#66daff','#ffdb84','#0b2333','scan','Central de transmissão','Globo de notícias, barras de transmissão e feixes de informação a percorrer a metrópole.'),
  design('cultura','Roseta de Portugal','Terreiro Dourado.jpg','#80c4ff','#f2d394','#13263a','orbit','Azulejo cinético','Roseta de azulejaria azul, filigrana dourada e mosaicos que orbitam num palácio luminoso.'),
  design('portugal-politico','Conselho da República','Hemiciclo dos Fundadores.jpg','#ffdb92','#71dfb2','#1b2b28','rise','Balança em equilíbrio','Balança da justiça em ouro, pratos suspensos que oscilam e colunas cívicas iluminadas. Sem símbolos partidários.'),
  design('empresas-portuguesas','Cidadela do Progresso','Baixa Futurista.jpg','#80e6ff','#f6c971','#0a2836','scan','Metrópole em construção','Torres tridimensionais, fachadas de cristal, fluxos de dados e barras de crescimento animadas.'),
  design('ciencia-tecnologia','Reator Quântico','Nexus Neural.jpg','#74e8ff','#bb8cff','#131a3c','orbit','Átomo e energia','Núcleo de energia, eletrões em órbitas tridimensionais e anéis magnéticos independentes.'),
  design('personalidades','Panteão das Lendas','Panteão dos Reis.jpg','#fadb93','#bd9df5','#241b32','rise','Monumento e louros','Busto simbólico esculpido em bronze, coroa de louros e páginas de um legado português.'),
  design('mundo','Horizonte Planetário','Vértice Cósmico.jpg','#77d8ff','#b3dc89','#0a203d','orbit','Planeta em rotação','Planeta, atmosferas, satélites e estrelas em movimento num horizonte além de Portugal.'),
  design('desporto','Olimpo dos Campeões','Coliseu das Chamas.jfif','#ffd36e','#fe8f64','#2e1d24','sparks','Tocha e medalhas','Tocha dourada, medalhas em órbita e energia das grandes finais desportivas.'),
  design('humor','Palco da Comédia','Canal dos Moliceiros.jpg','#ffce62','#fa81be','#392338','confetti','Máscara e confettis','Máscara de comédia tridimensional, bolas coloridas e confettis num palco irreverente.'),
  design('musica','Alma do Fado','Alfama 2077.jpg','#ffd18a','#c98bff','#29162d','waves','Guitarra e ondas sonoras','Guitarra portuguesa esculpida, cordas de luz e ondas sonoras visuais em Alfama.'),
  design('cinema-tv','Estúdio das Estrelas','Tribunal Barroco.jpg','#f9d38c','#7fcfff','#2a1e2b','scan','Projetor e película','Câmara de cinema com bobinas em rotação, luz de projeção e película dourada num teatro imperial.'),
  design('desafio-visual','O Olho do Atlântico','Observatório das Profundezas.jfif','#91fff3','#6dadff','#0a2432','scan','Lente e foco óptico','Lente de cristal, íris tridimensional e calibração luminosa em profundidade.'),
  design('modo-maluco','Paradoxo Infinito','Fenda do Tempo.jpg','#e59aff','#52f5df','#2f1642','confetti','Dados e vórtice','Dados, poliedros, portais rotativos e fragmentos de realidade em movimento imprevisível.'),
  design('trono','Trono da Nação','Sala do Trono.jpg','#ffdc85','#62f6b6','#32231b','sparks','Coroação suprema','Trono monumental, coroa levitante, armilares régias e partículas de ouro. A recompensa máxima da Jornada.'),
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
  const match=value.match(/^\/images\/(?:mastery|merit-v1)\/([a-z0-9-]+)\.(?:svg|webp)(?:\?.*)?$/)
  return match?bySlug.get(match[1]):undefined
}
export const meritPoster=(slug:string)=>'/images/merit-v1/'+slug+'.webp'
export const meritStage=(arena:MeritArenaDesign)=>'/arena-stage/'+encodeURIComponent(arena.backdrop.split('/').pop()!.replace(/\.[^.]+$/,'.webp'))

/** Merit ownership is retained by its stable reward ID, never by a pretty URL.
 * Profile and server document shapes both contain these arrays. */
export function canUseMeritArena(value:string|null|undefined,profile:unknown):boolean{
  const d=getMeritArena(value);if(!d)return true
  const p=profile as {inventory?:{arenas?:unknown};unlockedArenas?:unknown}|null|undefined
  const id=d.slug==='trono'?'arena_journey_1000':'arena_mastery_'+d.slug
  return [p?.inventory?.arenas,p?.unlockedArenas].some(list=>Array.isArray(list)&&list.includes(id))
}
