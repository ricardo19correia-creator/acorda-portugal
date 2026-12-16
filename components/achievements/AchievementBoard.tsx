'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Award, BookOpen, CheckCircle2, ChevronRight, Coins, Crown,
  Flame, Gamepad2, Gift, LockKeyhole, MapPin,
  RefreshCw, Search, ShieldCheck, Smile, Swords, Target, Wallet, X,
} from 'lucide-react'
import { AidArtwork } from '@/components/aid-artwork'
import { ACHIEVEMENTS_LIST, type AchievementItem, type AchievementCategory } from '@/data/achievements'
import type { AchievementStatus } from '@/lib/achievement-progress'
import type { useAchievements } from '@/hooks/use-achievements'
import s from './AchievementBoard.module.css'

type State = ReturnType<typeof useAchievements>
type StatusFilter = 'all' | 'ready' | 'locked' | 'claimed'
type Entry = { item: AchievementItem; status?: AchievementStatus }
const fmt = (n: number) => new Intl.NumberFormat('pt-PT').format(n)
const normalized = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const themes = [
  { id: 'todas', label: 'Todos os temas' },
  { id: 'geral', label: 'Geral e níveis', icon: Award, image: '/images/categories/portugal.webp', tone: 'gold' },
  { id: 'duelos', label: 'Duelos 1v1', icon: Swords, image: '/images/categories/futebol-portugues.webp', tone: 'red' },
  { id: 'sequencias', label: 'Sequências', icon: Flame, image: '/images/categories/desporto.webp', tone: 'gold' },
  { id: 'categorias', label: 'Conhecimento', icon: BookOpen, image: '/images/categories/historia.webp', tone: 'green' },
  { id: 'distritos', label: 'Distritos', icon: MapPin, image: '/images/categories/geografia.webp', tone: 'green' },
  { id: 'economia', label: 'Economia e cofre', icon: Wallet, image: '/images/vault/armilar-vault.webp', tone: 'gold' },
  { id: 'maluco', label: 'Modo Maluco', icon: Smile, image: '/images/categories/modo-maluco.webp', tone: 'purple' },
  { id: 'especiais', label: 'Prestígio nacional', icon: Crown, image: '/images/ranking/territorial-atlas-v2.webp', tone: 'gold' },
] as const

