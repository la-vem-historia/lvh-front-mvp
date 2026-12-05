import type { Paper, PaperColor, PaperType } from '@/lib/lvh/types'

// Papel das páginas: Pólen Soft, o creme levemente amarelado dos livros de qualidade.
// A textura imita o papel de verdade: relevo irregular sob luz rasante, manchas de densidade,
// fibras curtas em qualquer direção e alguns pontinhos, sem nenhum padrão regular.
// Fica na vitrine da landing; o livro de cada pessoa usa o papel que ela escolheu (paperStyle, abaixo)
export const PAPER = '#efe7d4'

const svg = (content: string) => `url("data:image/svg+xml;utf8,${encodeURIComponent(content)}")`

// Relevo: ruído iluminado de lado, centrado no cinza médio para clarear e escurecer o creme (soft-light)
const RELIEF = svg(
  "<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320'><filter id='r' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.05' numOctaves='5' seed='3' stitchTiles='stitch' result='n'/><feDiffuseLighting in='n' surfaceScale='2' lighting-color='#fff'><feDistantLight azimuth='225' elevation='55'/></feDiffuseLighting><feComponentTransfer><feFuncR type='linear' slope='1.25' intercept='-0.525'/><feFuncG type='linear' slope='1.25' intercept='-0.525'/><feFuncB type='linear' slope='1.25' intercept='-0.525'/></feComponentTransfer></filter><rect width='100%' height='100%' filter='url(#r)'/></svg>"
)

// Fibras: as cristas de um ruído turbulento viram fios curtos e tortos, em todas as direções
const FIBERS = svg(
  "<svg xmlns='http://www.w3.org/2000/svg' width='360' height='360'><filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='turbulence' baseFrequency='0.07' numOctaves='1' seed='7' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.5  0 0 0 0 0.42  0 0 0 0 0.28  -20 0 0 0 0.08'/></filter><rect width='100%' height='100%' filter='url(#f)'/></svg>"
)

// Pontinhos esparsos, como as impurezas que aparecem no papel
const SPECKS = svg(
  "<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='s' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.75' numOctaves='1' seed='11' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.38  0 0 0 0 0.32  0 0 0 0 0.24  6 0 0 0 -4.75'/></filter><rect width='100%' height='100%' filter='url(#s)'/></svg>"
)

// Manchas suaves: o papel não tem a mesma densidade em toda a folha
const MOTTLE = svg(
  "<svg xmlns='http://www.w3.org/2000/svg' width='600' height='600'><filter id='m' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.01' numOctaves='3' seed='5' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.55  0 0 0 0 0.45  0 0 0 0 0.3  0 0 0 0.08 0'/></filter><rect width='100%' height='100%' filter='url(#m)'/></svg>"
)

export const PAPER_STYLE = {
  backgroundColor: PAPER,
  backgroundImage: `${SPECKS}, ${FIBERS}, ${RELIEF}, ${MOTTLE}`,
  backgroundBlendMode: 'normal, normal, soft-light, normal'
}

// Papéis que a pessoa escolhe: a cor e o tipo, para o livro e para o cartão de resposta.
// O tipo é só textura, desenhada por cima da cor; por isso qualquer tipo combina com qualquer cor
export const PAPER_COLORS: Record<PaperColor, { label: string; hex: string }> = {
  // A mesma cor do fundo do site (--lvh-cream): o cartão se destaca só pela textura e pela sombra
  marfim: { label: 'Marfim', hex: '#fffef2' },
  creme: { label: 'Creme', hex: '#f8f3e6' },
  branco: { label: 'Branco', hex: '#fbfaf6' }
}

export const PAPER_TYPES: Record<PaperType, { label: string; hint: string }> = {
  datilografia: { label: 'Datilografia', hint: 'Liso, com pontinhos discretos, como papel de máquina de escrever.' },
  reciclado: { label: 'Reciclado', hint: 'Mais pontinhos e fiapos à vista, como papel feito à mão.' }
}

export const DEFAULT_PAPER: Paper = { color: 'marfim', type: 'datilografia' }

// Pontinhos: só os picos mais altos do ruído viram ponto, com borda firme e um pouco transparentes
const specks = (size: number, frequency: number, seed: number, [r, g, b]: number[], threshold: number, opacity: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'><filter id='s' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='${frequency}' numOctaves='2' seed='${seed}' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  30 0 0 0 ${threshold}'/><feComponentTransfer><feFuncA type='linear' slope='${opacity}'/></feComponentTransfer></filter><rect width='100%' height='100%' filter='url(#s)'/></svg>`
  )

// Granulação: um véu marrom bem leve que varia de ponto a ponto, como a fibra do papel
const grain = (strength: number, offset: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='g' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='4' seed='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.5  0 0 0 0 0.42  0 0 0 0 0.3  ${strength} 0 0 0 ${offset}'/></filter><rect width='100%' height='100%' filter='url(#g)'/></svg>`
  )

// Manchas bem leves de densidade, para o papel não parecer chapado
const mottle = (opacity: number) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='500' height='500'><filter id='m' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.012' numOctaves='3' seed='9' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.55  0 0 0 0 0.46  0 0 0 0 0.32  0 0 0 ${opacity} 0'/></filter><rect width='100%' height='100%' filter='url(#m)'/></svg>`
  )

// Duas camadas de pontinhos com ladrilhos de tamanhos diferentes, para o padrão não se repetir à vista
const FINE_SPECKS = specks(233, 0.6, 21, [0.4, 0.35, 0.29], -23.75, 0.65)
const LARGE_SPECKS = specks(347, 0.32, 44, [0.36, 0.31, 0.25], -24.6, 0.7)

const TEXTURES: Record<PaperType, string[]> = {
  // A referência de máquina de escrever: granulação fina e poucos pontinhos espalhados
  datilografia: [LARGE_SPECKS, FINE_SPECKS, grain(0.4, -0.15), mottle(0.1)],
  // Mais pontinhos, alguns azulados como restos de papel tingido, e fiapos à vista
  reciclado: [
    specks(233, 0.6, 21, [0.36, 0.3, 0.24], -22.6, 0.8),
    LARGE_SPECKS,
    specks(300, 0.5, 63, [0.3, 0.38, 0.5], -24.3, 0.6),
    FIBERS,
    grain(0.55, -0.2),
    mottle(0.12)
  ]
}

export const paperStyle = ({ color, type }: Paper = DEFAULT_PAPER) => ({
  backgroundColor: PAPER_COLORS[color].hex,
  backgroundImage: TEXTURES[type].join(', ')
})
