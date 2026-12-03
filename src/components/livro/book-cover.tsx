import type { CSSProperties } from 'react'

import Cantoneiras from '@/components/livro/cantoneiras'

import type { CoverColor, PhotoCorners } from '@/lib/lvh/types'
import { cn } from '@/lib/utils'
import { clothStyle, foilStyle } from '@/lib/lvh/cloth'
import { paperStyle } from '@/lib/lvh/paper'
import { DEFAULT_COVER_TITLE } from '@/lib/lvh/livros'

// Cores de capa: tecido e douração (o "hot stamping" dos títulos)
export const coverColors: Record<CoverColor, { label: string; cloth: string; foil: string }> = {
  verde: { label: 'Verde', cloth: '#1d4a2a', foil: '#e9d9aa' },
  terracota: { label: 'Terral', cloth: '#8a4a2e', foil: '#f2e0bd' },
  marinho: { label: 'Navy', cloth: '#1f2b43', foil: '#e7d6a4' },
  areia: { label: 'Areia', cloth: '#d6c9ae', foil: '#3b3024' }
}

// Acabamento da capa dura por cima do tecido: o tecido dobra sobre as bordas do papelão (borda um pouco mais
// escura e gasta) e a luz, que vem do alto à direita, clareia esse canto e escurece de leve o lado da lombada
const Finish = () => (
  <>
    <span
      aria-hidden='true'
      className='absolute inset-0'
      style={{
        background: 'linear-gradient(225deg, rgb(255 255 255 / 0.07) 0%, transparent 45%, rgb(0 0 0 / 0.07) 100%)'
      }}
    />
    <span
      aria-hidden='true'
      className='absolute inset-0 rounded-[inherit]'
      style={{
        boxShadow:
          'inset 0 0 0 1px rgb(0 0 0 / 0.16), inset 0 1px 0 1px rgb(255 255 255 / 0.05), inset 0 0 3cqw rgb(0 0 0 / 0.14)'
      }}
    />
  </>
)

// Vinco da dobradiça: o tecido afunda num canal raso entre a lombada e a capa
const Hinge = ({ side }: { side: 'left' | 'right' }) => (
  <span
    aria-hidden='true'
    className={cn('absolute inset-y-0 w-[7cqw]', side === 'left' ? 'left-0' : 'right-0')}
    style={{
      background: `linear-gradient(to ${side === 'left' ? 'right' : 'left'}, rgb(0 0 0 / 0.32) 0%, rgb(255 255 255 / 0.06) 45%, rgb(0 0 0 / 0) 62%, rgb(0 0 0 / 0.22) 78%, rgb(255 255 255 / 0.07) 88%, rgb(0 0 0 / 0) 100%)`
    }}
  />
)

// Grão de foto revelada: ruído fino em cinza, misturado em overlay para não mudar as cores
const PHOTO_GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='g'><feTurbulence type='fractalNoise' baseFrequency='1.1' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%' height='100%' filter='url(%23g)'/></svg>\")"

// Medidas da foto, em cqw da capa: a cópia tem margem de papel em volta da imagem 4:5
const PHOTO = { width: 46, margin: 3.4 }
const PHOTO_HEIGHT = ((PHOTO.width - PHOTO.margin * 2) * 5) / 4 + PHOTO.margin * 2