/** Each permanent achievement ID has its own original vector trophy silhouette. */
const trophyMotifs: Record<string, readonly [string,string,string]> = {
  "ach_primeiros_passos": [
    "#55f0c4",
    "M19 77 44 31 51 44 65 21 86 77Z M33 67 44 47 50 58 61 39 75 67Z",
    "M17 81H88 M43 22V12 M36 17H50"
  ],
  "ach_aprendiz_lusitano": [
    "#63d6ff",
    "M12 26Q33 18 49 32Q67 18 88 26V73Q65 67 50 82Q34 68 12 73Z M18 32V65Q34 60 46 72V38Q33 28 18 32Z M54 38V72Q68 60 82 65V32Q66 28 54 38Z",
    "M25 42 39 45 M25 50 39 54 M61 45 75 42 M61 54 75 50 M50 15V24 M45 19H55"
  ],
  "ach_sabio_nacao": [
    "#bb8cff",
    "M50 10 69 21 79 42 72 61 59 69 59 84H41V69L28 61 21 42 31 21Z M50 23 37 31 33 44 40 56 50 62 60 56 67 44 63 31Z",
    "M50 29V57 M35 43H65 M40 32 60 53 M60 32 40 53 M39 91H61"
  ],
  "ach_mestre_supremo": [
    "#ffc85e",
    "M14 29 33 48 50 15 67 48 86 29 75 76H25Z M32 65H68L74 44 64 56 50 32 36 56 26 44Z",
    "M25 83H75 M50 48 56 57 50 66 44 57Z M11 22 17 16 23 22 M77 22 83 16 89 22"
  ],
  "ach_nivel_5": [
    "#45f0d7",
    "M16 73 50 39 84 73 73 84 50 61 27 84Z M16 43 50 9 84 43 73 54 50 31 27 54Z",
    "M50 3V0 M9 64 3 70 M91 64 97 70"
  ],
  "ach_nivel_10": [
    "#ffc66d",
    "M50 5 61 34 92 36 68 56 76 87 50 70 24 87 32 56 8 36 39 34Z M50 25 44 44 26 46 41 57 36 73 50 64 64 73 59 57 74 46 56 44Z",
    "M50 39V61 M41 50H59 M15 20 24 29 M85 20 76 29"
  ],
  "ach_primeiro_duelo": [
    "#ff7970",
    "M20 12 30 18 67 60 60 67 18 30 12 20Z M80 12 88 20 82 30 40 67 33 60 70 18Z M56 72 72 56 78 62 70 70 84 84 77 91 63 77 55 85 49 79Z M44 72 28 56 22 62 30 70 16 84 23 91 37 77 45 85 51 79Z",
    "M24 24 53 53 M76 24 47 53"
  ],
  "ach_gladiador_iberico": [
    "#ffb16e",
    "M50 9 86 22 80 59Q73 80 50 91Q27 80 20 59L14 22Z M50 23 27 31 32 56Q38 70 50 78Q62 70 68 56L73 31Z",
    "M50 28V73 M32 49H68 M38 38 62 62 M62 38 38 62"
  ],
  "ach_terror_dos_duelos": [
    "#ff426d",
    "M16 35 33 17 50 25 67 17 84 35 78 65 65 76 65 87H35V76L22 65Z M29 43 43 47 39 59 27 53Z M71 43 57 47 61 59 73 53Z M50 57 44 68 56 68Z",
    "M39 77V86 M50 77V86 M61 77V86 M20 30 10 20 M80 30 90 20"
  ],
  "ach_rei_da_arena": [
    "#ffce70",
    "M10 80V29H25V39H34V18H44V29H56V18H66V39H75V29H90V80H61V58Q50 44 39 58V80Z M22 48V67H30V48Z M70 48V67H78V48Z",
    "M12 86H88 M44 9H56 M50 4V14"
  ],
  "ach_aquecimento_streak": [
    "#ffb555",
    "M53 8Q55 27 73 41Q88 60 72 78Q61 91 43 88Q18 84 21 60Q22 47 35 34Q30 54 42 56Q51 40 53 8Z M50 58Q39 70 43 78Q50 84 57 78Q64 70 50 58Z",
    "M14 37 21 29 M82 24 87 15"
  ],
  "ach_em_chamas_streak": [
    "#ff714a",
    "M50 5 63 35 79 22 79 48 92 62 78 84 50 94 22 84 8 62 21 48 21 22 37 35Z M50 32 41 55 26 50 34 74 50 84 66 74 74 50 59 55Z",
    "M50 51 45 68 55 68Z"
  ],
  "ach_imparavel_streak": [
    "#61eaff",
    "M54 5 15 56H45L37 94 86 39H57L69 5Z M51 23 30 49H53L49 68 70 46H48Z",
    "M10 32H27 M73 72H90 M8 77H25 M78 19H92"
  ],
  "ach_perfeicao_streak": [
    "#edc9ff",
    "M50 7 70 24 91 50 70 76 50 93 30 76 9 50 30 24Z M50 22 28 50 50 78 72 50Z M50 32 60 50 50 68 40 50Z",
    "M9 50H28 M72 50H91 M30 24 50 32 70 24 M30 76 50 68 70 76"
  ],
  "ach_historiador_patria": [
    "#e8c28c",
    "M8 32 50 9 92 32V40H8Z M14 76H86V88H14Z M22 44H33V72H22Z M44 44H56V72H44Z M67 44H78V72H67Z",
    "M20 34H80 M50 18 43 30H57Z M8 92H92"
  ],
  "ach_navegador_sagres": [
    "#68caff",
    "M11 68H88L76 85H26Z M48 9 19 61H48Z M56 16V61H83Z M48 9H53V68H48Z",
    "M7 93Q18 88 29 93T51 93T73 93T95 93 M61 11 67 6 M33 13 27 7"
  ],
  "ach_campeao_nacional": [
    "#73f2b4",
    "M50 9A41 41 0 1 1 49.9 9Z M50 24 65 35 59 54H41L35 35Z M50 13 35 35 17 39 M90 39 65 35 M59 54 74 77 87 66 M41 54 26 77 13 66 M50 90 50 72 26 77 M50 72 74 77Z",
    "M50 4V0 M5 50H0 M95 50H100"
  ],
  "ach_guardiao_tradicoes": [
    "#f3a5c4",
    "M30 12Q18 32 24 45L14 59Q4 75 20 86Q39 98 50 79L60 61Q72 58 76 43L85 14 74 10 64 38Q55 43 49 35L41 40Q35 35 42 19Z M26 63A9 9 0 1 0 26 81A9 9 0 1 0 26 63Z",
    "M31 70 73 16 M34 73 77 18 M69 8 87 15"
  ],
  "ach_alma_lusitana": [
    "#58e2ab",
    "M50 13 59 29 77 29 70 46 80 62 61 65 50 85 39 65 20 62 30 46 23 29 41 29Z M50 30 64 47 50 69 36 47Z",
    "M50 4V96 M4 49H96 M17 17 83 83 M83 17 17 83"
  ],
  "ach_orgulho_distrital": [
    "#46dccc",
    "M50 10A29 29 0 0 1 79 39Q79 55 50 88Q21 55 21 39A29 29 0 0 1 50 10Z M50 24A15 15 0 1 0 50 54A15 15 0 1 0 50 24Z",
    "M11 84Q50 99 89 84 M17 76H31 M69 76H83"
  ],
  "ach_explorador_regional": [
    "#61cfff",
    "M8 23 35 12 65 23 92 12V77L65 88 35 77 8 88Z M16 29V77L31 71V22Z M39 22V70L61 78V31Z M69 29V77L84 71V23Z",
    "M24 44 47 57 72 43 M24 39V49 M19 44H29 M72 38V48 M67 43H77"
  ],
  "ach_unificador_portugal": [
    "#65f2a4",
    "M43 7 58 9 59 20 68 27 62 40 69 49 60 57 61 73 54 89 38 94 30 82 35 66 29 54 35 39 31 29 38 20Z M43 19 41 32 45 42 40 55 45 67 41 81 49 82 52 70 50 55 57 47 51 37 56 28 49 23Z M8 61H19V68H8Z M77 76H90V83H77Z",
    "M17 65 36 56 M60 70 83 80 M17 36 31 29"
  ],
  "ach_poupador_nacional": [
    "#e7b66c",
    "M50 13Q85 13 85 27V72Q85 86 50 86Q15 86 15 72V27Q15 13 50 13Z M50 20Q23 20 23 27Q23 34 50 34Q77 34 77 27Q77 20 50 20Z",
    "M19 42Q50 56 81 42 M19 56Q50 70 81 56 M19 70Q50 84 81 70 M50 23V32"
  ],
  "ach_barao_portugal": [
    "#ffd475",
    "M17 35 26 17H74L83 35V81H17Z M25 42V73H75V42Z M26 29H74Z M43 47H57V64H43Z",
    "M12 86H88 M26 18 18 35 M74 18 82 35 M50 51V60"
  ],
  "ach_magnata_supremo": [
    "#75edff",
    "M26 14H74L94 40 50 91 6 40Z M26 22 18 36H39L42 22Z M58 22 61 36H82L74 22Z M34 44 50 73 66 44Z",
    "M6 40H94 M26 14 39 40 50 91 M74 14 61 40 50 91 M50 14V40"
  ],
  "ach_primeira_loucura": [
    "#be91ff",
    "M13 18Q50 5 87 18V58Q78 83 50 93Q22 83 13 58Z M25 39 39 32 46 48 29 51Z M75 39 61 32 54 48 71 51Z M30 64Q50 79 70 64L61 80 39 80Z",
    "M50 16V26 M18 12 8 5 M82 12 92 5"
  ],
  "ach_mestre_do_caos": [
    "#f49bff",
    "M50 8Q85 8 88 39Q91 67 66 79Q41 92 22 74Q5 58 16 36Q27 15 51 23Q73 30 70 49Q67 67 49 66Q32 65 33 50Q34 39 46 40L46 49Q41 49 42 53Q47 59 55 53Q64 43 50 34Q33 28 25 42Q15 59 34 72Q55 87 76 65Q95 45 75 26Q64 16 50 17Z",
    "M50 1V7 M94 50H100 M5 83 15 76"
  ],
  "ach_loucura_suprema": [
    "#ff77c8",
    "M50 5 64 28 88 17 80 43 96 58 70 64 76 90 50 78 24 90 30 64 4 58 20 43 12 17 36 28Z M50 32 70 49 62 72 38 72 30 49Z M39 46H45V53H39Z M55 46H61V53H55Z",
    "M39 61Q50 68 61 61 M50 10V21"
  ],
  "ach_membro_fundador": [
    "#ffdb93",
    "M50 7 85 22 85 56 50 93 15 56 15 22Z M50 20 28 30 28 52 50 76 72 52 72 30Z M50 28 56 43 69 44 59 54 63 67 50 60 37 67 41 54 31 44 44 43Z",
    "M11 18 5 12 M89 18 95 12 M50 1V7"
  ],
  "ach_top10_nacional": [
    "#a5eaff",
    "M25 12H75V42Q75 66 55 70V79H72V90H28V79H45V70Q25 66 25 42Z M13 19H25V29H19Q19 45 28 48V57Q7 49 7 27Z M75 19H87L93 27Q93 49 72 57V48Q81 45 81 29H75Z",
    "M36 29 41 25V52 M36 52H46 M57 25Q65 25 65 39T57 53Q49 53 49 39T57 25Z"
  ],
  "ach_rei_portugal": [
    "#ffe1a0",
    "M8 24 29 39 50 7 71 39 92 24 80 73H20Z M25 80H75V91H25Z M50 29 62 48 50 65 38 48Z",
    "M50 0V7 M4 20 8 14 12 20 M88 20 92 14 96 20 M23 68H77"
  ],
  "ach_nivel_15": [
    "#77c8f8",
    "M20 15H79Q93 15 88 29L81 35V81H31Q12 81 12 67Q12 55 20 51Z M27 23V58Q17 58 20 67Q22 74 31 73H73V29Q73 25 75 23Z",
    "M35 32H65 M35 42H65 M35 52H60 M35 62H55 M80 35H90"
  ],
  "ach_nivel_21": [
    "#d9b4ff",
    "M50 4 66 25 89 26 79 50 90 73 65 76 50 96 35 76 10 73 21 50 11 26 34 25Z M50 17 63 38 78 39 68 50 78 61 62 62 50 82 38 62 22 61 32 50 22 39 37 38Z M50 36 61 50 50 64 39 50Z",
    "M50 0V4 M50 96V100 M0 50H10 M90 50H100"
  ],
  "ach_duelos_100": [
    "#ff9b72",
    "M50 8Q86 8 86 48V65L72 82H60V62L50 57 40 62V82H28L14 65V48Q14 8 50 8Z M24 42 43 49 40 57 24 52Z M76 42 57 49 60 57 76 52Z",
    "M50 8V35 M32 15 39 35 M68 15 61 35 M20 88H80"
  ],
  "ach_atualidade": [
    "#5be7f8",
    "M13 17H78V27H91V76Q91 87 80 87H22Q13 87 13 77Z M22 26V76H69V26Z M78 35V76Q78 80 82 80V35Z M29 34H62V48H29Z",
    "M29 56H62 M29 64H62 M29 72H52 M35 40H56"
  ],
  "ach_politica": [
    "#8bdfb8",
    "M9 35 50 11 91 35V44H9Z M19 48H30V78H19Z M44 48H56V78H44Z M70 48H81V78H70Z M12 81H88V91H12Z",
    "M50 17V33 M38 25H62 M22 38H78"
  ],
  "ach_ciencia": [
    "#68f3ff",
    "M39 8H61V17H57V41L80 78Q87 91 70 91H30Q13 91 20 78L43 41V17H39Z M49 20V43L29 78Q25 82 33 82H67Q75 82 71 78L51 43V20Z",
    "M34 66Q44 59 50 66T66 66 M42 76H48 M57 71H62 M17 27 27 22 M77 22 87 27"
  ],
  "ach_empresas": [
    "#6ff0b2",
    "M13 80V49H29V80Z M36 80V33H52V80Z M59 80V17H75V80Z M82 80V7H93V80Z M9 85H96V92H9Z",
    "M10 36 30 24 49 30 75 6 M66 6H75V15"
  ],
  "ach_personalidades": [
    "#f1b6ff",
    "M50 13A19 19 0 1 1 49.9 13Z M20 80Q20 51 50 51Q80 51 80 80Z M11 91H89V96H11Z",
    "M50 5V0 M20 19 10 12 M80 19 90 12 M8 49H17 M83 49H92 M40 61 50 74 60 61"
  ],
  "ach_mundo": [
    "#64d6ff",
    "M50 9A41 41 0 1 1 49.9 9Z M50 18A32 32 0 1 0 50 82A32 32 0 1 0 50 18Z",
    "M50 18Q20 50 50 82Q80 50 50 18 M18 50H82 M25 32Q50 40 75 32 M25 68Q50 60 75 68 M50 9V91"
  ],
  "ach_visual": [
    "#a2edff",
    "M5 50Q50 1 95 50Q50 99 5 50Z M17 50Q50 17 83 50Q50 83 17 50Z M50 31A19 19 0 1 1 49.9 31Z M50 39A11 11 0 1 0 50 61A11 11 0 1 0 50 39Z",
    "M50 8V18 M50 82V92 M4 34 11 40 M96 34 89 40"
  ],
  "ach_cofre_7": [
    "#f9d078",
    "M12 16H88V87H12Z M20 24V79H80V24Z M50 31A21 21 0 1 1 49.9 31Z M50 39A13 13 0 1 0 50 65A13 13 0 1 0 50 39Z",
    "M50 31V73 M29 52H71 M35 37 65 67 M65 37 35 67 M16 29H23 M16 71H23"
  ],
  "vault": [
    "#72f4d0",
    "M50 5 84 18 95 50 84 82 50 95 16 82 5 50 16 18Z M50 15 23 26 15 50 23 74 50 85 77 74 85 50 77 26Z M50 25A25 25 0 1 1 49.9 25Z M50 33A17 17 0 1 0 50 67A17 17 0 1 0 50 33Z",
    "M50 25V75 M25 50H75 M32 32 68 68 M68 32 32 68 M50 0V5 M50 95V100"
  ]
}

