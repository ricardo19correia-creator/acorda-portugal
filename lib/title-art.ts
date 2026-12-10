export type Motif='crown'|'phoenix'|'swords'|'shield'|'globe'|'atom'|'crystal'|'trophy'|'ball'|'music'|'book'|'tower'|'eye'|'bolt'|'compass'|'flame'|'circuit'|'film'|'chalice'|'wing'|'peak'|'star'
export type TitleArt={seed:number;motif:Motif;tier:number;light:string;accent:string;dark:string;duration:number;edition:string;variant:number}
const groups:Record<string,[Motif,Motif,Motif,Motif,Motif]>={portugal:['shield','compass','wing','swords','phoenix'],atualidade:['eye','film','circuit','globe','star'],politica:['book','tower','shield','crown','globe'],empresas:['peak','crystal','compass','tower','crown'],futebol:['ball','ball','wing','trophy','crown'],visual:['eye','crystal','compass','eye','star'],'modo-maluco':['bolt','crystal','flame','atom','phoenix'],historia:['book','tower','compass','swords','crown'],geografia:['compass','globe','tower','globe','star'],ciencia:['atom','circuit','crystal','atom','star'],'ciencia-tecnologia':['circuit','atom','crystal','bolt','star'],cultura:['book','music','wing','crystal','phoenix'],musica:['music','music','crystal','music','star'],gastronomia:['chalice','chalice','flame','tower','crown'],'cinema-tv':['film','film','eye','star','trophy'],desporto:['ball','wing','peak','trophy','crown'],curiosidades:['eye','book','compass','atom','crystal'],gaming:['circuit','bolt','swords','crystal','phoenix'],mundo:['compass','globe','wing','globe','star'],progressao:['shield','peak','crystal','wing','crown'],competicao:['swords','shield','bolt','trophy','crown'],streaks:['flame','bolt','flame','phoenix','phoenix'],precisao:['eye','compass','crystal','eye','star'],distrito:['tower','shield','compass','crown','phoenix'],exclusivo:['star','shield','trophy','crown','phoenix'],conquistas:['star','peak','crystal','trophy','phoenix'],vip:['crystal','wing','star','crown','phoenix'],jornada:['compass','peak','wing','crown','star'],geral:['shield','compass','star','crown','phoenix']}
const tierMap:Record<string,number>={Comum:0,Raro:1,'Épico':2,'Lendário':3,'Mítico':4}
export function titleArt(id:string,label:string,category:string,rarity:string):TitleArt{
 let seed=2166136261;for(const c of id)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0
 const tier=tierMap[rarity]??0,word=label.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 let motif=(groups[category]||groups.geral)[tier]
 if(/conquistador|cavaleiro|guerreiro|duelista/.test(word))motif='swords'
 else if(/lenda de portugal|lenda viva|eterno/.test(word))motif='phoenix'
 else if(/imperador|\brei\b|coroa/.test(word))motif='crown'
 else if(/campeao|vencedor|vitorias/.test(word))motif='trophy'
 else if(/navegador|cartografo|viajante/.test(word))motif='compass'
 else if(/quantico|cientista|genio da ciencia/.test(word))motif='atom'
 else if(/fadista|maestro|musical/.test(word))motif='music'
 else if(/fundador|pioneiro/.test(word))motif='star'
 const hue=(seed%360),variant=seed%9
 const light=tier===4?'#ffe9a7':tier===3?'#ffcd70':tier===2?'#e4b7ff':tier===1?'#a1efff':'#e0e9ed'
 const accent=motif==='phoenix'?'#ff6638':motif==='swords'?'#6fdcbb':`hsl(${hue} 92% 61%)`
 const dark=`hsl(${hue} 42% 10%)`
 return {seed,motif,tier,light,accent,dark,duration:3.4+(seed%23)/10,edition:['FORJADO','PRISMA','ASCENSÃO','RELIQUIA REAL','ARTEFACTO MÍTICO'][tier],variant}
}
