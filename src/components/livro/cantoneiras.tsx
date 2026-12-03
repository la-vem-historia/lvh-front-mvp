import type { CSSProperties } from 'react'

import type { PhotoCorners } from '@/lib/lvh/types'

// Cantoneiras de álbum que seguram as fotos, na capa e nas páginas do livro. Duas versões:
// - couro preto: fosco, com fibra de feltro e um friso em baixo-relevo
// - papel kraft: marrom de papel, com fibras claras e dois frisos em alto-relevo, como as de cartela autocolante
export const CORNER_OPTIONS: Record<PhotoCorners, { label: string; swatch: string }> = {
  couro: { label: 'Couro preto', swatch: '#1f201f' },
  kraft: { label: 'Papel kraft', swatch: '#b38a5d' }
}

// Formato em L: os dois braços terminam em ponta chanfrada, com um degrau por dentro (o lugar da ponta da foto)
const SHAPE = 'M2 2 L97 3.5 L65 37 L37 37 L37 65 L3.5 97 Z'
// Frisos que acompanham a borda, um pouco para dentro
const RIM = 'M9 9 L84 9.5 L61.5 31 L31 31 L31 61.5 L9.5 84 Z'
const INNER_RIM = 'M15 15 L68 15.5 L59.4 24 L24 24 L24 59.4 L15.5 68 Z'

const LOOK = {
  couro: {
    fill: '#1f201f',
    fiber: '0.08 0 0 0 -0.03',
    fiberColor: '1  0 0 0 0 1  0 0 0 0 1',
    shade: 'rgb(0 0 0 / 0.4)',
    softShade: 'rgb(0 0 0 / 0.34)',
    edgeLight: 'rgb(255 255 255 / 0.1)'
  },
  kraft: {
    fill: '#b38a5d',
    fiber: '0.3 0 0 0 -0.1',
    fiberColor: '1  0 0 0 0 0.93  0 0 0 0 0.82',
    shade: 'rgb(60 40 20 / 0.4)',
    softShade: 'rgb(60 40 20 / 0.32)',
    edgeLight: 'rgb(255 240 215 / 0.35)'
  }
} as const

// Cada canto é a mesma peça espelhada
const PLACES = [
  { top: true, left: true, flip: 'none' },
  { top: true, left: false, flip: 'scaleX(-1)' },
  { top: false, left: true, flip: 'scaleY(-1)' },
  { top: false, left: false, flip: 'scale(-1, -1)' }
] as const

// Uma cantoneira. A sombra fica no invólucro, que não é espelhado: ela cai para o mesmo lado nos quatro cantos
// (para baixo e um pouco para a esquerda, com a luz vindo do alto à direita), mesmo com a peça espelhada por dentro
export const Corner = ({
  kind,
  style,
  flip = 'none',
  size
}: {
  kind: PhotoCorners
  style: CSSProperties
  flip?: string
  // Tamanho da peça, para a sombra acompanhar a escala
  size: string
}) => {
  const look = LOOK[kind]
  const filterId = `lvh-cantoneira-${kind}`

  return (
    <span
      aria-hidden='true'
      className='absolute'
      style={{
        ...style,
        filter: `drop-shadow(calc(-1 * ${size} / 40) calc(${size} / 22) calc(${size} / 20) ${look.softShade}) drop-shadow(0 0 calc(${size} / 110) ${look.shade})`
      }}
    >
      <svg viewBox='0 0 100 100' className='size-full overflow-visible' style={{ transform: flip }}>
        <defs>
          <filter id={filterId} x='0' y='0' width='100%' height='100%'>
            <feTurbulence type='fractalNoise' baseFrequency='0.45' numOctaves='3' seed={kind === 'couro' ? 5 : 12} />
            <feColorMatrix values={`0 0 0 0 ${look.fiberColor}  ${look.fiber}`} />
            <feComposite in2='SourceGraphic' operator='in' result='fibra' />
            <feMerge>
              <feMergeNode in='SourceGraphic' />
              <feMergeNode in='fibra' />
            </feMerge>
          </filter>
          <clipPath id={`${filterId}-forma`}>
            <path d={SHAPE} />
          </clipPath>
          {/* Relevo pressionado no papel: linhas de luz e sombra macias, nunca um traço desenhado */}
          <filter id={`${filterId}-relevo`} x='-10%' y='-10%' width='120%' height='120%'>
            <feGaussianBlur stdDeviation='0.45' />
          </filter>
          {/* Volume do papel: um pouco mais claro onde a luz bate (no alto) e mais fechado embaixo */}
          <linearGradient id={`${filterId}-tom`} x1='0' y1='0' x2='1' y2='1'>
            <stop offset='0' stopColor='#fff' stopOpacity='0.12' />
            <stop offset='0.5' stopColor='#fff' stopOpacity='0' />
            <stop offset='1' stopColor='#000' stopOpacity='0.12' />
          </linearGradient>
        </defs>
        <path
          d={SHAPE}
          fill={look.fill}
          stroke={look.fill}
          strokeWidth='3'
          strokeLinejoin='round'
          filter={`url(#${filterId})`}
        />
        <path d={SHAPE} fill={`url(#${filterId}-tom)`} />
        {/* Espessura do papel: só um fio de luz macio logo dentro do corte, sem contorno escuro */}
        <g clipPath={`url(#${filterId}-forma)`} filter={`url(#${filterId}-relevo)`}>
          <path d={SHAPE} fill='none' stroke={look.edgeLight} strokeWidth='3' strokeLinejoin='round' />
        </g>
        <g filter={`url(#${filterId}-relevo)`}>
          {(kind === 'couro' ? [RIM] : [RIM, INNER_RIM]).map(rim => (
            <g key={rim}>
              {/* Sombra de um lado da linha e luz do outro: o friso parece pressionado no papel */}
              <path
                d={rim}
                fill='none'
                stroke={kind === 'couro' ? 'rgb(0 0 0 / 0.4)' : 'rgb(90 58 28 / 0.3)'}
                strokeWidth='1.6'
                strokeLinejoin='round'
                transform='translate(0.5 0.5)'
              />
              <path
                d={rim}
                fill='none'
                stroke={kind === 'couro' ? 'rgb(255 255 255 / 0.06)' : 'rgb(255 240 215 / 0.32)'}
                strokeWidth='1.4'
                strokeLinejoin='round'
                transform='translate(-0.5 -0.5)'
              />
            </g>
          ))}
        </g>
      </svg>
    </span>
  )
}

// As quatro cantoneiras em volta de uma foto. O pai precisa ser `relative`.
// size é o tamanho de cada peça; offset, quanto ela passa para fora da borda da foto (as duas em qualquer unidade
// CSS, para servir na capa, em cqw, e nas páginas, em px)
const Cantoneiras = ({ kind, size, offset }: { kind: PhotoCorners; size: string; offset: string }) => (
  <>
    {PLACES.map(place => (
      <Corner
        key={place.flip}
        kind={kind}
        flip={place.flip}
        size={size}
        style={{
          width: size,
          height: size,
          [place.top ? 'top' : 'bottom']: `calc(-1 * ${offset})`,
          [place.left ? 'left' : 'right']: `calc(-1 * ${offset})`
        }}
      />
    ))}
  </>
)

export default Cantoneiras