// Hand-drawn, independent stage illustrations: one scene per permanent achievement ID.
const trophyScenes: Record<string, readonly [string, string, string, string]> = {
  "ach_primeiros_passos": [
    "#063e43",
    "rise",
    "M0 148 45 93 71 123 108 60 146 125 205 72 260 121 320 66V188H0Z",
    "M30 150 53 130 74 143 96 114 M235 143 257 121 280 137 305 105"
  ],
  "ach_aprendiz_lusitano": [
    "#173966",
    "pages",
    "M15 143V53Q45 40 77 57V145 M243 145V57Q275 40 305 53V143 M24 62H67 M24 77H67 M24 92H67 M253 62H296 M253 77H296 M253 92H296",
    "M23 127 48 109 71 122 M251 126 271 106 296 120"
  ],
  "ach_sabio_nacao": [
    "#302052",
    "orbit",
    "M20 88 47 37 81 72 54 130 20 88 M239 72 273 37 300 88 266 130 239 72 M47 37 54 130 M20 88 81 72 M273 37 266 130 M239 72 300 88",
    "M15 25 46 15 75 29 M245 29 274 15 305 25"
  ],
  "ach_mestre_supremo": [
    "#53351b",
    "crown",
    "M0 160V74L24 45 48 74V160 M57 160V46L79 17 101 46V160 M219 160V46L241 17 263 46V160 M272 160V74L296 45 320 74V160",
    "M12 84H37 M66 60H91 M229 60H254 M283 84H308"
  ],
  "ach_nivel_5": [
    "#073e43",
    "rise",
    "M0 163H42V130H73V99H105V67 M320 163H278V130H247V99H215V67",
    "M13 105 48 70 83 105 M237 105 272 70 307 105"
  ],
  "ach_nivel_10": [
    "#513e1e",
    "stars",
    "M36 17 44 38 67 39 49 53 55 75 36 62 17 75 23 53 5 39 28 38Z M284 17 292 38 315 39 297 53 303 75 284 62 265 75 271 53 253 39 276 38Z",
    "M15 130 48 101 79 133 M241 133 272 101 305 130"
  ],
  "ach_primeiro_duelo": [
    "#4e1723",
    "clash",
    "M0 145 38 111 75 132 95 105 M320 145 282 111 245 132 225 105 M14 16 84 85 M306 16 236 85",
    "M18 45 57 84 47 94 8 55Z M302 45 263 84 273 94 312 55Z"
  ],
  "ach_gladiador_iberico": [
    "#53301c",
    "forge",
    "M0 154V60L38 35 76 60V112L38 143Z M320 154V60L282 35 244 60V112L282 143Z",
    "M38 52V119 M12 80H65 M282 52V119 M255 80H308"
  ],
  "ach_terror_dos_duelos": [
    "#430e24",
    "storm",
    "M0 155 29 91 49 118 72 57 93 119 M320 155 291 91 271 118 248 57 227 119 M0 20 44 34 31 51 77 66 M320 20 276 34 289 51 243 66",
    "M12 123 42 100 76 123 M244 123 278 100 308 123"
  ],
  "ach_rei_da_arena": [
    "#51301b",
    "crown",
    "M0 151V55H19V36H37V55H55V36H73V55H94V151 M226 151V55H247V36H265V55H283V36H301V55H320V151 M22 150V104Q47 75 72 104V150 M248 150V104Q273 75 298 104V150",
    "M0 75H94 M226 75H320"
  ],
  "ach_aquecimento_streak": [
    "#632617",
    "embers",
    "M0 164Q9 116 38 94Q29 133 54 138Q71 118 71 76Q109 129 92 164 M320 164Q311 116 282 94Q291 133 266 138Q249 118 249 76Q211 129 228 164",
    "M8 152Q30 127 42 151 M278 151Q290 127 312 152"
  ],
  "ach_em_chamas_streak": [
    "#65161c",
    "forge",
    "M0 168Q9 110 34 72Q27 112 49 121Q62 87 73 43Q110 111 103 168 M320 168Q311 110 286 72Q293 112 271 121Q258 87 247 43Q210 111 217 168",
    "M10 159 32 132 45 151 68 108 87 159 M233 159 252 108 275 151 288 132 310 159"
  ],
  "ach_imparavel_streak": [
    "#10355f",
    "storm",
    "M0 19 53 52 22 79 82 109 49 151 M320 19 267 52 298 79 238 109 271 151",
    "M8 43H41 M6 98H55 M279 43H312 M265 98H314"
  ],
  "ach_perfeicao_streak": [
    "#392b65",
    "stars",
    "M8 80 46 25 83 80 46 135Z M237 80 274 25 312 80 274 135Z M8 80H83 M46 25V135 M237 80H312 M274 25V135",
    "M20 21 24 31 34 35 24 39 20 49 16 39 6 35 16 31Z M300 21 304 31 314 35 304 39 300 49 296 39 286 35 296 31Z"
  ],
  "ach_historiador_patria": [
    "#483728",
    "relic",
    "M0 57 49 25 98 57H0Z M7 64H91 M13 64V140 M32 64V140 M66 64V140 M85 64V140 M0 145H98 M222 57 271 25 320 57H222Z M229 64H313 M235 64V140 M254 64V140 M288 64V140 M307 64V140 M222 145H320",
    "M14 151H85 M235 151H306"
  ],
  "ach_navegador_sagres": [
    "#10425c",
    "waves",
    "M0 133Q20 119 40 133T80 133T120 133T160 133T200 133T240 133T280 133T320 133 M0 149Q20 135 40 149T80 149T120 149T160 149T200 149T240 149T280 149T320 149 M25 98H83L69 113H39Z M52 42 30 93H52Z M58 50V93H80Z",
    "M250 32V93 M219 62H281 M230 42 270 82 M270 42 230 82"
  ],
  "ach_campeao_nacional": [
    "#154a39",
    "stadium",
    "M0 80Q160 3 320 80 M0 100Q160 26 320 100 M0 122Q160 48 320 122 M0 152H320 M0 173H320 M64 152 38 188 M256 152 282 188 M160 152V188",
    "M14 34H70V45H14Z M250 34H306V45H250Z M42 45V102 M278 45V102"
  ],
  "ach_guardiao_tradicoes": [
    "#4d2546",
    "music",
    "M0 130Q49 103 95 130 M0 141Q49 114 95 141 M0 152Q49 125 95 152 M225 130Q271 103 320 130 M225 141Q271 114 320 141 M225 152Q271 125 320 152",
    "M29 79V42L57 34V70 M17 79Q29 65 29 79T17 79 M45 70Q57 56 57 70T45 70 M263 78V42L290 50V86 M251 78Q263 64 263 78T251 78 M278 86Q290 72 290 86T278 86"
  ],
  "ach_alma_lusitana": [
    "#1c4639",
    "relic",
    "M0 35H81V116H0Z M239 35H320V116H239Z M0 75H81 M40 35V116 M239 75H320 M280 35V116 M0 35 81 116 M81 35 0 116 M239 35 320 116 M320 35 239 116",
    "M12 149Q43 124 78 149 M242 149Q277 124 308 149"
  ],
  "ach_orgulho_distrital": [
    "#104746",
    "radar",
    "M0 74 29 56 53 82 82 62 103 88 M0 119 29 99 53 124 82 104 103 130 M217 88 238 62 267 82 291 56 320 74 M217 130 238 104 267 124 291 99 320 119",
    "M33 35Q18 35 18 50Q18 60 33 76Q48 60 48 50Q48 35 33 35Z M287 35Q272 35 272 50Q272 60 287 76Q302 60 302 50Q302 35 287 35Z"
  ],
  "ach_explorador_regional": [
    "#123d60",
    "route",
    "M0 38 45 22 88 40V141L45 124 0 141Z M232 40 275 22 320 38V141L275 124 232 141Z M45 22V124 M275 22V124",
    "M13 110 37 80 63 96 81 56 M239 56 257 96 283 80 307 110"
  ],
  "ach_unificador_portugal": [
    "#194a37",
    "route",
    "M5 45 45 78 75 39 97 91 49 137 9 111 45 78 49 137 M223 91 245 39 275 78 315 45 311 111 271 137 223 91 M275 78 271 137",
    "M45 78 160 91 275 78 M49 137 160 91 271 137"
  ],
  "ach_poupador_nacional": [
    "#4e391b",
    "coins",
    "M8 140V93Q40 77 72 93V140Q40 156 8 140Z M248 140V93Q280 77 312 93V140Q280 156 248 140Z M8 105Q40 121 72 105 M8 117Q40 133 72 117 M248 105Q280 121 312 105 M248 117Q280 133 312 117",
    "M15 93Q40 107 65 93 M255 93Q280 107 305 93"
  ],
  "ach_barao_portugal": [
    "#55351a",
    "coins",
    "M0 145V58H85V145Z M235 145V58H320V145Z M8 69H77V134H8Z M243 69H312V134H243Z M20 86H65 M255 86H300",
    "M30 106H55V125H30Z M265 106H290V125H265Z"
  ],
  "ach_magnata_supremo": [
    "#124958",
    "prism",
    "M0 88 43 23 86 88 43 144Z M234 88 277 23 320 88 277 144Z M0 88H86 M43 23 25 88 43 144 61 88 43 23 M234 88H320 M277 23 259 88 277 144 295 88 277 23",
    "M4 23 18 35 M302 35 316 23"
  ],
  "ach_primeira_loucura": [
    "#42215c",
    "chaos",
    "M10 42 48 20 84 42 76 105 48 133 20 105Z M236 42 272 20 310 42 300 105 272 133 244 105Z",
    "M24 64 38 54 45 73 M72 64 58 54 51 73 M31 96Q48 111 65 96 M248 64 262 73 269 54 M296 64 282 73 275 54 M255 103Q272 84 289 103"
  ],
  "ach_mestre_do_caos": [
    "#43205e",
    "spiral",
    "M46 83Q70 58 44 44Q14 32 7 66Q0 110 49 123Q96 132 103 82 M274 83Q250 58 276 44Q306 32 313 66Q320 110 271 123Q224 132 217 82",
    "M15 18 30 30 46 12 M274 12 290 30 305 18"
  ],
  "ach_loucura_suprema": [
    "#551a4b",
    "chaos",
    "M0 62 20 67 13 40 39 50 48 17 58 50 84 40 77 67 97 62 83 90 94 113 66 109 48 142 30 109 2 113 13 90Z M223 62 243 67 236 40 262 50 272 17 282 50 307 40 300 67 320 62 307 90 318 113 290 109 272 142 254 109 226 113 237 90Z",
    "M31 80H39 M57 80H65 M39 101Q48 113 57 101 M255 80H263 M281 80H289 M263 101Q272 113 281 101"
  ],
  "ach_membro_fundador": [
    "#53401e",
    "relic",
    "M16 154V18H75V154 M245 154V18H304V154 M16 27H75 M245 27H304 M24 45H67V127L45 142 24 127Z M253 45H296V127L275 142 253 127Z",
    "M45 58 53 77 65 77 55 87 59 101 45 93 31 101 35 87 25 77 37 77Z M275 58 283 77 295 77 285 87 289 101 275 93 261 101 265 87 255 77 267 77Z"
  ],
  "ach_top10_nacional": [
    "#20465a",
    "stadium",
    "M0 155H95V117H73V87H47V117H24V155 M225 155H320V155H296V117H273V87H247V117H225Z M0 168H320",
    "M11 28H81 M18 36H74 M239 28H309 M246 36H302"
  ],
  "ach_rei_portugal": [
    "#5e3a18",
    "crown",
    "M0 156V61L25 89 47 39 70 89 95 61V156Z M225 156V61L250 89 273 39 295 89 320 61V156Z",
    "M12 141H83 M237 141H308 M47 94 58 110 47 126 36 110Z M273 94 284 110 273 126 262 110Z"
  ],
  "ach_nivel_15": [
    "#20435e",
    "pages",
    "M12 38Q21 23 34 38H82V131H30Q12 128 12 113Z M238 38H286Q299 23 308 38V113Q308 128 290 131H238Z",
    "M30 52H70 M30 64H70 M30 76H65 M30 88H70 M250 52H290 M250 64H290 M255 76H290 M250 88H290"
  ],
  "ach_nivel_21": [
    "#3f2a64",
    "prism",
    "M0 95 30 51 49 12 67 51 98 95 67 123 49 157 30 123Z M222 95 253 51 271 12 290 51 320 95 290 123 271 157 253 123Z",
    "M0 95H98 M49 12V157 M222 95H320 M271 12V157"
  ],
  "ach_duelos_100": [
    "#583021",
    "clash",
    "M0 153V46H24V70H49V46H73V70H98V153 M222 153V70H247V46H271V70H296V46H320V153",
    "M12 130 40 85 67 130 M253 130 280 85 308 130 M40 85V151 M280 85V151"
  ],
  "ach_atualidade": [
    "#104653",
    "scan",
    "M10 25H86V124H10Z M234 25H310V124H234Z M18 34H78V55H18Z M242 34H302V55H242Z",
    "M18 66H78 M18 77H78 M18 88H78 M18 99H59 M242 66H302 M242 77H302 M242 88H302 M242 99H283"
  ],
  "ach_politica": [
    "#244b42",
    "relic",
    "M0 62 46 29 92 62Z M9 72H83 M18 72V142 M39 72V142 M60 72V142 M81 72V142 M0 145H92 M228 62 274 29 320 62Z M237 72H311 M239 72V142 M260 72V142 M281 72V142 M302 72V142 M228 145H320",
    "M46 38V55 M274 38V55"
  ],
  "ach_ciencia": [
    "#104656",
    "orbit",
    "M5 79Q48 23 91 79Q48 135 5 79Z M48 24Q91 79 48 134Q5 79 48 24Z M229 79Q272 23 315 79Q272 135 229 79Z M272 24Q315 79 272 134Q229 79 272 24Z",
    "M48 79H49 M272 79H273"
  ],
  "ach_empresas": [
    "#154c3a",
    "rise",
    "M0 148V104H21V78H45V96H66V40H88V148 M232 148V40H254V96H275V78H299V104H320V148",
    "M10 122 39 92 58 105 84 64 M236 64 262 105 281 92 310 122"
  ],
  "ach_personalidades": [
    "#492e5d",
    "stars",
    "M8 22H89V140H8Z M231 22H312V140H231Z M17 31H80V131H17Z M240 31H303V131H240Z",
    "M48 45A15 15 0 1 1 47.9 45Z M25 113Q25 82 48 82Q71 82 71 113Z M272 45A15 15 0 1 1 271.9 45Z M249 113Q249 82 272 82Q295 82 295 113Z"
  ],
  "ach_mundo": [
    "#174263",
    "orbit",
    "M0 79Q48 16 96 79Q48 142 0 79Z M48 16Q92 79 48 142Q4 79 48 16Z M224 79Q272 16 320 79Q272 142 224 79Z M272 16Q316 79 272 142Q228 79 272 16Z",
    "M0 79H96 M224 79H320 M12 54H84 M12 104H84 M236 54H308 M236 104H308"
  ],
  "ach_visual": [
    "#1b475b",
    "radar",
    "M0 83Q48 31 96 83Q48 135 0 83Z M224 83Q272 31 320 83Q272 135 224 83Z M48 60A23 23 0 1 1 47.9 60Z M272 60A23 23 0 1 1 271.9 60Z",
    "M10 35H30 M10 35V55 M86 35H66 M86 35V55 M234 35H254 M234 35V55 M310 35H290 M310 35V55"
  ],
  "ach_cofre_7": [
    "#51391e",
    "coins",
    "M0 144V36H86V144Z M234 144V36H320V144Z M8 44H78V136H8Z M242 44H312V136H242Z M43 67A23 23 0 1 1 42.9 67Z M277 67A23 23 0 1 1 276.9 67Z",
    "M43 69V112 M22 90H64 M277 69V112 M256 90H298"
  ],
  "vault": [
    "#184c46",
    "radar",
    "M0 155V38H88V155 M232 155V38H320V155 M8 48H80V145H8Z M240 48H312V145H240Z",
    "M15 65H73 M15 78H73 M15 91H73 M247 65H305 M247 78H305 M247 91H305"
  ]
}

