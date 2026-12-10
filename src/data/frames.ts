import { JOURNEY_FRAMES } from '@/lib/journey-cosmetics'
export type FrameRarity = 'Raro' | 'Épico' | 'Lendário' | 'Mítico';

export interface AnimatedFrame {
  id: string;
  slug: string;
  name: string;
  description: string;
  price: number;
  isExclusive?: boolean;
  priceCoins: number;
  rarity: FrameRarity;
  type: string;
  categoryKey: 'elemental' | 'cosmico' | 'real' | 'lusitano' | 'especial';
  categoryTitle: string;
  accentColor: string;
  secondaryColor?: string;
  cssClass?: string;
  story?: string;
  badge?: string;
  badgeColor?: string;
}

export function getFrameRarityBadge(rarity: FrameRarity): string {
  switch (rarity) {
    case 'Mítico':
      return 'bg-gradient-to-r from-red-600 via-pink-600 to-purple-600 text-white border-pink-400/80 shadow-[0_0_15px_rgba(236,72,153,0.5)] animate-pulse font-black';
    case 'Lendário':
      return 'bg-amber-500/25 text-amber-300 border-amber-500/60 shadow-[0_0_12px_rgba(245,158,11,0.4)] font-black';
    case 'Épico':
      return 'bg-purple-500/25 text-purple-300 border-purple-500/60 shadow-[0_0_10px_rgba(168,85,247,0.35)] font-black';
    case 'Raro':
    default:
      return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50 shadow-[0_0_8px_rgba(6,182,212,0.3)] font-bold';
  }
}

/**
 * 🇵🇹 COLEÇÃO OFICIAL DE MOLDURAS VIVAS (SSOT)
 * 
 * Coleção elemental e futurista: 20 molduras animadas.
 */
