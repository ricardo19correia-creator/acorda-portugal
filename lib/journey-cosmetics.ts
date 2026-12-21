import { JOURNEY_FINAL_ARENA_ID, JOURNEY_MAX, MASTERY_CATEGORIES } from './journey'
import { getMeritArena, meritPoster } from './merit-arenas'
export const JOURNEY_FRAMES = [
  ...MASTERY_CATEGORIES.flatMap(([slug,name,,color],i)=>[
    {id:'frame_mastery_'+slug+'_rare',name:'Guardião — '+name,color,rarity:'Raro' as const,type:['azulejo','water','crystal','nature','ice','cyber'][i%6],condition:'Maestria 7 · '+name},
    {id:'frame_mastery_'+slug+'_epic',name:'Campeão — '+name,color,rarity:'Épico' as const,type:['royal','solar','dragon','armillary','cosmic','plasma'][i%6],condition:'Maestria 8 · '+name},
  ]),
  ...[100,300,500,700,900].map((n,i)=>({id:'frame_journey_'+n,name:'Legado Nacional '+n,color:['#55e6bd','#65b6ff','#bc8cff','#f8c963','#ff856a'][i],rarity:'Lendário' as const,type:['armillary','cosmic','royal','dragon','solar'][i],condition:'Jornada · nível '+n})),
]
export const JOURNEY_TITLES = [
  ...MASTERY_CATEGORIES.map(([slug,name])=>({id:'title_mastery_'+slug,name:'Mestre — '+name,condition:'Maestria 9 · '+name})),
  ...[200,400,600,800].map((n,i)=>({id:'title_journey_'+n,name:['Guardião da Jornada','Comendador Nacional','Símbolo da Nação','Imortal da Jornada'][i],condition:'Jornada · nível '+n})),
]
export const JOURNEY_ARENAS = [
  ...MASTERY_CATEGORIES.map(([slug,name,icon,color])=>({id:'arena_mastery_'+slug,name:'Santuário — '+name,icon,color,condition:'Maestria 10 · '+name,image:meritPoster(slug),design:getMeritArena('arena_mastery_'+slug)!})),
  {id:JOURNEY_FINAL_ARENA_ID,name:'Trono da Nação',icon:'👑',color:'#f9d376',condition:'Jornada · nível '+JOURNEY_MAX,image:meritPoster('trono'),design:getMeritArena(JOURNEY_FINAL_ARENA_ID)!},
]