function TrophyArtwork({ id }: { id: string }) {
  const unique = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const ref = useRef<SVGSVGElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    if (!('IntersectionObserver' in window)) { setVisible(true); return }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.06 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const [light, shape, engraving] = trophyMotifs[id] || trophyMotifs.vault
  const [night, motion, scenery, details] = trophyScenes[id] || trophyScenes.vault
  const seed = Array.from(id).reduce((n,c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)
  const metal = unique + '-metal', glow = unique + '-glow', base = unique + '-base', shine = unique + '-shine', bg = unique + '-bg', edge = unique + '-edge', clip = unique + '-clip'
  const url = (key: string) => 'url(#' + key + ')'
  const stars = Array.from({length: 12}, (_, i) => ({x: 12 + ((seed + i * 73) % 296), y: 12 + ((seed + i * 37) % 148), r: i % 4 === 0 ? 1.65 : .7, delay: -(i * .53 + seed % 9) }))
  const rays = Array.from({length: 8}, (_, i) => ({ angle: i * 45 + seed % 27, delay: -i * .35 }))
  return <svg ref={ref} data-trophy-art="v3" data-motion={motion} data-live={visible ? 'yes' : 'no'} viewBox="0 0 320 188" width="320" height="188" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id={metal} x1="0%" y1="0%" x2="95%" y2="100%"><stop stopColor="#fffef0"/><stop offset=".14" stopColor={light}/><stop offset=".29" stopColor="#fff9df"/><stop offset=".44" stopColor={light}/><stop offset=".65" stopColor={night}/><stop offset=".82" stopColor={light}/><stop offset="1" stopColor="#fff7df"/></linearGradient>
      <radialGradient id={bg} cx="50%" cy="37%" r="75%"><stop stopColor={night}/><stop offset=".56" stopColor="#101a2a"/><stop offset="1" stopColor="#03070e"/></radialGradient>
      <radialGradient id={glow}><stop stopColor={light} stopOpacity=".47"/><stop offset="1" stopColor={light} stopOpacity="0"/></radialGradient>
      <linearGradient id={base} x2="0%" y2="100%"><stop stopColor={light} stopOpacity=".68"/><stop offset=".12" stopColor="#4a5967"/><stop offset=".48" stopColor="#14222d"/><stop offset="1" stopColor="#03070e"/></linearGradient>
      <linearGradient id={shine}><stop stopColor={light} stopOpacity="0"/><stop offset=".43" stopColor={light}/><stop offset=".5" stopColor="#fff"/><stop offset=".57" stopColor={light}/><stop offset="1" stopColor={light} stopOpacity="0"/></linearGradient>
      <linearGradient id={edge} x1="0%" y1="100%" x2="100%" y2="0%"><stop stopColor={night}/><stop offset=".5" stopColor={light}/><stop offset="1" stopColor="#fff8d8"/></linearGradient>
      <clipPath id={clip}><path d={shape} fillRule="evenodd"/></clipPath>
    </defs>
    <rect width="320" height="188" fill={url(bg)}/>
    <ellipse data-trophy-halo="" cx="160" cy="82" rx="122" ry="92" fill={url(glow)} opacity=".58"/>
    <g fill={light} fillOpacity=".075" stroke={light} strokeOpacity=".36" strokeWidth="1.1" strokeLinejoin="round">
      <path d={scenery}/>
      <path d={details} fill="none" strokeOpacity=".58" strokeLinecap="round"/>
    </g>
    <g data-trophy-orbit="" fill="none" stroke={light} strokeOpacity=".36">
      <circle cx="160" cy="81" r="68" strokeDasharray="1 5"/>
      <circle cx="160" cy="81" r="60" strokeDasharray="37 14 2 15"/>
      <ellipse cx="160" cy="81" rx="82" ry="35" transform="rotate(-24 160 81)" strokeOpacity=".2"/>
      <path d="M160 9V17 M160 145V153 M88 81H96 M224 81H232" strokeWidth="2"/>
    </g>
    <g data-trophy-rays="" stroke={light} strokeOpacity=".32" strokeWidth="1" fill="none">
      {rays.map((ray,i) => <g key={i} transform={'rotate('+ray.angle+' 160 81)'}><path data-trophy-ray="" style={{animationDelay:ray.delay+'s'}} d="M160 10V26 M156 17H164"/></g>)}
    </g>
    <g data-trophy-particles="" fill={light}>
      {stars.map((star,i) => <g key={i} transform={'translate('+star.x+' '+star.y+')'}><circle data-trophy-particle="" style={{animationDelay:star.delay+'s'}} r={star.r}/>{i%4===0 && <path d="M-5 0H5 M0 -5V5" stroke={light} strokeOpacity=".65" strokeWidth=".6"/>}</g>)}
    </g>
    <g data-trophy-energy="" fill="none" strokeLinecap="round" stroke={light}>
      <path d={details} data-trophy-flow="" pathLength="100" strokeDasharray="8 92" strokeWidth="2" opacity=".8"/>
      <path d={scenery} data-trophy-flow="" pathLength="100" strokeDasharray="12 88" strokeWidth="1.4" opacity=".7" style={{animationDelay:'-2s'}}/>
    </g>
    <ellipse cx="160" cy="158" rx="92" ry="19" fill={url(glow)} opacity=".68"/>
    <g fill="none" stroke={light} strokeOpacity=".36"><ellipse cx="160" cy="160" rx="102" ry="23"/><ellipse cx="160" cy="160" rx="113" ry="28" strokeDasharray="2 7"/></g>
    <path d="M103 145H217L239 157V169L217 179H103L81 169V157Z" fill={url(base)} stroke={light} strokeOpacity=".7"/>
    <path d="M81 157 103 167H217L239 157 M103 145 81 157 M217 145 239 157" fill="none" stroke={light} strokeOpacity=".8"/>
    <path data-trophy-base-light="" d="M104 174H216" stroke={url(shine)} strokeWidth="2.5"/>
    <g data-trophy-object="">
      <g transform="translate(101 19) scale(1.18)" strokeLinejoin="round" strokeLinecap="round">
        {[8,6,4,2].map(n => <path key={n} d={shape} transform={'translate('+n/2+' '+n+')'} fill={night} stroke="#050a12" strokeWidth="2.2" fillRule="evenodd"/>)}
        <path d={shape} fill={url(metal)} stroke={url(edge)} strokeWidth="2.2" fillRule="evenodd"/>
        <path d={shape} fill="none" stroke="#fff9dc" strokeOpacity=".75" strokeWidth=".6"/>
        <path d={engraving} stroke="#07111b" strokeWidth="3.1" fill="none" opacity=".85"/>
        <path d={engraving} stroke="#fff2cb" strokeWidth="1.2" fill="none" opacity=".95"/>
        <g clipPath={url(clip)}><rect data-trophy-reflection="" x="-55" y="-25" width="29" height="160" transform="rotate(-22 0 0)" fill={url(shine)} opacity=".6"/></g>
      </g>
    </g>
    <path d="M14 15H35 M14 15V33 M306 15H285 M306 15V33 M14 173H35 M306 173H285" stroke={light} strokeOpacity=".35" fill="none"/>
    <path d="M30 184H290" stroke={url(shine)} strokeOpacity=".6"/>
  </svg>
}

/** Cinematic pilot: a real ray-marched 3D gold sculpture, with procedural fire and sparks.
 *  The existing illustration stays underneath as a graceful WebGL fallback. */
function CinematicWarmup() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' })
    if (!gl) return
    const vertex = gl.createShader(gl.VERTEX_SHADER)
    const fragment = gl.createShader(gl.FRAGMENT_SHADER)
    const program = gl.createProgram()
    const buffer = gl.createBuffer()
    if (!vertex || !fragment || !program || !buffer) return
    const release = () => { gl.deleteBuffer(buffer); gl.deleteProgram(program); gl.deleteShader(vertex); gl.deleteShader(fragment) }
    gl.shaderSource(vertex, 'attribute vec2 a; void main(){gl_Position=vec4(a,0.,1.);}')
    gl.shaderSource(fragment, `
precision highp float;
uniform vec2 res;
uniform float time;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+vec2(13.1,7.7);a*=.5;}return v;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float smoothMin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float ell(vec3 p,vec3 r){return (length(p/r)-1.)*min(r.x,min(r.y,r.z));}
float flame(vec3 p){
  p.y-=.10+.055*sin(time*1.35);
  p.xz=rot(.36*sin(time*.65)+.17)*p.xz;
  // Swept sculptural gold volumes, tapering into an asymmetric flame tip.
  float y=p.y;
  float cx=.12*sin(y*2.8)+.22*pow(clamp((y+.05)/1.05,0.,1.),2.);
  float a=ell(p-vec3(-.06,-.25,0.),vec3(.55,.53,.27));
  vec3 q=p-vec3(cx,.26,0.);
  q.xy=rot(-.22)*q.xy;
  float b=ell(q,vec3(.32,.68,.21));
  float c=ell(p-vec3(.24,.73,0.),vec3(.105,.31,.095));
  float d=ell(p-vec3(-.43,.04,0.),vec3(.18,.33,.14));
  float body=smoothMin(smoothMin(a,b,.18),smoothMin(c,d,.09),.12);
  float cut=ell(p-vec3(-.34,.38,0.),vec3(.20,.36,.48));
  body=max(body,-cut);
  float inner=ell(p-vec3(.06,-.24,0.),vec3(.19,.28,.48));
  return max(body,-inner);
}
float cylinder(vec3 p,float r,float h){vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h);return min(max(d.x,d.y),0.)+length(max(d,0.));}
vec2 scene(vec3 p){
  float f=flame(p);
  float base=cylinder(p-vec3(0.,-.94,0.),.78,.075);
  base=min(base,cylinder(p-vec3(0.,-1.04,0.),.91,.045));
  base=min(base,cylinder(p-vec3(0.,-.85,0.),.67,.022));
  return f<base?vec2(f,1.):vec2(base,2.);
}
vec3 normal(vec3 p){vec2 e=vec2(.004,0.);return normalize(vec3(scene(p+e.xyy).x-scene(p-e.xyy).x,scene(p+e.yxy).x-scene(p-e.yxy).x,scene(p+e.yyx).x-scene(p-e.yyx).x));}
vec3 fire(float x){return vec3(1.,.16,.025)*x+vec3(1.,.55,.09)*x*x+vec3(1.,.9,.55)*pow(x,5.);}
vec3 environment(vec3 r){
  float panels=pow(max(0.,cos(atan(r.z,r.x)*3.5+1.3)),12.);
  float key=pow(max(0.,dot(r,normalize(vec3(-.7,.9,1.)))),15.);
  float rim=pow(max(0.,dot(r,normalize(vec3(.8,.3,-1.)))),24.);
  return vec3(.09,.025,.009)+vec3(1.,.49,.12)*panels*.85+vec3(2.4,1.95,1.2)*key+vec3(2.,.30,.035)*rim;
}
void main(){
  vec2 uv=gl_FragCoord.xy/res;
  vec2 p=(gl_FragCoord.xy-.5*res)/res.y*2.;
  float t=time;
  vec3 col=vec3(.012,.009,.014);
  col+=vec3(.30,.055,.009)*exp(-dot(p*vec2(.8,1.05),p*vec2(.8,1.05))*1.6);
  float fog=fbm(p*3.+vec2(.12*t,-.15*t));
  col+=vec3(.19,.048,.009)*fog*exp(-abs(p.x)*1.25)*(.55+.45*sin(p.y*2.+1.));
  // Furnace plumes on either side: rising turbulence and a white-hot base.
  for(int j=0;j<3;j++){
    float s=float(j);
    float xx=p.x-(s-1.)*1.13;
    float yy=p.y+.95;
    float bend=.19*sin(yy*4.+t*1.8+s*2.)+.23*(fbm(vec2(xx*3.,yy*3.-t*.8))-.5);
    float plume=exp(-abs(xx+bend)*5.5/(.45+max(0.,1.-yy)))*max(0.,1.-yy*.79);
    float tex=fbm(vec2(xx*5.+s*9.,yy*4.-t*1.6));
    float intensity=clamp((plume*(.55+tex*.95)-.18)*1.25,0.,1.);
    col+=fire(intensity)*(.78+.18*sin(t*2.+s));
  }
  // Volumetric-looking shafts of light in the smoky forge.
  float beam=exp(-abs(p.x+.62*p.y+.4)*18.)+exp(-abs(p.x-.62*p.y-.4)*18.);
  col+=vec3(.28,.11,.025)*beam*max(0.,p.y+.3)*.65;
  vec3 ro=vec3(0.,.20,4.0), target=vec3(0.,-.04,0.);
  vec3 fw=normalize(target-ro),right=normalize(cross(fw,vec3(0,1,0))),up=cross(right,fw);
  vec3 rd=normalize(fw*3.35+right*p.x+up*p.y);
  float dist=0.,mat=0.;
  for(int i=0;i<76;i++){
    vec2 h=scene(ro+rd*dist);
    if(h.x<.003){mat=h.y;break;}
    dist+=max(h.x*.82,.004);
    if(dist>6.)break;
  }
  if(mat>0.){
    vec3 pos=ro+rd*dist,n=normal(pos),r=reflect(rd,n);
    float dif=max(0.,dot(n,normalize(vec3(-.55,.8,.75))));
    float edge=pow(1.-max(0.,dot(n,-rd)),2.);
    vec3 refl=environment(r);
    if(mat<1.5){
      float grain=noise(pos.xy*155.+pos.z*40.);
      vec3 gold=vec3(.94,.49,.105);
      col=gold*(.18+dif*.45)+refl*gold*(.85+grain*.14)+vec3(1.,.31,.045)*edge*.85;
      float fissure=pow(max(0.,1.-abs(noise(pos.xy*12.+pos.z*7.)-.5)*36.),3.);
      col+=vec3(1.,.17,.01)*fissure*.14;
      col+=vec3(1.0,.88,.55)*pow(max(0.,dot(r,normalize(vec3(-.52,.72,.75)))),34.)*1.7;
    }else{
      float rim=pow(1.-abs(n.y),3.);
      col=vec3(.042,.027,.022)+refl*.28+vec3(.7,.19,.015)*rim;
      col+=vec3(1.,.34,.035)*exp(-abs(pos.y+.875)*140.)*.9;
    }
  }
  // Depth-layered flying embers. The brighter sparks travel faster.
  for(int i=0;i<28;i++){
    float k=float(i);
    float life=fract(t*(.14+.09*hash(vec2(k,8.)))+hash(vec2(k,2.)));
    float x=(hash(vec2(k,5.))-.5)*3.4+.12*sin(life*7.+k);
    float y=-1.05+life*2.3;
    vec2 d=p-vec2(x,y);
    float size=.003+.005*hash(vec2(k,9.));
    float light=sin(life*3.14159);
    float core=exp(-dot(d,d)/(size*size));
    float halo=exp(-dot(d,d)/(size*size*18.));
    col+=vec3(1.5,.57,.10)*(core*2.+halo*.22)*light;
  }
  float vign=1.-.52*smoothstep(.35,1.1,length((uv-.5)*vec2(1.5,1.)));
  col*=vign;
  col=1.-exp(-col*1.23);
  col=pow(max(col,0.),vec3(.84));
  gl_FragColor=vec4(col,1.);
}`)
    gl.compileShader(vertex); gl.compileShader(fragment)
    if (!gl.getShaderParameter(vertex, gl.COMPILE_STATUS) || !gl.getShaderParameter(fragment, gl.COMPILE_STATUS)) { release(); return }
    gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { release(); return }
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW)
    const a=gl.getAttribLocation(program,'a')
    if(a<0){release();return}
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0)
    const resolution=gl.getUniformLocation(program,'res'), clock=gl.getUniformLocation(program,'time')
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
    let visible=false, stopped=false, raf=0, last=-1000
    const start=performance.now()
    const draw=(now:number)=>{
      const w=Math.min(560,Math.max(240,Math.round(canvas.clientWidth*1.25)))
      const h=Math.round(w*188/320)
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      gl.viewport(0,0,w,h);gl.uniform2f(resolution,w,h);gl.uniform1f(clock,motion.matches?0:(now-start)/1000)
      gl.drawArrays(gl.TRIANGLES,0,3)
      if(!gl.isContextLost()) canvas.style.visibility='visible'
    }
    const tick=(now:number)=>{
      raf=0
      if(stopped||!visible||document.hidden||motion.matches)return
      if(now-last>=33){draw(now);last=now}
      raf=requestAnimationFrame(tick)
    }
    const sync=()=>{
      cancelAnimationFrame(raf);raf=0
      if(stopped||!visible||document.hidden)return
      draw(performance.now())
      if(!motion.matches)raf=requestAnimationFrame(tick)
    }
    const observer=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()},{threshold:.04}):null
    if(observer)observer.observe(canvas);else{visible=true;sync()}
    const resize=typeof ResizeObserver!=='undefined'?new ResizeObserver(()=>{if(visible&&!document.hidden)draw(performance.now())}):null
    resize?.observe(canvas)
    const lost=(e:Event)=>{e.preventDefault();stopped=true;cancelAnimationFrame(raf);canvas.style.visibility='hidden'}
    canvas.addEventListener('webglcontextlost',lost)
    document.addEventListener('visibilitychange',sync);motion.addEventListener('change',sync)
    return()=>{stopped=true;cancelAnimationFrame(raf);observer?.disconnect();resize?.disconnect();document.removeEventListener('visibilitychange',sync);motion.removeEventListener('change',sync);canvas.removeEventListener('webglcontextlost',lost);release()}
  },[])
  return <canvas ref={ref} data-cinematic-warmup="true" aria-hidden="true" style={{position:'absolute',inset:0,width:'100%',height:'100%',display:'block',visibility:'hidden',pointerEvents:'none'}}/>
}

