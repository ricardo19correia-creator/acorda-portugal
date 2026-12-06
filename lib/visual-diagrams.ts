import territories from '@/app/rankings/portugal-territories.json'
import { countChallenge, oddChallenge, sequenceChallenge, diagramId, DIAGRAM_COUNT, DISTRICTS, ISLANDS } from '@/lib/visual-questions'

const gold = '#f9d784'
const mint = '#85e9d0'
const coral = '#f6a78b'
const frame = (markup: string, viewBox = '0 0 760 480') => `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="480" viewBox="${viewBox}"><rect x="-1000" y="-1000" width="3000" height="3000" fill="#0b2427"/>${markup}</svg>`
const shape = (kind: number, cx: number, cy: number, radius: number, color: string) => {
  if (kind === 0) {
    const pts = Array.from({length:10}, (_,i) => {
      const r = i % 2 === 0 ? radius : radius * .44
      const angle = -Math.PI / 2 + i * Math.PI / 5
      return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`
    }).join(' ')
    return `<polygon points="${pts}" fill="${color}" />`
  }
  if (kind === 1) return `<circle cx="${cx}" cy="${cy}" r="${radius * .82}" fill="${color}"/>`
  if (kind === 2) return `<polygon points="${cx},${cy-radius} ${cx+radius},${cy+radius*.8} ${cx-radius},${cy+radius*.8}" fill="${color}"/>`
  return `<rect x="${cx-radius*.78}" y="${cy-radius*.78}" width="${radius*1.56}" height="${radius*1.56}" rx="7" fill="${color}" />`
}
const number = (n: number, x: number, y: number) => `<text x="${x}" y="${y}" text-anchor="middle" fill="#f3e7c9" font-family="sans-serif" font-weight="bold" font-size="29">${n}</text>`

function countSvg(i: number) {
  const { cells, shape: target } = countChallenge(i)
  const kinds = target === 'estrela' ? [0,1,2] : target === 'círculo' ? [1,2,0] : [2,0,1]
  return frame(cells.map((cell, n) => shape(kinds[cell], 92 + n % 5 * 144, 78 + Math.floor(n / 5) * 108, 40, [gold,mint,coral][(n * 7 + i) % 3])).join(''))
}
function oddSvg(i: number) {
  const { odd, changed, pattern } = oddChallenge(i)
  return frame(Array.from({length:4}, (_, p) => {
    const x = 22 + (p % 2) * 367, y = 16 + Math.floor(p/2) * 230
    return `<rect x="${x}" y="${y}" width="350" height="214" rx="20" fill="#14373c" stroke="#70948b" stroke-width="2"/>${number(p + 1, x + 24, y + 34)}` +
      pattern.map((kind, n) => shape(p === odd && n === changed ? (kind + 1) % 4 : kind, x+94+(n%3)*84,y+65+Math.floor(n/3)*86,31,[mint,gold,coral][n%3])).join('')
  }).join(''))
}
function arrow(direction: number, style: number, x: number, y: number, scale = 1) {
  const color = [gold,mint,coral][style]
  return `<g transform="translate(${x} ${y}) rotate(${direction*90}) scale(${scale})"><path d="M0 -43 L32 -8 H13 V40 H-13 V-8 H-32 Z" fill="${color}"/>${style===1?'<circle cx="0" cy="3" r="6" fill="#0b2427"/>':style===2?'<path d="M-7 12H7" stroke="#0b2427" stroke-width="4"/>':''}</g>`
}
function sequenceSvg(i: number) {
  const { directions, choices, shape: s } = sequenceChallenge(i)
  const row = [0,1,2,3].map(n => {
    const x=22+n*183
    return `<rect x="${x}" y="28" width="167" height="194" rx="19" fill="#14373c" stroke="#6b9b8a" stroke-width="2"/>` +
      (n<3 ? arrow(directions[n],s,x+83.5,124,1.3) : `<text x="${x+83.5}" y="150" font-family="sans-serif" font-weight="bold" font-size="72" fill="${gold}" text-anchor="middle">?</text>`)
  }).join('')
  const options = choices.map((d,n) => {
    const x=22+n*183
    return `<rect x="${x}" y="253" width="167" height="200" rx="19" fill="#112d33" stroke="#c7ac72" stroke-width="2"/>${arrow(d,s,x+83.5,328,1.1)}${number(n+1,x+83.5,429)}`
  }).join('')
  return frame(row+options)
}
function mapSvg(kind: 'district' | 'island', i: number) {
  const group = kind === 'district' ? territories.mainland : territories.azores
  const target = group[i]
  if (!target) return null
  const paths = group.map((area, index) => `<path d="${area.d}" fill="${i===index?gold:'#315c5c'}" stroke="${i===index?'#fff4bf':'#8ba6a2'}" stroke-width="${kind==='district' ? (i===index?1.6:.85) : (i===index?.65:.35)}" stroke-linejoin="round"/>`)
  // The target is painted last so its boundaries remain visible. Show the real relative island positions.
  const markup = paths.filter((_, n) => n !== i).join('') + paths[i]
  return frame(markup, kind === 'district' ? '190 14 255 490' : '20 48 145 272')
}
export function renderVisualDiagram(id: string): string | null {
  const match = /^v1-(district|island|count|odd|sequence)-(\d{2})$/.exec(id)
  if (!match) return null
  const i = Number(match[2]) - 1
  if (i < 0) return null
  if (match[1] === 'district' || match[1] === 'island') return mapSvg(match[1], i)
  if (i >= DIAGRAM_COUNT) return null
  return match[1] === 'count' ? countSvg(i) : match[1] === 'odd' ? oddSvg(i) : sequenceSvg(i)
}

export function visualDiagramIds() {
  const entries = [['district', DISTRICTS.length], ['island',ISLANDS.length], ['count',DIAGRAM_COUNT], ['odd',DIAGRAM_COUNT], ['sequence',DIAGRAM_COUNT]] as const
  return entries.flatMap(([kind,length]) => Array.from({length}, (_,i) => diagramId(kind,i)))
}