// Gerador pseudoaleatório com semente: o recorte sai irregular, mas igual no servidor e no navegador
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// Borda serrilhada de tesoura de picotar, como nas fotos antigas: ondas de largura e fundura desiguais, com
// a linha da borda ondulando de leve. Vira uma máscara em SVG esticada sobre a foto
const deckleMask = () => {
  const random = seeded(7)
  const width = 1000
  const height = Math.round((width * PHOTO_HEIGHT) / PHOTO.width)
  const inset = 11
  const corners: [number, number][] = [
    [inset, inset],
    [width - inset, inset],
    [width - inset, height - inset],
    [inset, height - inset]
  ]
  let path = `M${corners[0][0]} ${corners[0][1]}`

  corners.forEach(([x0, y0], index) => {
    const [x1, y1] = corners[(index + 1) % 4]
    const length = Math.hypot(x1 - x0, y1 - y0)
    const [dx, dy] = [(x1 - x0) / length, (y1 - y0) / length]
    // Normal para fora do retângulo (o contorno vai no sentido horário)
    const [nx, ny] = [dy, -dx]
    const phase = random() * 6
    let travelled = 0

    while (travelled < length) {
      const step = Math.min(15 + random() * 16, length - travelled)
      const next = travelled + step
      const sway = (t: number) => Math.sin(t / 90 + phase) * 2.2
      // Fundo do vão entre duas ondas, um pouco para dentro e nunca no mesmo lugar
      const notch = next >= length ? 0 : -(1 + random() * 3.5)
      const peak = 6 + random() * 7
      const mid = travelled + step / 2
      const cx = x0 + dx * mid + nx * (peak + sway(mid))
      const cy = y0 + dy * mid + ny * (peak + sway(mid))
      const ex = x0 + dx * next + nx * (notch + sway(next))
      const ey = y0 + dy * next + ny * (notch + sway(next))
      path += ` Q${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`
      travelled = next
    }
  })

  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${width} ${height}' preserveAspectRatio='none'><path d='${path} Z'/></svg>`
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`
}

const DECKLE = deckleMask()
const DECKLE_STYLE: CSSProperties = {
  maskImage: DECKLE,
  WebkitMaskImage: DECKLE,
  maskSize: '100% 100%',
  WebkitMaskSize: '100% 100%',
  maskRepeat: 'no-repeat',
  WebkitMaskRepeat: 'no-repeat'
}

// Foto da capa: uma cópia revelada em papel creme com a borda serrilhada, presa por quatro cantoneiras.
// A sombra é curta, de papel encostado no tecido, e a imagem ganha o tom e o grão de papel fotográfico
const MountedPhoto = ({ src, corners }: { src?: string; corners: PhotoCorners }) => (
  <div
    aria-hidden='true'
    className='relative'
    style={{
      width: `${PHOTO.width}cqw`,
      filter: 'drop-shadow(0 0.1cqw 0.08cqw rgb(0 0 0 / 0.3)) drop-shadow(0 0.3cqw 0.4cqw rgb(0 0 0 / 0.12))'
    }}
  >
    <div
      style={{
        padding: `${PHOTO.margin}cqw`,
        ...paperStyle({ color: 'creme', type: 'datilografia' }),
        ...DECKLE_STYLE
      }}
    >
      <div className='relative'>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt=''
            className='aspect-[4/5] w-full object-cover'
            style={{
              filter: 'sepia(0.12) saturate(0.92) contrast(0.95) brightness(1.02)'
            }}
          />
        ) : (
          // Sem foto ainda: uma cópia em tons de bege, com o convite no meio, para mostrar onde a foto entra
          <div
            className='flex aspect-[4/5] w-full items-center justify-center'
            style={{
              background: 'radial-gradient(120% 90% at 30% 20%, #ece3d1 0%, #ddd0b8 55%, #cbbb9f 100%)'
            }}
          >
            <span className='font-heading text-[4.4cqw] text-[#7d6c52] italic'>Sua foto aqui</span>
          </div>
        )}
        <span className='absolute inset-0 opacity-25 mix-blend-overlay' style={{ backgroundImage: PHOTO_GRAIN }} />
        {/* A borda da imagem um pouco mais escura, como cópia de laboratório */}
        <span
          className='absolute inset-0'
          style={{
            boxShadow: 'inset 0 0 0 0.5px rgb(0 0 0 / 0.2), inset 0 0 2.5cqw rgb(60 40 20 / 0.14)'
          }}
        />
      </div>
    </div>
    <Cantoneiras kind={corners} size='8cqw' offset='0.3cqw' />
  </div>
)

type BookCoverProps = {
  // Título grande no centro; quem escreveu vem logo abaixo do fio, em itálico
  title?: string
  author: string
  color?: CoverColor
  photo?: string
  // Sem foto, mostra o lugar dela com "Sua foto aqui" (no app, para quem ainda vai escolher a foto)
  photoPlaceholder?: boolean
  // Cantoneiras que seguram a foto
  photoCorners?: PhotoCorners
  year?: number
  className?: string
}

// Capa em proporção de livro (A5); tudo em cqw para escalar com a largura
const BookCover = ({
  title = DEFAULT_COVER_TITLE,
  author,
  color = 'verde',
  photo,
  photoPlaceholder = false,
  photoCorners = 'couro',
  year,
  className
}: BookCoverProps) => {
  const { cloth, foil } = coverColors[color]
  const showPhoto = Boolean(photo) || photoPlaceholder
  // A douração afunda no tecido: sombra na borda de cima da letra e um fio de luz na de baixo
  const stamped: CSSProperties = {
    ...foilStyle(foil),
    filter:
      color === 'areia'
        ? 'drop-shadow(0 0.5px 0 rgb(255 255 255 / 0.4))'
        : 'drop-shadow(0 -0.5px 0 rgb(0 0 0 / 0.45)) drop-shadow(0 0.5px 0 rgb(255 255 255 / 0.08))'
  }

  return (
    <div
      className={cn('@container relative aspect-[440/622] w-full overflow-hidden select-none', className)}
      style={clothStyle(cloth)}
    >
      <Hinge side='left' />
      <Finish />

      <div className='relative flex h-full flex-col items-center py-[9cqw] pr-[9cqw] pl-[15cqw] text-center'>
        <span className='text-[2.4cqw] font-medium tracking-[0.32em] uppercase' style={stamped}>
          Lá Vem História
        </span>

        <div className='flex flex-1 flex-col items-center justify-center gap-[5cqw]'>
          {showPhoto && <MountedPhoto src={photo} corners={photoCorners} />}

          <div className='flex flex-col items-center gap-[3cqw]'>
            <span
              className={cn('font-heading leading-[1.05] text-balance', showPhoto ? 'text-[8cqw]' : 'text-[10.5cqw]')}
              style={stamped}
            >
              {title}
            </span>
            <span aria-hidden='true' className='h-px w-[10cqw] opacity-60' style={{ backgroundColor: foil }} />
            <span className='font-heading text-[4.6cqw] italic' style={stamped}>
              {author}
            </span>
          </div>
        </div>

        {year && (
          <span className='text-[2.6cqw] tracking-[0.25em]' style={stamped}>
            {year}
          </span>
        )}
      </div>
    </div>
  )
}

// Contracapa: o mesmo tecido, com a lombada à direita e a marca discreta no pé
export const BookBack = ({ color = 'verde', className }: { color?: CoverColor; className?: string }) => {
  const { cloth, foil } = coverColors[color]

  return (
    <div
      className={cn('@container relative aspect-[440/622] w-full overflow-hidden', className)}
      style={clothStyle(cloth)}
    >
      <Hinge side='right' />
      <Finish />
      <span
        className='absolute inset-x-0 bottom-[9cqw] text-center text-[2.4cqw] font-medium tracking-[0.32em] uppercase'
        style={{ ...foilStyle(foil), opacity: 0.85 }}
      >
        Lá Vem História
      </span>
    </div>
  )
}

export default BookCover