const vaultCss = `

/* Scoped animations run only while the corresponding artwork is on-screen. */
[data-trophy-art=v3] [data-trophy-object]{transform-box:view-box;transform-origin:160px 81px;animation:apTrophyFloat 5.2s ease-in-out infinite}
[data-trophy-art=v3] [data-trophy-halo]{transform-origin:160px 82px;animation:apTrophyGlow 4.5s ease-in-out infinite}
[data-trophy-art=v3] [data-trophy-orbit]{transform-origin:160px 81px;animation:apTrophyOrbit 23s linear infinite}
[data-trophy-art=v3] [data-trophy-particle]{animation:apTrophySpark 3.8s ease-in-out infinite}
[data-trophy-art=v3] [data-trophy-ray]{animation:apTrophyGlow 4.4s ease-in-out infinite}
[data-trophy-art=v3] [data-trophy-flow]{animation:apTrophyFlow 5s linear infinite}
[data-trophy-art=v3] [data-trophy-reflection]{animation:apTrophyShine 7s ease-in-out infinite}
[data-trophy-art=v3] [data-trophy-base-light]{animation:apTrophyGlow 3.2s ease-in-out infinite}
[data-trophy-art=v3][data-motion=embers] [data-trophy-particle],[data-trophy-art=v3][data-motion=forge] [data-trophy-particle]{animation-name:apTrophyEmber;animation-duration:3.1s}
[data-trophy-art=v3][data-motion=embers] [data-trophy-halo],[data-trophy-art=v3][data-motion=forge] [data-trophy-halo]{animation-duration:2.6s}
[data-trophy-art=v3][data-motion=storm] [data-trophy-flow]{animation-duration:1.9s}
[data-trophy-art=v3][data-motion=storm] [data-trophy-ray]{animation-duration:2.6s}
[data-trophy-art=v3][data-motion=clash] [data-trophy-object]{animation-name:apTrophyClash;animation-duration:5.5s}
[data-trophy-art=v3][data-motion=pages] [data-trophy-object]{animation-name:apTrophyPages;animation-duration:6s}
[data-trophy-art=v3][data-motion=pages] [data-trophy-flow]{animation-duration:8s}
[data-trophy-art=v3][data-motion=waves] [data-trophy-object]{animation-name:apTrophySail;animation-duration:5s}
[data-trophy-art=v3][data-motion=waves] [data-trophy-flow]{animation-duration:4s}
[data-trophy-art=v3][data-motion=rise] [data-trophy-particle]{animation-name:apTrophyEmber}
[data-trophy-art=v3][data-motion=rise] [data-trophy-object]{animation-duration:3.7s}
[data-trophy-art=v3][data-motion=orbit] [data-trophy-orbit]{animation-duration:12s}
[data-trophy-art=v3][data-motion=radar] [data-trophy-orbit]{animation-duration:7s}
[data-trophy-art=v3][data-motion=route] [data-trophy-flow]{animation-duration:3.5s}
[data-trophy-art=v3][data-motion=stars] [data-trophy-ray]{animation-duration:3s}
[data-trophy-art=v3][data-motion=coins] [data-trophy-object]{animation-name:apTrophyCoin;animation-duration:6s}
[data-trophy-art=v3][data-motion=coins] [data-trophy-particle]{animation-name:apTrophyEmber}
[data-trophy-art=v3][data-motion=prism] [data-trophy-object]{animation-name:apTrophyPrism;animation-duration:6.5s}
[data-trophy-art=v3][data-motion=prism] [data-trophy-reflection]{animation-duration:4s}
[data-trophy-art=v3][data-motion=chaos] [data-trophy-object]{animation-name:apTrophyChaos;animation-duration:5s}
[data-trophy-art=v3][data-motion=spiral] [data-trophy-orbit]{animation-duration:5s;animation-direction:reverse}
[data-trophy-art=v3][data-motion=spiral] [data-trophy-object]{animation-name:apTrophyPrism;animation-duration:4.5s}
[data-trophy-art=v3][data-motion=music] [data-trophy-particle]{animation-name:apTrophyEmber;animation-duration:4s}
[data-trophy-art=v3][data-motion=music] [data-trophy-object]{animation-name:apTrophySail}
[data-trophy-art=v3][data-motion=scan] [data-trophy-reflection]{animation-duration:3s}
[data-trophy-art=v3][data-motion=stadium] [data-trophy-ray]{animation-duration:2.8s}
[data-trophy-art=v3][data-motion=crown] [data-trophy-halo]{animation-duration:3.5s}
[data-trophy-art=v3][data-motion=relic] [data-trophy-object]{animation-duration:7s}
[data-trophy-art=v3][data-live=no] *{animation-play-state:paused!important}
@keyframes apTrophyFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
@keyframes apTrophyGlow{0%,100%{opacity:.42}50%{opacity:.9}}
@keyframes apTrophyOrbit{to{transform:rotate(360deg)}}
@keyframes apTrophySpark{0%,100%{opacity:.15}45%{opacity:.95}65%{opacity:.35}}
@keyframes apTrophyFlow{to{stroke-dashoffset:-100}}
@keyframes apTrophyShine{0%,30%{transform:translateX(-25px) rotate(-22deg)}75%,100%{transform:translateX(185px) rotate(-22deg)}}
@keyframes apTrophyEmber{0%{opacity:0;transform:translateY(10px)}30%{opacity:.9}100%{opacity:0;transform:translateY(-24px)}}
@keyframes apTrophyClash{0%,100%{transform:translateY(0) rotate(-2deg)}35%{transform:translateY(-5px) rotate(3deg)}55%{transform:translateY(-2px) rotate(0)}}
@keyframes apTrophyPages{0%,100%{transform:translateY(0) scaleX(1)}50%{transform:translateY(-5px) scaleX(.94)}}
@keyframes apTrophySail{0%,100%{transform:translateY(1px) rotate(-3deg)}50%{transform:translateY(-5px) rotate(3deg)}}
@keyframes apTrophyCoin{0%,100%{transform:translateY(0) scaleX(1)}50%{transform:translateY(-6px) scaleX(.86)}}
@keyframes apTrophyPrism{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-7px) rotate(3deg)}}
@keyframes apTrophyChaos{0%,100%{transform:translateY(0) rotate(-4deg)}35%{transform:translateY(-6px) rotate(4deg)}70%{transform:translateY(-3px) rotate(-2deg)}}
@media(prefers-reduced-motion:reduce){[data-trophy-art=v3] *{animation:none!important;transition:none!important}}

[data-vault-design=v2]{--vault-gold:#e9c585;--vault-cyan:#69f2d4;gap:16px}
[data-vault-design=v2] [data-vault-hero]{min-height:220px;overflow:hidden;border-radius:20px;border-color:#76dfcb55;background:radial-gradient(ellipse at 86% 44%,#214d535f,transparent 58%),linear-gradient(125deg,#101d2c,#07101b 75%);box-shadow:inset 0 0 28px #5fe3cf10,0 12px 30px #0006}
[data-vault-design=v2] [data-vault-hero] [data-vault-back]{background-image:linear-gradient(110deg,#081422 12%,#081422c9 52%,#0814221a),repeating-linear-gradient(90deg,transparent 0 36px,#6de4d00a 36px 37px),repeating-linear-gradient(0deg,transparent 0 36px,#6de4d00a 36px 37px);background-size:auto}
[data-vault-design=v2] [data-vault-hero] [data-vault-copy]{max-width:68%;padding:20px 14px}
[data-vault-design=v2] [data-vault-hero] h1,[data-vault-design=v2] [data-vault-hero] h2{color:#f4f6fb;text-shadow:0 2px 20px #7af2d22a;line-height:1.04}
[data-vault-design=v2] [data-vault-hero-art]{position:absolute;right:-35px;width:62%;max-width:410px;bottom:2px;pointer-events:none;mask-image:linear-gradient(90deg,transparent,#000 22%);opacity:.88}
[data-vault-design=v2] [data-vault-hero-art] svg{width:100%;height:auto;display:block}
[data-vault-design=v2] [data-vault-overview]{border-radius:16px;border-color:#67d3cc55;background:linear-gradient(135deg,#102734,#0b1722 75%);box-shadow:inset 0 1px 0 #83f6e028}
[data-vault-design=v2] [data-vault-ring]{background:radial-gradient(closest-side,#0b1c29 76%,transparent 78%),conic-gradient(#f5d490 0 var(--progress),#20414a var(--progress) 100%);box-shadow:0 0 22px #75ebd21c}
[data-vault-design=v2] [data-vault-grid]{gap:14px}
[data-vault-design=v2] [data-vault-card]{padding:12px;border-radius:16px;border-color:#47677790;background:linear-gradient(145deg,#102231,#0a1420 85%);box-shadow:inset 0 1px 0 #9dd5ed14,0 8px 20px #0005}
[data-vault-design=v2] [data-vault-card][data-status=ready]{border-color:#f1ce7b;background:linear-gradient(145deg,#302b22,#101d29 60%);box-shadow:0 0 18px #f0c96b22,inset 0 1px 0 #ffe5a644}
[data-vault-design=v2] [data-vault-card][data-status=claimed]{border-color:#58d4b68c;box-shadow:0 0 16px #59efc915,inset 0 1px 0 #6af2cd22}
[data-vault-design=v2] [data-vault-card] [data-vault-intro]{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
[data-vault-design=v2] [data-vault-card] [data-vault-intro]>span{grid-column:1}
[data-vault-design=v2] [data-vault-art]{position:relative;display:block;isolation:isolate;width:100%;overflow:hidden;aspect-ratio:320/188;border:1px solid #557c8b80;border-radius:11px;background:#060d16}
[data-vault-design=v2] [data-vault-art] svg{width:100%;height:100%;display:block}
[data-vault-design=v2] [data-vault-card][data-status=locked] [data-vault-art] svg{filter:saturate(.65) brightness(.83)}
[data-vault-design=v2] [data-vault-card][data-status=ready] [data-vault-art]{border-color:#e3c474a0}
[data-vault-design=v2] [data-vault-card][data-status=claimed] [data-vault-art]{border-color:#73e0c49c}
[data-vault-design=v2] [data-vault-stamp]{position:absolute;right:8px;top:8px;display:inline-flex;align-items:center;gap:4px;padding:4px 7px;background:#07101de8;border:1px solid #7a9eab80;color:#b8d5df;border-radius:5px;font-size:9px;font-weight:800;letter-spacing:.07em;text-transform:uppercase}
[data-vault-design=v2] [data-status=ready] [data-vault-stamp]{color:#ffe0a2;border-color:#d6b66d99}
[data-vault-design=v2] [data-status=claimed] [data-vault-stamp]{color:#a7f8d9;border-color:#65d2ac99}
[data-vault-design=v2] [data-vault-card] h3{font-size:clamp(17px,2.1vw,21px);line-height:1.15}
[data-vault-design=v2] [data-vault-card] [data-vault-track]{height:8px;border-color:#477b8c88;background:#060d17}
[data-vault-design=v2] [data-vault-card] [data-vault-track] i{background:linear-gradient(90deg,#239a9f,#85f1d7,#f3d28b);box-shadow:0 0 8px #80f5d4}
[data-vault-design=v2] [data-vault-card][data-status=ready] [data-vault-claim]{background:linear-gradient(110deg,#fff1bc,#dfaf58);border-color:#ffe8b0;color:#171c20;min-height:46px}
[data-vault-design=v2] [data-vault-card] [data-vault-art]::after{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(115deg,transparent 35%,#e0ffef18 49%,transparent 63%);transform:translateX(-115%);transition:transform .65s ease}
@media(hover:hover){[data-vault-design=v2] [data-vault-card]:hover [data-vault-art]::after{transform:translateX(115%)}}
@media(min-width:640px){[data-vault-design=v2] [data-vault-hero]{min-height:235px}[data-vault-design=v2] [data-vault-hero] [data-vault-copy]{padding:27px;max-width:68%}[data-vault-design=v2] [data-vault-hero-art]{right:0;bottom:-14px;width:47%}[data-vault-design=v2] [data-vault-card]{padding:14px}}
@media(max-width:370px){[data-vault-design=v2] [data-vault-hero]{min-height:200px}[data-vault-design=v2] [data-vault-hero] [data-vault-copy]{max-width:78%}[data-vault-design=v2] [data-vault-hero-art]{right:-42px;width:66%;opacity:.65}}
@media(prefers-reduced-motion:reduce){[data-vault-design=v2] [data-vault-art]::after{display:none}}
`

