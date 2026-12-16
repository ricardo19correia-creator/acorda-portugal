'use client'

import { useId, useMemo, useRef, useState } from 'react'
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
function TrophyArtwork({ id }: { id: string }) {
  const unique = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [light, shape, engraving] = trophyMotifs[id] || trophyMotifs.vault
  const metal = unique + '-metal', glow = unique + '-glow', base = unique + '-base', shine = unique + '-shine'
  return <svg viewBox="0 0 320 188" width="320" height="188" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id={metal} x1="0%" y1="0%" x2="95%" y2="100%"><stop stopColor="#fff8d8"/><stop offset=".18" stopColor={light}/><stop offset=".32" stopColor="#fafff7"/><stop offset=".52" stopColor={light}/><stop offset=".78" stopColor="#304151"/><stop offset="1" stopColor={light}/></linearGradient>
      <radialGradient id={glow}><stop stopColor={light} stopOpacity=".33"/><stop offset="1" stopColor={light} stopOpacity="0"/></radialGradient>
      <linearGradient id={base} x2="0%" y2="100%"><stop stopColor="#3b5360"/><stop offset=".42" stopColor="#14222d"/><stop offset="1" stopColor="#030a12"/></linearGradient>
      <linearGradient id={shine}><stop stopColor={light} stopOpacity="0"/><stop offset=".5" stopColor={light}/><stop offset="1" stopColor={light} stopOpacity="0"/></linearGradient>
    </defs>
    <rect width="320" height="188" fill="#060d16"/>
    <ellipse cx="160" cy="85" rx="151" ry="104" fill={'url(#'+glow+')'}/>
    <g fill="none" stroke={light} strokeOpacity=".22"><circle cx="160" cy="81" r="73" strokeDasharray="1 6"/><circle cx="160" cy="81" r="65"/><path d="M75 81H35L17 63V18H57 M245 81H285L303 63V18H263 M25 142H86 M234 142H295 M103 10H125 M195 10H217"/><path d="M20 109 40 129H79 M300 109 280 129H241" strokeDasharray="3 5"/></g>
    <g fill={light} opacity=".7"><circle cx="43" cy="43" r="1.5"/><circle cx="277" cy="43" r="1.5"/><circle cx="88" cy="21" r="1"/><circle cx="232" cy="21" r="1"/><circle cx="64" cy="106" r="1"/><circle cx="256" cy="106" r="1"/></g>
    <ellipse cx="160" cy="161" rx="93" ry="13" fill={'url(#'+glow+')'}/>
    <path d="M106 145H214L236 158V168L214 177H106L84 168V158Z" fill={'url(#'+base+')'} stroke={light} strokeOpacity=".55"/>
    <path d="M84 158 106 166H214L236 158 M106 145 84 158 M214 145 236 158" fill="none" stroke={light} strokeOpacity=".65"/>
    <path d="M117 171H203" stroke={'url(#'+shine+')'} strokeWidth="2"/>
    <g transform="translate(103 18) scale(1.14)" strokeLinejoin="round" strokeLinecap="round">
      <path d={shape} transform="translate(3 5)" fill="#050a10" stroke="#111e28" strokeWidth="4" fillRule="evenodd"/>
      <path d={shape} fill={'url(#'+metal+')'} stroke={light} strokeWidth="1.7" fillRule="evenodd"/>
      <path d={shape} fill="none" stroke="#fff9db" strokeOpacity=".65" strokeWidth=".55"/>
      <path d={engraving} stroke="#07111b" strokeWidth="3.1" fill="none" opacity=".8"/>
      <path d={engraving} stroke="#fff2cb" strokeWidth="1.15" fill="none" opacity=".9"/>
    </g>
    <path d="M30 182H290" stroke={'url(#'+shine+')'} strokeOpacity=".6"/>
  </svg>
}
const vaultCss = `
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
        <div data-vault-art="true"><TrophyArtwork id={item.id}/><span data-vault-stamp="true"><StatusIcon size={11}/>{appearance === 'claimed' ? 'Recebida' : appearance === 'ready' ? 'Desbloqueada' : appearance === 'locked' ? 'Por conquistar' : 'Por confirmar'}</span></div>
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
