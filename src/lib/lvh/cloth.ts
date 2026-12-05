import type { CSSProperties } from 'react'

// Tecido de capa dura (book cloth), desenhado em SVG para ficar leve e nítido em qualquer tela.
// A trama é uma tela (plain weave) de verdade, com os fios entortados e com grossura irregular, e uma luz
// rasante sobre esse relevo faz cada fio ter brilho e sombra. A textura sai em cinza e é misturada à cor da capa
// em "overlay": cinza médio não muda nada, mais claro vira brilho e mais escuro vira sombra, em qualquer cor
const TILE = 240
// Contraste do relevo e ajuste para a média cair no cinza neutro do overlay
const CONTRAST = 0.4
const OFFSET = 0.277

const svg = (content: string) =>
  `url("data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${TILE}' height='${TILE}'>${content}</svg>`
  )}")`

// Largura de cada fio, em px. Tecido de verdade é mais fino que isso, mas na tela precisa ser um pouco
// exagerado para a trama aparecer
const THREAD = 2.4
const CELL = THREAD * 2

// Tela (plain weave): em cada cruzamento um fio passa por cima do outro, alternando como num tabuleiro.
// Cada pedaço de fio visível é um grão alongado, claro no meio e escuro onde mergulha
const float = (cx: number, cy: number, horizontal: boolean) =>
  `<ellipse cx='${cx}' cy='${cy}' rx='${THREAD * (horizontal ? 0.62 : 0.4)}' ry='${THREAD * (horizontal ? 0.4 : 0.62)}' fill='url(#g)'/>`
const WEAVE_PATTERN =
  `<defs><radialGradient id='g'><stop offset='0' stop-color='#fff'/><stop offset='0.55' stop-color='#bbb'/><stop offset='1' stop-color='#000'/></radialGradient>` +
  `<pattern id='p' width='${CELL}' height='${CELL}' patternUnits='userSpaceOnUse'><rect width='${CELL}' height='${CELL}'/>` +
  float(THREAD / 2, THREAD / 2, true) +
  float(THREAD * 1.5, THREAD * 1.5, true) +
  float(THREAD * 1.5, THREAD / 2, false) +
  float(THREAD / 2, THREAD * 1.5, false) +
  `</pattern></defs>`

// O relevo é calculado sobre o ladrilho repetido e só o do meio aparece: a luz e o desvio dos fios nas bordas
// enxergam os vizinhos certos e o ladrilho emenda sem costura
const tile = `x='0' y='0' width='${TILE}' height='${TILE}'`
const noise = (frequency: string, seed: number, result: string) =>
  `<feTurbulence ${tile} type='fractalNoise' baseFrequency='${frequency}' numOctaves='2' seed='${seed}' stitchTiles='stitch'/>` +
  `<feTile result='${result}'/>`
const WEAVE = svg(
  WEAVE_PATTERN +
    `<filter id='w' filterUnits='userSpaceOnUse' primitiveUnits='userSpaceOnUse' x='-${TILE}' y='-${TILE}' width='${TILE * 3}' height='${TILE * 3}' color-interpolation-filters='sRGB'>` +
    // Fios não são retos: um desvio suave e largo entorta a trama
    noise('0.045', 3, 'wobble') +
    `<feDisplacementMap in='SourceGraphic' in2='wobble' scale='2.2' xChannelSelector='R' yChannelSelector='G' result='threads'/>` +
    // Fios mais grossos e mais finos ao longo do tecido (nós e falhas do fio, os "slubs")
    noise('0.018 0.5', 7, 'weft') +
    noise('0.5 0.018', 13, 'warp') +
    `<feComposite in='weft' in2='warp' operator='arithmetic' k2='0.5' k3='0.5' result='slub'/>` +
    `<feComposite in='threads' in2='slub' operator='arithmetic' k1='1.1' k2='0.45' result='height'/>` +
    // A altura vai para o alfa, que é o que a luz usa como relevo
    `<feColorMatrix in='height' values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0' result='bump'/>` +
    `<feDiffuseLighting in='bump' surfaceScale='1.4' diffuseConstant='1' lighting-color='white' result='lit'>` +
    `<feDistantLight azimuth='235' elevation='52'/></feDiffuseLighting>` +
    // Centraliza no cinza médio, que no overlay é neutro
    `<feComponentTransfer in='lit'>${['R', 'G', 'B'].map(c => `<feFunc${c} type='linear' slope='${CONTRAST}' intercept='${OFFSET}'/>`).join('')}</feComponentTransfer>` +
    `</filter><rect x='-${TILE}' y='-${TILE}' width='${TILE * 3}' height='${TILE * 3}' fill='url(#p)' filter='url(#w)'/>`
)

// Fiapos claros soltos na superfície, como o felpudo de um tecido de algodão
const LINT = svg(
  `<filter id='l' x='0' y='0' width='100%' height='100%'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='0.5 0.9' numOctaves='2' seed='31' stitchTiles='stitch'/>` +
    `<feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 34 -25.2'/>` +
    `<feComponentTransfer><feFuncA type='linear' slope='0.22'/></feComponentTransfer>` +
    `</filter><rect width='100%' height='100%' filter='url(#l)'/>`
)

// Fundo de qualquer superfície forrada de tecido: capa, contracapa e as bordas do papelão
export const clothStyle = (cloth: string): CSSProperties => ({
  backgroundColor: cloth,
  backgroundImage: `${LINT}, ${WEAVE}`,
  backgroundBlendMode: 'normal, overlay'
})

// Douração (hot stamping): o metal tem um brilho que corre na diagonal e acompanha a trama, porque a folha é
// prensada sobre o tecido. Vai recortada no formato das letras
export const foilStyle = (foil: string): CSSProperties => ({
  backgroundColor: foil,
  backgroundImage: `${WEAVE}, linear-gradient(105deg, color-mix(in srgb, ${foil} 94%, black) 0%, ${foil} 35%, color-mix(in srgb, ${foil} 88%, white) 50%, ${foil} 65%, color-mix(in srgb, ${foil} 94%, black) 100%)`,
  backgroundBlendMode: 'overlay, normal',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent'
})