export const ANIMATED_FRAMES: AnimatedFrame[] = [
  {
    "id": "frame_inferno_solar",
    "slug": "inferno_solar",
    "name": "Inferno Solar",
    "description": "Labaredas vivas e brasas incandescentes",
    "price": 2500,
    "priceCoins": 2500,
    "rarity": "Raro",
    "type": "fire",
    "categoryKey": "elemental",
    "categoryTitle": "Elemental",
    "accentColor": "#ff4500",
    "secondaryColor": "#ffdf78"
  },
  {
    "id": "frame_ondas_atlantico",
    "slug": "ondas_atlantico",
    "name": "Ondas do Atlântico",
    "description": "Cristas oceânicas em movimento",
    "price": 2500,
    "priceCoins": 2500,
    "rarity": "Raro",
    "type": "water",
    "categoryKey": "elemental",
    "categoryTitle": "Elemental",
    "accentColor": "#008bcc",
    "secondaryColor": "#b9ffff"
  },
  {
    "id": "frame_furia_trovao",
    "slug": "furia_trovao",
    "name": "Fúria do Trovão",
    "description": "Arcos elétricos pulsantes",
    "price": 2500,
    "priceCoins": 2500,
    "rarity": "Raro",
    "type": "lightning",
    "categoryKey": "elemental",
    "categoryTitle": "Elemental",
    "accentColor": "#476dff",
    "secondaryColor": "#e1faff"
  },
  {
    "id": "frame_zero_absoluto",
    "slug": "zero_absoluto",
    "name": "Zero Absoluto",
    "description": "Estilhaços de gelo flutuantes",
    "price": 2500,
    "priceCoins": 2500,
    "rarity": "Raro",
    "type": "ice",
    "categoryKey": "elemental",
    "categoryTitle": "Elemental",
    "accentColor": "#69d9ff",
    "secondaryColor": "#f1ffff"
  },
  {
    "id": "frame_fornalha_magma",
    "slug": "fornalha_magma",
    "name": "Fornalha de Magma",
    "description": "Basalto e lava incandescente",
    "price": 5000,
    "priceCoins": 5000,
    "rarity": "Épico",
    "type": "magma",
    "categoryKey": "elemental",
    "categoryTitle": "Elemental",
    "accentColor": "#ff3d14",
    "secondaryColor": "#ffc247"
  },
  {
    "id": "frame_nebulosa_estelar",
    "slug": "nebulosa_estelar",
    "name": "Nebulosa Estelar",
    "description": "Energia orbital e poeira estelar",
    "price": 5000,
    "priceCoins": 5000,
    "rarity": "Épico",
    "type": "cosmic",
    "categoryKey": "cosmico",
    "categoryTitle": "Cósmico",
    "accentColor": "#993cff",
    "secondaryColor": "#ffd6ff"
  },
  {
    "id": "frame_floresta_viva",
    "slug": "floresta_viva",
    "name": "Floresta Viva",
    "description": "Folhas e energia esmeralda",
    "price": 5000,
    "priceCoins": 5000,
    "rarity": "Épico",
    "type": "nature",
    "categoryKey": "elemental",
    "categoryTitle": "Elemental",
    "accentColor": "#21a95b",
    "secondaryColor": "#d9ff80"
  },
  {
    "id": "frame_vazio_abissal",
    "slug": "vazio_abissal",
    "name": "Vazio Abissal",
    "description": "Arcos de matéria escura",
    "price": 5000,
    "priceCoins": 5000,
    "rarity": "Épico",
    "type": "void",
    "categoryKey": "cosmico",
    "categoryTitle": "Cósmico",
    "accentColor": "#6623c9",
    "secondaryColor": "#e08aff"
  },
  {
    "id": "frame_ouro_navegadores",
    "slug": "ouro_navegadores",
    "name": "Ouro dos Navegadores",
    "description": "Ornamentos de ouro e energia náutica",
    "price": 5000,
    "priceCoins": 5000,
    "rarity": "Épico",
    "type": "armillary",
    "categoryKey": "lusitano",
    "categoryTitle": "Lusitano",
    "accentColor": "#bd8124",
    "secondaryColor": "#fff0a1"
  },
  {
    "id": "frame_granito_titan",
    "slug": "granito_titan",
    "name": "Titã de Granito",
    "description": "Fragmentos de rocha suspensos",
    "price": 5000,
    "priceCoins": 5000,
    "rarity": "Épico",
    "type": "rock",
    "categoryKey": "elemental",
    "categoryTitle": "Elemental",
    "accentColor": "#646d80",
    "secondaryColor": "#d1e1e9"
  },
  {
    "id": "frame_cristal_quantico",
    "slug": "cristal_quantico",
    "name": "Cristal Quântico",
    "description": "Cristais prismáticos",
    "price": 10000,
    "priceCoins": 10000,
    "rarity": "Lendário",
    "type": "crystal",
    "categoryKey": "cosmico",
    "categoryTitle": "Cósmico",
    "accentColor": "#a33bff",
    "secondaryColor": "#7afff4"
  },
  {
    "id": "frame_cyber_lisboa",
    "slug": "cyber_lisboa",
    "name": "Cyber Lisboa 2077",
    "description": "Circuitos de néon futuristas",
    "price": 10000,
    "priceCoins": 10000,
    "rarity": "Lendário",
    "type": "cyber",
    "categoryKey": "lusitano",
    "categoryTitle": "Lusitano",
    "accentColor": "#00e8b3",
    "secondaryColor": "#f8e98b"
  },
  {
    "id": "frame_plasma_rubro",
    "slug": "plasma_rubro",
    "name": "Plasma Rubro",
    "description": "Descargas de plasma carmesim",
    "price": 10000,
    "priceCoins": 10000,
    "rarity": "Lendário",
    "type": "plasma",
    "categoryKey": "especial",
    "categoryTitle": "Especial",
    "accentColor": "#e60046",
    "secondaryColor": "#ffc5ee"
  },
  {
    "id": "frame_tempestade_acores",
    "slug": "tempestade_acores",
    "name": "Tempestade dos Açores",
    "description": "Ondas e energia de tempestade",
    "price": 10000,
    "priceCoins": 10000,
    "rarity": "Lendário",
    "type": "storm",
    "categoryKey": "lusitano",
    "categoryTitle": "Lusitano",
    "accentColor": "#285ed6",
    "secondaryColor": "#c8faff"
  },
  {
    "id": "frame_veneno_neon",
    "slug": "veneno_neon",
    "name": "Veneno Néon",
    "description": "Circuitos de energia tóxica",
    "price": 10000,
    "priceCoins": 10000,
    "rarity": "Lendário",
    "type": "toxic",
    "categoryKey": "especial",
    "categoryTitle": "Especial",
    "accentColor": "#7ed900",
    "secondaryColor": "#eaff9b"
  },
  {
    "id": "frame_coroa_imperial",
    "slug": "coroa_imperial",
    "name": "Coroa Imperial",
    "description": "Coroas metálicas e joias luminosas",
    "price": 10000,
    "priceCoins": 10000,
    "rarity": "Lendário",
    "type": "royal",
    "categoryKey": "real",
    "categoryTitle": "Real",
    "accentColor": "#b78722",
    "secondaryColor": "#fff3c4"
  },
  {
    "id": "frame_azulejo_ancestral",
    "slug": "azulejo_ancestral",
    "name": "Azulejo Ancestral",
    "description": "Ornamentos azuis e brancos",
    "price": 20000,
    "priceCoins": 20000,
    "rarity": "Mítico",
    "type": "azulejo",
    "categoryKey": "lusitano",
    "categoryTitle": "Lusitano",
    "accentColor": "#1e50a2",
    "secondaryColor": "#fff8df"
  },
  {
    "id": "frame_dragao_lusitano",
    "slug": "dragao_lusitano",
    "name": "Dragão Lusitano",
    "description": "Espinhos de metal e rubis",
    "price": 20000,
    "priceCoins": 20000,
    "rarity": "Mítico",
    "type": "dragon",
    "categoryKey": "lusitano",
    "categoryTitle": "Lusitano",
    "accentColor": "#bf142d",
    "secondaryColor": "#ffd46a"
  },
  {
    "id": "frame_eclipse_total",
    "slug": "eclipse_total",
    "name": "Eclipse Total",
    "description": "Halo de energia sombria",
    "price": 20000,
    "priceCoins": 20000,
    "rarity": "Mítico",
    "type": "void",
    "categoryKey": "cosmico",
    "categoryTitle": "Cósmico",
    "accentColor": "#5e54a4",
    "secondaryColor": "#ffb44c"
  },
  {
    "id": "frame_sol_eterno",
    "slug": "sol_eterno",
    "name": "Sol Eterno",
    "description": "Chamas solares e partículas douradas",
    "price": 20000,
    "priceCoins": 20000,
    "rarity": "Mítico",
    "type": "solar",
    "categoryKey": "cosmico",
    "categoryTitle": "Cósmico",
    "accentColor": "#ff9900",
    "secondaryColor": "#fff8ce"
  }
  ,{
    id:'frame_maestria_esmeralda',slug:'maestria_esmeralda',name:'Maestria Esmeralda',description:'Cristais facetados e folhas de energia esmeralda',
    price:20000,priceCoins:20000,rarity:'Raro',type:'nature',categoryKey:'elemental',categoryTitle:'Elemental',accentColor:'#1fbd78',secondaryColor:'#c9ffea'
  },{
    id:'frame_tempestade_real',slug:'tempestade_real',name:'Tempestade Real',description:'Cristais de safira, metal real e descargas elétricas',
    price:20000,priceCoins:20000,rarity:'Épico',type:'lightning',categoryKey:'real',categoryTitle:'Real',accentColor:'#427bff',secondaryColor:'#d0edff'
  }
];

/**
 * Dicionário de Mapeamento e Retrocompatibilidade
 * Mapeia IDs para os seus respetivos identificadores canónicos quando existirem molduras ativas.
 */
ANIMATED_FRAMES.push(...JOURNEY_FRAMES.map(f => ({
  id:f.id,slug:f.id,name:f.name,description:f.condition,price:0,priceCoins:0,isExclusive:true,
  rarity:f.rarity,type:f.type,categoryKey:'especial' as const,categoryTitle:'Maestria e Jornada',
  accentColor:f.color,secondaryColor:'#f6df9e',
})))

export const FRAME_ALIASES: Record<string, string> = {};

export function getFrameById(id?: string | null): AnimatedFrame | undefined {
  if (!id || id === 'default') return undefined;
  const canonicalId = FRAME_ALIASES[id] || id;
  return ANIMATED_FRAMES.find((f) => f.id === canonicalId);
}