const statusOf = (item: AchievementStatus | undefined) => !item ? 'unknown' : item.isClaimed ? 'claimed' : item.canClaim ? 'ready' : item.verificationPending ? 'pending' : 'locked'
const priority = (a: Entry) => ({ ready: 0, locked: 1, pending: 2, claimed: 3, unknown: 4 })[statusOf(a.status)]
function Card({ entry, state, onClaim }: { entry: Entry; state: State; onClaim: (id: string) => void }) {
  const { item, status } = entry
  const tone = themes.find(t => t.id === item.category && 'tone' in t)
  const theme = tone && 'tone' in tone ? tone : themes[1]
  const appearance = statusOf(status)
  const percent = status ? Math.min(100, Math.max(0, Math.round(status.currentProgress / item.maxProgress * 100))) : 0
  const validProgress = !!status && !status.verificationPending
  const label = appearance === 'ready' ? 'Pronta a receber' : appearance === 'claimed' ? status?.isCompleted ? 'Recebida' : 'Prémio antigo recebido' : appearance === 'pending' ? 'Por confirmar' : appearance === 'unknown' ? 'Consulta a tua conta' : 'Em progresso'
  const StatusIcon = appearance === 'claimed' ? CheckCircle2 : appearance === 'ready' ? Gift : appearance === 'pending' ? RefreshCw : appearance === 'unknown' ? LockKeyhole : Target
  return (
    <article className={s.card} data-vault-card="true" data-status={appearance} data-achievement-id={item.id} data-tone={theme.tone}>
      <div className={s.cardIntro} data-vault-intro="true">
        <div data-vault-art="true"><TrophyArtwork id={item.id}/>{item.id === "ach_aquecimento_streak" && <CinematicWarmup/>}<span data-vault-stamp="true" style={{zIndex:2}}><StatusIcon size={11}/>{appearance === 'claimed' ? 'Recebida' : appearance === 'ready' ? 'Desbloqueada' : appearance === 'locked' ? 'Por conquistar' : 'Por confirmar'}</span></div>
        <div className={s.cardTitle}><span>{theme.label}</span><h3>{item.title}</h3></div>
        <span className={s.status}><StatusIcon size={13} aria-hidden="true" />{label}</span>
      </div>
      <p className={s.description}>{item.description}</p>
      <div className={s.cardProgress}>
        <div><span>{item.statKey === 'perfectionGoals' ? 'Objetivos cumpridos' : 'Progresso'}</span><strong>{validProgress ? <>{fmt(status.currentProgress)} / {fmt(item.maxProgress)} <small>· {percent}%</small></> : <>Meta: {fmt(item.maxProgress)}</>}</strong></div>
        {validProgress ? <div className={s.track} data-vault-track="true" role="progressbar" aria-label={'Progresso de ' + item.title} aria-valuemin={0} aria-valuemax={item.maxProgress} aria-valuenow={status.currentProgress}><i style={{width:percent+'%'}} /></div> : <div className={s.unconfirmed}>{appearance === 'pending' ? 'Ranking completo temporariamente indisponível.' : 'Progresso pessoal ainda não confirmado.'}</div>}
      </div>
      <div className={s.reward}>
        <span className={s.rewardLabel}>{appearance === 'claimed' ? 'Prémio recebido' : 'Recompensa'}</span>
        <div className={s.rewardContents}>
          {item.reward.coins > 0 && <span className={s.coin}><Coins size={16}/> <b>+{fmt(item.reward.coins)} Acordas</b></span>}
          {!!item.reward.utilities?.fiftyFifty && <span><AidArtwork aidId="AID_002" className={s.aidArt}/> {item.reward.utilities.fiftyFifty}× 50/50</span>}
          {!!item.reward.utilities?.freezeTime && <span><AidArtwork aidId="AID_004" className={s.aidArt}/> {item.reward.utilities.freezeTime}× Congelar</span>}
          {item.reward.title && <span className={s.titleReward}><Award size={15}/> Título: «{item.reward.title}»</span>}
        </div>
      </div>
      {status?.canClaim && <button className={s.claim} data-vault-claim="true" type="button" disabled={!!state.pending || !!state.error || !state.signedIn} onClick={() => onClaim(item.id)}>{state.pending === item.id ? <><RefreshCw className={s.spinner} size={18}/> A confirmar prémio…</> : <><Gift size={18}/> Receber recompensa <ChevronRight size={17}/></>}</button>}
    </article>
  )
}

export function AchievementBoard({ state, embedded = false }: { state: State; embedded?: boolean }) {
  const [category, setCategory] = useState<AchievementCategory>('todas')
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [search, setSearch] = useState('')
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null)
  const listRef = useRef<HTMLElement | null>(null)
  const haveSnapshot = state.achievements.length > 0 && state.signedIn
  const entries = useMemo<Entry[]>(() => haveSnapshot ? state.achievements.map(status=>({item:status,status})) : ACHIEVEMENTS_LIST.map(item=>({item})), [haveSnapshot,state.achievements])
  const total = entries.length
  const completed = haveSnapshot ? state.achievements.filter(a=>a.isCompleted).length : 0
  const claimed = haveSnapshot ? state.achievements.filter(a=>a.isClaimed).length : 0
  const ready = haveSnapshot ? state.achievements.filter(a=>a.canClaim).length : 0
  const percent = Math.floor(total ? completed / total * 100 : 0)
  const counts = { all: total, ready, claimed, locked: haveSnapshot ? state.achievements.filter(a=>!a.isClaimed && !a.canClaim).length : 0 }
  const filters = [{id:'all',label:'Todas'},{id:'ready',label:'Por receber'},{id:'locked',label:'Em progresso'},{id:'claimed',label:'Recebidas'}] as const
  const results = useMemo(()=>{
    const query = normalized(search.trim())
    return entries.filter(({item,status}) => {
      if(category !== 'todas' && item.category !== category) return false
      if(haveSnapshot && filter !== 'all') {
        const value = statusOf(status)
        if(filter === 'locked' ? !['locked','pending'].includes(value) : value !== filter) return false
      }
      return !query || normalized([item.title,item.description,item.categoryLabel,item.reward.title || ''].join(' ')).includes(query)
    }).sort((a,b)=>priority(a)-priority(b) || (a.status && b.status && priority(a) === 1 ? b.status.currentProgress/b.item.maxProgress-a.status.currentProgress/a.item.maxProgress : 0))
  },[entries,category,filter,haveSnapshot,search])
  const reset = () => {setCategory('todas');setFilter('all');setSearch('')}
  const selectReady = () => {setCategory('todas');setSearch('');setFilter('ready');requestAnimationFrame(()=>listRef.current?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'}))}
  const claim = async (id:string) => {
    setFeedback(null)
    try {
      const result = await state.claim(id)
      if(result) setFeedback({text:result.alreadyClaimed?'Esta recompensa já tinha sido recebida.':'Recompensa confirmada no teu inventário e saldo.',error:false})
    } catch (e) {setFeedback({text:e instanceof Error?e.message:'Não foi possível receber a recompensa. Tenta novamente.',error:true})}
  }

  return <div className={s.board} data-achievement-design="prestige-console-v1" data-vault-design="v2" data-embedded={embedded}>
    <style>{vaultCss}</style>
    <section className={s.hero} data-vault-hero="true" aria-label="Conquistas de Portugal">
      <div className={s.heroArt} data-vault-back="true" aria-hidden="true"/>
      <div className={s.heroCopy} data-vault-copy="true">
        <span className={s.kicker}><i aria-hidden="true"/> CONQUISTAS DE PORTUGAL</span>
        {embedded ? <h2>A tua sala de troféus</h2> : <h1>Sala de Troféus</h1>}
        <p>O teu cofre de conquistas. Desbloqueia troféus e eterniza o teu legado.</p>
        <div className={s.heroLinks}><Link href="/jogar"><Gamepad2 size={16}/> Jogar <ChevronRight size={16}/></Link>{!embedded && <Link href="/perfil"><Award size={16}/> Ver perfil</Link>}</div>
      </div>
      <div data-vault-hero-art="true" aria-hidden="true"><TrophyArtwork id="vault"/></div>
    </section>
    <section className={s.overview} data-vault-overview="true" aria-label="Progresso global">
      <div className={s.overviewTop}>
        <div><span className={s.kicker}><ShieldCheck size={14}/> {haveSnapshot ? state.error ? 'Último progresso confirmado' : 'Progresso da tua conta' : 'Coleção nacional'}</span><h2>{haveSnapshot ? <>{fmt(completed)} <small>/ {fmt(total)}</small></> : <>{fmt(total)} <small>conquistas</small></>}</h2><p>{haveSnapshot ? 'Conquistas concluídas' : 'Objetivos reais para desbloquear'}</p></div>
        {haveSnapshot && <div className={s.ring} data-vault-ring="true" role="progressbar" aria-label="Conquistas concluídas" aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed} style={{'--progress':percent+'%'} as React.CSSProperties}><span>{percent}%</span><small>concluído</small></div>}
      </div>
      {haveSnapshot && <div className={s.metrics}>
        {ready > 0 && !state.error ? (
          <button type="button" className={s.readyMetric} aria-label={`${ready} ${ready === 1 ? 'recompensa disponível' : 'recompensas disponíveis'}`} onClick={selectReady}>
            <Gift size={20}/><span><b>{fmt(ready)}</b><small>Por receber</small></span><ChevronRight size={17} className={s.metricArrow}/>
          </button>
        ) : <div><Gift size={19}/><span><b>{fmt(ready)}</b><small>Por receber</small></span></div>}
        <div><CheckCircle2 size={19}/><span><b>{fmt(claimed)}</b><small>Recebidas</small></span></div>
      </div>}
    </section>
    {state.loading && <div className={s.notice} role="status"><RefreshCw className={s.spinner} size={19}/><span>A consultar o teu progresso…</span></div>}
    {state.authResolved && !state.signedIn && <div className={s.notice}><LockKeyhole size={21}/><span><strong>As tuas conquistas estão à tua espera.</strong><small>Inicia sessão para consultar o progresso e receber prémios.</small></span><Link className={s.noticeLink} href="/entrar?redirect=/conquistas">Entrar <ChevronRight size={15}/></Link></div>}
    {state.error && <div className={s.error} role="alert"><span>{state.error}{haveSnapshot ? ' Os números apresentados correspondem à última consulta.' : ''}</span><button type="button" disabled={!!state.pending} onClick={state.refresh}><RefreshCw size={16}/> Tentar novamente</button></div>}
    {feedback && <div className={feedback.error?s.error:s.notice} role={feedback.error?'alert':'status'}><span>{feedback.text}</span><button className={s.clear} aria-label="Fechar mensagem" onClick={()=>setFeedback(null)}><X size={18}/></button></div>}
    <section className={s.catalog} ref={listRef} aria-labelledby={embedded?'profile-achievement-list':'achievement-list'}>
      <div className={s.sectionHeading}><div><h2 id={embedded?'profile-achievement-list':'achievement-list'}>Coleção de troféus</h2><p>Cada troféu conta uma parte da tua história.</p></div><span role="status">{results.length} / {total}</span></div>
      <div className={s.controls}>
        <div className={s.search}><Search size={20}/><input aria-label="Pesquisar conquistas" placeholder="Pesquisar conquistas…" value={search} onChange={e=>setSearch(e.target.value)} type="search"/>{search && <button type="button" aria-label="Limpar pesquisa" onClick={()=>setSearch('')}><X size={18}/></button>}</div>
        <label className={s.select}><span>Tema</span><select aria-label="Filtrar por tema" value={category} onChange={e=>setCategory(e.target.value as AchievementCategory)}>{themes.map(t=><option key={t.id} value={t.id}>{t.label} ({t.id==='todas'?total:entries.filter(a=>a.item.category===t.id).length})</option>)}</select></label>
      </div>
      {haveSnapshot && <div className={s.filters} aria-label="Filtrar por estado">{filters.map(f=><button type="button" key={f.id} aria-pressed={filter===f.id} onClick={()=>setFilter(f.id)}>{f.label} <b>{counts[f.id]}</b></button>)}</div>}
      {results.length ? <div className={s.grid} data-vault-grid="true">{results.map(entry=><Card key={entry.item.id} entry={entry} state={state} onClaim={id=>void claim(id)}/>)}</div> : <div className={s.empty}><Search size={34}/><h3>Nenhuma conquista neste filtro</h3><p>Experimenta outro tema, estado ou palavra.</p><button type="button" onClick={reset}>Ver todas as conquistas</button></div>}
    </section>
    <div className={s.foot}><ShieldCheck size={17}/><span>Os prémios são atribuídos pelo servidor uma única vez. Acordas são moeda virtual do jogo.</span><Link href="/ajuda">Precisas de ajuda? <ChevronRight size={15}/></Link></div>
  </div>
}
