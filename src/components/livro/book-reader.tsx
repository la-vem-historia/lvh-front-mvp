'use client'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode
} from 'react'

import { createPortal } from 'react-dom'

import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExpandIcon,
  ZoomInIcon,
  ZoomOutIcon
} from 'lucide-react'
import { PageFlip } from 'page-flip'
import 'page-flip/src/Style/stPageFlip.css'

import { Button } from '@/components/ui/button'
import Lightbox from '@/components/app/lightbox'
import AudioMark from '@/components/livro/audio-mark'
import AudioQr from '@/components/livro/audio-qr'
import IndiceLivro, { fold } from '@/components/livro/indice-livro'
import BookCover, { BookBack, coverColors } from '@/components/livro/book-cover'
import Cantoneiras from '@/components/livro/cantoneiras'
import {
  PAGE_FORMATS,
  blockClassName,
  contentSize,
  blockHeight,
  contributorLabel,
  paginate,
  type FlowBlock,
  type Page,
  type PageFormat
} from '@/components/livro/paginate'

import { clothStyle } from '@/lib/lvh/cloth'
import { PAPER_COLORS, paperStyle } from '@/lib/lvh/paper'
import type { Book, PhotoCorners } from '@/lib/lvh/types'
import { cn } from '@/lib/utils'
import { carregarFontesDoLivro } from '@/lib/lvh/fontes-do-livro'

const MAX_SCALE = 1.35
// No modo de leitura o livro pode crescer bem mais: muita gente que vai ler enxerga pouco, e o texto precisa
// ficar grande em telas grandes
const IMMERSIVE_MAX_SCALE = 1.8
// Zoom por cima do tamanho que cabe na tela: 100% é o livro inteiro visível
const ZOOM_STEPS = [0.75, 1, 1.25, 1.5, 2]
// Tinta: marrom-grafite quente, como tinta de gráfica, nunca preto puro
export const INK = '#2a231c'

const listNames = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : names[0]

// Foto impressa e colada na página: borda branca do tamanho da foto, sem cortar nada.
// Um clique abre a foto inteira no centro da tela
const PhotoPrint = ({
  block,
  maxWidth,
  maxHeight,
  still,
  corners
}: {
  block: Extract<FlowBlock, { type: 'photo' }>
  maxWidth: number
  maxHeight: number
  still?: boolean
  // Cantoneiras que prendem a foto na página, as mesmas da capa
  corners: PhotoCorners
}) => {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])

  return (
    <>
      <button
        type='button'
        onClick={() => setOpen(true)}
        disabled={still}
        aria-label={`Ampliar a foto: ${block.alt}`}
        className={cn(
          'relative inline-flex cursor-zoom-in flex-col disabled:cursor-default disabled:hover:scale-100 rounded-[2.5px] bg-page p-[7px] shadow-[0_1px_2px_rgb(60_45_30/0.12),0_3px_10px_rgb(60_45_30/0.16)] transition-transform hover:scale-[1.02]',
          block.caption || still ? 'pb-2' : 'pb-[7px]'
        )}
        style={{ transform: `rotate(${block.tilt * 1.2}deg)` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={block.src}
          alt={block.alt}
          className='h-auto w-auto rounded-[1.5px]'
          style={{ maxWidth, maxHeight }}
        />
        {/* Impresso, a foto leva o código do arquivo no ZIP: P047-F1 */}
        {(block.caption || still) && (
          <span className='font-heading mt-2 w-0 min-w-full truncate text-center text-[9.5px] text-page-subtle italic'>
            {still && <span className='font-sans not-italic tracking-wide'>{block.code}</span>}
            {still && block.caption && ' · '}
            {block.caption}
          </span>
        )}
        <Cantoneiras kind={corners} size='24px' offset='3px' />
      </button>
      {open && <Lightbox src={block.src} alt={block.alt} onClose={close} />}
    </>
  )
}

// Espaço para colar a foto de verdade: um quadro tracejado do tamanho exato da foto.
// A foto continua ali, invisível, só para dar a medida; dentro do quadro vai a pista de qual foto colar
export const PhotoSlot = ({
  block,
  maxWidth,
  maxHeight
}: {
  block: Extract<FlowBlock, { type: 'photo' }>
  maxWidth: number
  maxHeight: number
}) => (
  <div className='relative inline-flex flex-col'>
    <div className='relative rounded-[2px] border border-dashed border-[#a99a82] p-[7px]'>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={block.src}
        alt=''
        aria-hidden='true'
        className='invisible h-auto w-auto'
        style={{ maxWidth, maxHeight }}
      />
      <div className='absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-6 text-center'>
        <span className='text-[7.5px] font-medium tracking-[0.22em] text-page-faint uppercase'>Cole aqui a foto</span>
        {/* Sem legenda embaixo, a pergunta da resposta diz qual foto vai aqui */}
        {!block.caption && (
          <span className='font-heading line-clamp-2 text-[10px] text-page-subtle italic'>{block.alt}</span>
        )}
      </div>
    </div>
    <span className='font-heading mt-2 w-0 min-w-full truncate text-center text-[9.5px] text-page-subtle italic'>
      <span className='font-sans not-italic tracking-wide'>{block.code}</span>
      {block.caption && ` · ${block.caption}`}
    </span>
  </div>
)

// Com audioLinks, a página é a versão impressa: a voz vira QR code e as fotos deixam de ser clicáveis
const FlowBlockView = ({
  block,
  author,
  width,
  audioLinks,
  photoSlots,
  corners
}: {
  block: FlowBlock
  author: string
  width: number
  audioLinks?: Record<number, string>
  photoSlots?: boolean
  corners: PhotoCorners
}) => {
  const className = blockClassName(block)
  const height = blockHeight(block)

  switch (block.type) {
    case 'question':
      return <p className={className}>{block.text}</p>
    case 'contributor':
      return <p className={className}>{contributorLabel(block.name, block.relation)}</p>
    case 'paragraph':
      return <p className={className}>{block.text}</p>
    case 'photo':
      return (
        <div className={className} style={{ height }}>
          {photoSlots ? (
            <PhotoSlot block={block} maxWidth={width - 24} maxHeight={(height ?? 0) - 40} />
          ) : (
            <PhotoPrint
              block={block}
              maxWidth={width - 24}
              maxHeight={(height ?? 0) - 40}
              still={Boolean(audioLinks)}
              corners={corners}
            />
          )}
        </div>
      )
    case 'audio':
      return (
        <div className={className} style={{ height }}>
          {audioLinks ? (
            <AudioQr audio={block.audio} author={author} url={audioLinks[block.questionId]} code={block.code} />
          ) : (
            <AudioMark audio={block.audio} author={author} />
          )}
        </div>
      )
  }
}

// Borda do papel: um fio mais escuro e um leve sombreado para dentro, para a folha não terminar num corte seco
const PAPER_EDGE = 'inset 0 0 0 0.5px rgb(60 45 30 / 0.12), inset 0 0 10px rgb(60 45 30 / 0.07)'

export const PageView = ({
  page,
  index,
  book,
  chapterPages,
  format,
  onGoTo,
  single,
  audioLinks,
  paperColor,
  photoSlots,
  coverPlaceholder = true
}: {
  page: Page
  index: number
  book: Book
  chapterPages: Record<string, number>
  format: PageFormat
  onGoTo?: (index: number) => void
  single: boolean
  audioLinks?: Record<number, string>
  // Cor lisa no lugar da textura: no PDF a textura vira imagem e deixa o arquivo pesado
  paperColor?: string
  // Quadros tracejados no lugar das fotos, para colar as fotos de papel
  photoSlots?: boolean
  // Capa sem foto mostra o lugar dela com "Sua foto aqui". No app ajuda a escolher a foto; no PDF, só quando
  // a pessoa vai colar as fotos de papel
  coverPlaceholder?: boolean
}) => {
  const content = contentSize(format)
  const outer: CSSProperties = index % 2 === 1 ? { left: format.marginX } : { right: format.marginX }
  // Cantos levemente arredondados só do lado de fora: a lombada continua reta, como num livro de verdade
  const corners = single ? 'rounded-[3px]' : index % 2 === 1 ? 'rounded-l-[3px]' : 'rounded-r-[3px]'

  if (page.type === 'back') {
    return (
      <BookBack
        color={book.coverColor}
        className={cn('aspect-auto h-full', single ? 'rounded-[5px]' : 'rounded-l-[5px]')}
      />
    )
  }

  if (page.type === 'cover') {
    return (
      <BookCover
        title={book.title}
        author={book.author}
        color={book.coverColor}
        photo={book.coverPhoto}
        photoPlaceholder={coverPlaceholder}
        photoCorners={book.photoCorners}
        year={book.year}
        className='aspect-auto h-full rounded-r-[5px]'
      />
    )
  }

  const verso = index % 2 === 1
  const showFolio = page.type === 'content' || page.type === 'contents'

  if (page.type === 'endpaper') {
    // Guarda: o papel colorido logo depois da capa
    return (
      <div
        className={cn('size-full', corners)}
        style={{
          backgroundColor: coverColors[book.coverColor].cloth,
          backgroundImage:
            'radial-gradient(rgb(255 255 255 / 0.09) 1.2px, transparent 1.4px), radial-gradient(rgb(255 255 255 / 0.05) 1.2px, transparent 1.4px)',
          backgroundSize: '18px 18px',
          backgroundPosition: '0 0, 9px 9px'
        }}
      />
    )
  }

  return (
    <div
      className={cn('book-type relative size-full', corners)}
      style={{
        ...(paperColor ? { backgroundColor: paperColor } : paperStyle(book.paper)),
        color: INK,
        padding: `${format.marginY}px ${format.marginX}px`,
        boxShadow: paperColor ? undefined : PAPER_EDGE
      }}
    >
      {page.type === 'content' && (
        <span
          className='book-ink absolute top-7 text-[7.5px] font-medium tracking-[0.22em] text-page-faint uppercase'
          style={outer}
        >
          {verso ? book.author : page.chapterTitle}
        </span>
      )}

      {page.type === 'dedication' && (
        <div className='book-ink flex h-full items-start justify-center pt-[30%] text-center'>
          <p className='font-heading max-w-[260px] text-[17px] leading-[1.5] whitespace-pre-line italic'>{page.text}</p>
        </div>
      )}

      {page.type === 'title' && (
        <div className='book-ink flex h-full flex-col items-center text-center'>
          <div className='flex flex-1 flex-col items-center justify-center gap-4'>
            <span className='font-heading text-[30px] leading-[1.1] text-balance'>{book.title}</span>
            <span aria-hidden='true' className='bg-earth h-px w-8' />
            <span className='font-heading text-[16px] text-page-muted italic'>{book.author}</span>
          </div>
          <span className='text-[7.5px] font-medium tracking-[0.25em] text-page-faint uppercase'>
            Lá Vem História · {book.year}
          </span>
        </div>
      )}

      {page.type === 'contents' && (
        <div className='book-ink flex flex-col gap-8 pt-[12%]'>
          <p className='font-heading text-[24px]'>Sumário</p>
          <ol className='flex flex-col gap-2.5'>
            {book.chapters.map(chapter => (
              <li key={chapter.id}>
                <button
                  type='button'
                  onClick={() => onGoTo?.(chapterPages[chapter.id])}
                  className='hover:text-earth flex w-full cursor-pointer items-baseline gap-2 text-left text-[13px] transition-colors'
                >
                  <span className='text-earth w-5 text-[9px] font-medium tabular-nums'>
                    {String(chapter.number).padStart(2, '0')}
                  </span>
                  <span className='font-heading'>{chapter.title}</span>
                  <span
                    aria-hidden='true'
                    className='mx-1 flex-1 -translate-y-[3px] border-b border-dotted border-[#cfc4b1]'
                  />
                  <span className='font-heading tabular-nums'>{chapterPages[chapter.id] + 1}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {page.type === 'chapter' && (
        <div className='book-ink flex flex-col gap-3 pt-[28%]'>
          <span className='text-earth text-[8px] font-medium tracking-[0.25em] uppercase'>Capítulo</span>
          <span className='font-heading text-earth text-[64px] leading-none font-light'>{page.number}</span>
          <span className='font-heading mt-2 text-[30px] leading-[1.15] text-balance'>{page.title}</span>
          <span aria-hidden='true' className='bg-earth mt-3 h-px w-8' />
        </div>
      )}

      {page.type === 'content' && (
        <div className='flow-root' style={{ width: content.width }}>
          {page.blocks.map((block, blockIndex) => (
            <FlowBlockView
              key={blockIndex}
              block={block}
              author={book.author}
              width={content.width}
              audioLinks={audioLinks}
              photoSlots={photoSlots}
              corners={book.photoCorners}
            />
          ))}
        </div>
      )}

      {page.type === 'colophon' && (
        <div className='book-ink flex h-full flex-col items-center justify-end gap-3 pb-6 text-center text-[10px] leading-[1.7] text-page-muted'>
          <span aria-hidden='true' className='bg-earth mb-2 h-px w-8' />
          <p className='font-heading max-w-[250px] italic'>
            Este livro foi escrito por {book.author} em {book.year}, a partir das perguntas do Lá Vem História.
          </p>
          {book.contributors.length > 0 && (
            <p className='font-heading max-w-[250px] italic'>Com respostas de {listNames(book.contributors)}.</p>
          )}
          <p className='mt-2 text-[7.5px] font-medium tracking-[0.22em] text-page-faint uppercase'>
            Composto em Fraunces
          </p>
        </div>
      )}

      {showFolio && (
        <span className='book-ink font-heading absolute bottom-7 text-[10px] text-page-faint' style={outer}>
          {index + 1}
        </span>
      )}
    </div>
  )
}

// Sombra larga do livro sobre a mesa. A luz vem do alto, à direita: a sombra cai para a esquerda e um pouco
// para baixo, do lado da lombada, como nas fotos de livro de verdade. Acompanha o formato do livro
const BOOK_SHADOW = 'drop-shadow(-8px 6px 9px rgb(50 38 24 / 0.32)) drop-shadow(-28px 18px 38px rgb(50 38 24 / 0.26))'

// Botões de vidro escuro do modo de leitura: legíveis sobre madeira ou tecido
const glassButtonClassName =
  'pointer-events-auto flex cursor-pointer items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-[background-color,opacity] hover:bg-black/65 disabled:pointer-events-none disabled:opacity-0'

// Sombra da folha virando, no lugar da que vem com a biblioteca. A original vai de escuro a quase transparente e
// volta a escurecer: a faixa clara no meio parece reflexo, de papel couché. Papel fosco não brilha: a sombra só
// esmaece a partir da dobra, num tom quente de papel
type FlipRender = {
  drawInnerShadow: () => void
  innerShadow: HTMLElement | null
  shadow: { opacity: number } | null
  getDirection: () => number
}

const applyMattePageShadow = (flip: PageFlip) => {
  const render = flip.getRender() as FlipRender | null

  if (!render || typeof render.drawInnerShadow !== 'function') return

  const draw = render.drawInnerShadow.bind(render)

  render.drawInnerShadow = () => {
    draw()
    if (!render.innerShadow || !render.shadow) return

    const opacity = render.shadow.opacity
    const toward = render.getDirection() === 0 ? 'to left' : 'to right'

    render.innerShadow.style.background = `linear-gradient(${toward}, rgb(45 32 18 / ${opacity * 0.7}) 0%, rgb(45 32 18 / ${opacity * 0.38}) 9%, rgb(45 32 18 / ${opacity * 0.14}) 32%, rgb(45 32 18 / 0) 100%)`
  }
}

// Papel encorpado: na virada pelas setas e pelo teclado, a biblioteca começa levantando a ponta da folha em 1/10
// da altura, e é isso que faz a folha enrolar como papel fino. Levantando bem menos, a dobra fica quase reta e a
// folha vira mais inteira, firme, como papel de gramatura maior. O resto é a mesma conta da biblioteca
const PAGE_LIFT = 1 / 26

type FlipController = {
  app: { getSettings: () => { disableFlipByClick: boolean } }
  calc: { getCorner: () => string; calc: (point: { x: number; y: number }) => void } | null
  render: { finishAnimation: () => void }
  flip: (globalPos: { x: number; y: number }) => void
  isPointOnCorners: (globalPos: { x: number; y: number }) => boolean
  start: (globalPos: { x: number; y: number }) => boolean
  getBoundsRect: () => { height: number; pageWidth: number }
  setState: (state: string) => void
  animateFlippingTo: (start: { x: number; y: number }, dest: { x: number; y: number }, isTurned: boolean) => void
}

const applyHeavierPaper = (flip: PageFlip) => {
  const controller = flip.getFlipController() as FlipController | null

  if (!controller || typeof controller.animateFlippingTo !== 'function') return

  controller.flip = globalPos => {
    if (controller.app.getSettings().disableFlipByClick && !controller.isPointOnCorners(globalPos)) return
    if (controller.calc !== null) controller.render.finishAnimation()
    if (!controller.start(globalPos) || !controller.calc) return

    const rect = controller.getBoundsRect()
    const lift = rect.height * PAGE_LIFT
    const bottom = controller.calc.getCorner() === 'bottom'
    const from = { x: rect.pageWidth - lift, y: bottom ? rect.height - lift : lift }

    controller.setState('flipping')
    controller.calc.calc(from)
    controller.animateFlippingTo(from, { x: -rect.pageWidth, y: bottom ? rect.height : 0 }, true)
  }
}

// Perto da costura a folha não fica plana: ela curva para dentro do miolo, e a borda de cima e a de baixo descem um
// pouquinho junto da lombada. Uma máscara com esse contorno recorta a página (e o que está sobre ela).
// Em porcentagem da página: a curva começa longe da costura, quase reta, e só desce de verdade perto dela
const GUTTER_CURVE = { width: 42, depth: 1.3 }

const gutterMask = (side: 'left' | 'right') => {
  const { width, depth } = GUTTER_CURVE
  // Desenhada com a costura à direita; para a costura à esquerda, a mesma forma espelhada
  const start = 100 - width
  // Curva que sai na horizontal (sem quina) e vai inclinando até a costura
  const path =
    `M0 0 H${start} C${100 - width * 0.45} 0 ${100 - width * 0.08} ${depth * 0.3} 100 ${depth} ` +
    `V${100 - depth} C${100 - width * 0.08} ${100 - depth * 0.3} ${100 - width * 0.45} 100 ${start} 100 H0 Z`
  const flip = side === 'left' ? " transform='translate(100 0) scale(-1 1)'" : ''
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><path d='${path}'${flip}/></svg>`

  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`
}

const GUTTER_MASKS = { left: gutterMask('left'), right: gutterMask('right') }

// A costura fica do lado de dentro: à direita na página da esquerda, à esquerda na da direita
const gutterCurve = (side: 'left' | 'right'): CSSProperties => ({
  maskImage: GUTTER_MASKS[side],
  WebkitMaskImage: GUTTER_MASKS[side],
  maskSize: '100% 100%',
  WebkitMaskSize: '100% 100%',
  maskRepeat: 'no-repeat',
  WebkitMaskRepeat: 'no-repeat'
})

// Quanto da folha sai para fora da capa (fração da largura da página) e quanto tempo leva para sair ou voltar
const PEEK_OUT = 0.72
const PEEK_MS = 700

// Folha de amostra que sai de dentro do livro fechado, para ver o papel escolhido com texto em cima: uma resposta
// de verdade do livro, com a mesma tipografia das páginas. Fica atrás da capa e desliza pela borda da frente
const PaperPeek = ({ book, format, out }: { book: Book; format: PageFormat; out: boolean }) => {
  const entry = book.chapters.flatMap(chapter => chapter.entries).find(item => item.answer?.text.trim())
  const paragraphs = (entry?.answer?.text ?? '')
    .split(/\n+/)
    .map(text => text.trim())
    .filter(Boolean)

  return (
    <div
      aria-hidden='true'
      className='book-type absolute overflow-hidden rounded-r-[3px]'
      style={{
        left: 2,
        top: 4,
        width: format.width - 4,
        height: format.height - 8,
        padding: `${format.marginY}px ${format.marginX}px`,
        ...paperStyle(book.paper),
        color: INK,
        boxShadow: `${PAPER_EDGE}, 2px 2px 6px rgb(60 45 30 / 0.18)`,
        transform: `translateX(${out ? format.width * PEEK_OUT : 0}px)`,
        transition: `transform ${PEEK_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
      }}
    >
      {entry && (
        <>
          <p className={blockClassName({ type: 'question', text: entry.question.text })}>{entry.question.text}</p>
          {paragraphs.map((text, index) => (
            <p key={index} className={blockClassName({ type: 'paragraph', text, lead: index === 0 })}>
              {text}
            </p>
          ))}
        </>
      )}
    </div>
  )
}

// Duração da virada de página, também usada para o livro deslizar ao abrir e fechar
const FLIP_MS = 560

// Folga ao redor do livro: cabe a sombra e a folha que se levanta ao virar, sem cortes nem rolagem
const STAGE_PAD_X = 56
const STAGE_PAD_Y = 40
// Corpo do livro por trás das páginas, visto de cima como numa foto de mesa. Medidas em unidades da página
// (escalam junto com o livro).
// Fechado: só a capa e, do lado da lombada, a curva do dorso. O miolo fica todo escondido pela capa dura.
// Aberto: a capa dura sobra um pouco em volta e, ao lado de cada página, aparece o miolo de perfil, uma faixa de
// folhas finas que engrossa do lado já lido e afina do lado que falta
const OVERHANG = 3
const SPINE = 7
const BLOCK_MAX = 10
// Largura do canal da lombada no meio do livro aberto
const SPINE_CHANNEL = 30
const BLOCK_MIN = 2.5

// Bordas da folha um pouco mais escuras, como papel manuseado
const PAGE_EDGE_WEAR = 'inset 0 0 22px rgb(110 82 48 / 0.13), inset 0 0 3px rgb(110 82 48 / 0.12)'

const blockWidth = (pages: number, total: number) =>
  pages <= 0 ? 0 : Math.max(BLOCK_MIN, (pages / Math.max(1, total)) * BLOCK_MAX)

// O miolo de perfil: muitas folhas finas, a de fora mais escura (pega a sombra e o manuseio)
const PageBlock = ({ side, size, height, paper }: { side: -1 | 1; size: number; height: number; paper: string }) =>
  size > 0 && (
    <span
      className={cn('absolute', side === -1 ? 'rounded-l-[1.5px]' : 'rounded-r-[1.5px]')}
      style={{
        top: 0.6,
        height: height - 1.2,
        width: size,
        ...(side === -1 ? { right: '100%' } : { left: '100%' }),
        backgroundColor: paper,
        backgroundImage: `repeating-linear-gradient(to right, rgb(90 70 45 / 0.16) 0 0.35px, transparent 0.35px 1.1px), linear-gradient(to ${side === -1 ? 'left' : 'right'}, rgb(90 70 45 / 0.05), rgb(90 70 45 / 0.28))`,
        boxShadow: 'inset 0 0.5px 0 rgb(90 70 45 / 0.25), inset 0 -0.5px 0 rgb(90 70 45 / 0.3)'
      }}
    />
  )

// Dorso arredondado da capa dura, ao lado da capa (ou da contracapa): escurece para a borda, onde a curva
// some de vista, com um fio de luz no meio
const Spine = ({ left, height, cloth, side }: { left: number; height: number; cloth: string; side: -1 | 1 }) => (
  <span
    className={cn('absolute', side === -1 ? 'rounded-l-[2.5px]' : 'rounded-r-[2.5px]')}
    style={{ left, top: 0, width: SPINE, height, ...clothStyle(cloth) }}
  >
    <span
      className='absolute inset-0 rounded-[inherit]'
      style={{
        background: `linear-gradient(to ${side === -1 ? 'right' : 'left'}, rgb(0 0 0 / 0.5), rgb(0 0 0 / 0.22) 35%, rgb(255 255 255 / 0.05) 70%, rgb(0 0 0 / 0.3))`
      }}
    />
  </span>
)

const BookBody = ({
  mode,
  cloth,
  paper,
  width,
  height,
  before,
  after,
  coverLeft = width,
  pagesWide = 2
}: {
  mode: 'open' | 'cover' | 'back'
  cloth: string
  // Cor das folhas do miolo, a mesma do papel das páginas
  paper: string
  width: number
  height: number
  // Páginas já lidas e páginas que faltam
  before: number
  after: number
  // Onde a capa fechada fica: na metade direita do livro aberto, ou sozinha quando o leitor mostra uma página por vez
  coverLeft?: number
  // Aberto com uma página só: a capa e o miolo abraçam essa página
  pagesWide?: 1 | 2
}) => {
  const total = before + after
  const open = width * pagesWide

  return (
    <div aria-hidden='true' className='pointer-events-none absolute inset-0'>
      {mode === 'open' && (
        <>
          {/* Capa dura aberta por baixo de tudo: sobra além do miolo mais grosso possível, dos dois lados */}
          <span
            className='absolute rounded-[2.5px]'
            style={{
              left: -BLOCK_MAX - OVERHANG,
              top: -OVERHANG,
              width: open + (BLOCK_MAX + OVERHANG) * 2,
              height: height + OVERHANG * 2,
              ...clothStyle(cloth),
              boxShadow: 'inset 0 0 0 0.6px rgb(0 0 0 / 0.25), inset 0 0 6px rgb(0 0 0 / 0.25)'
            }}
          />
          {/* Lombada por dentro: entre as duas capas, o dorso afunda num canal, mais escuro no meio, com o vinco de
              cada dobradiça dos lados. Aparece no recorte das páginas junto da costura e na sobra da capa */}
          {pagesWide === 2 && (
            <span
              className='absolute'
              style={{
                left: width - SPINE_CHANNEL / 2,
                top: -OVERHANG,
                width: SPINE_CHANNEL,
                height: height + OVERHANG * 2,
                background:
                  'linear-gradient(to right, transparent 0%, rgb(0 0 0 / 0.22) 14%, rgb(255 255 255 / 0.06) 20%, rgb(0 0 0 / 0.3) 34%, rgb(0 0 0 / 0.5) 50%, rgb(0 0 0 / 0.3) 66%, rgb(255 255 255 / 0.06) 80%, rgb(0 0 0 / 0.22) 86%, transparent 100%)'
              }}
            />
          )}
          <span className='absolute top-0' style={{ left: 0, width: open, height }}>
            <PageBlock side={-1} size={blockWidth(before, total)} height={height} paper={paper} />
            <PageBlock side={1} size={blockWidth(after, total)} height={height} paper={paper} />
          </span>
        </>
      )}
      {mode === 'cover' && <Spine left={coverLeft - SPINE} height={height} cloth={cloth} side={-1} />}
      {mode === 'back' && <Spine left={width} height={height} cloth={cloth} side={1} />}
    </div>
  )
}

// No modo de leitura sobra espaço para as setas dos lados e o número da página embaixo
const IMMERSIVE_PAD_X = 112
// Em cima, uma folga pequena (os controles ficam nos cantos, longe do livro); embaixo, o espaço da régua de páginas e
// do texto dela, que ficam abaixo do livro sem cobrir a página
const IMMERSIVE_PAD_TOP = 44
const IMMERSIVE_PAD_BOTTOM = 96

type BookReaderProps = {
  book: Book
  // Modo de leitura em tela cheia: sem barra fixa, com setas e número da página que aparecem e somem
  immersive?: boolean
  controlsVisible?: boolean
  // Sombra do livro sobre a superfície escolhida
  shadow?: string
  // A folha começou a virar: hora do som de papel
  onFlipStart?: () => void
  // Na página do livro: abre o modo de leitura (pelo "Abrir o livro" da capa e pelo botão de tela cheia)
  onOpenImmersive?: () => void
  // Modo de leitura: mostrar uma página por vez, mesmo com espaço para duas
  singlePage?: boolean
  // Folha virando com animação; sem ela, a página só troca
  animate?: boolean
  // Índice do modo de leitura (capítulos e busca), aberto pelo botão da barra de cima
  indexOpen?: boolean
  onIndexOpenChange?: (open: boolean) => void
  // Camada de luz do modo de leitura (a luz de leitura do modo noite): fica sobre o livro e abaixo dos controles
  lighting?: ReactNode
  // Mostra o papel do livro: uma folha sai de dentro da capa fechada e o livro chega um pouco para o lado
  peekPaper?: boolean
  // Fundo escuro (modo noite): o texto da régua de páginas fica claro
  darkSurface?: boolean
}

const BookReader = ({
  book,
  immersive = false,
  controlsVisible = true,
  shadow = BOOK_SHADOW,
  onFlipStart,
  onOpenImmersive,
  singlePage = false,
  animate = true,
  indexOpen = false,
  onIndexOpenChange,
  lighting,
  peekPaper = false,
  darkSurface = false
}: BookReaderProps) => {
  const [narrow, setNarrow] = useState(false)
  const [smallScreen, setSmallScreen] = useState(false)
  // No celular, o livro ocupa quase a tela toda: as setas descem para o rodapé
  const padX = immersive ? (narrow ? 12 : IMMERSIVE_PAD_X) : STAGE_PAD_X
  // O livro fica sempre no meio da tela, com ou sem o índice aberto: o painel abre por cima, no canto direito
  const padRight = padX
  const padTop = immersive ? (narrow ? 72 : IMMERSIVE_PAD_TOP) : STAGE_PAD_Y
  // A régua de páginas e o texto dela ficam embaixo também no celular: a mesma folga, para não cobrirem o pé da página
  const padBottom = immersive ? IMMERSIVE_PAD_BOTTOM : STAGE_PAD_Y
  const flipStartRef = useRef(onFlipStart)

  flipStartRef.current = onFlipStart
  const measureRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const [layout, setLayout] = useState<ReturnType<typeof paginate> | null>(null)
  const [frame, setFrame] = useState({ width: 0, height: 0 })
  const [current, setCurrent] = useState(0)
  const [zoom, setZoom] = useState(1)
  // Enquanto a folha vira, os botões esperam: evita cliques acumulados fora de sincronia
  const [flipping, setFlipping] = useState(false)
  const hostRef = useRef<HTMLDivElement>(null)
  const flipRef = useRef<PageFlip | null>(null)
  const currentRef = useRef(0)
  const animateRef = useRef(animate)
  // Livro maior que o quadro (com zoom): dá para arrastar a vista com o mouse
  const [hasOverflow, setHasOverflow] = useState(false)
  const [dragging, setDragging] = useState(false)

  // Só celulares usam o formato de bolso (pela largura da tela, não do espaço do livro: no computador,
  // uma coluna estreita deixaria a capa esticada); a paginação muda junto com o formato
  const formatName = frame.width === 0 ? null : smallScreen ? 'pocket' : 'book'
  const format = PAGE_FORMATS[formatName ?? 'book']
  const content = contentSize(format)

  // Pagina só depois das fontes carregarem e do tamanho da tela ser conhecido. A paginação só depende do que muda
  // onde o texto quebra: as respostas e a dedicatória (pela assinatura do conteúdo, logo acima). Cor da capa, papel, foto e cantoneiras só mudam o desenho, e
  // as páginas já leem o livro atual ao desenhar; repaginar refaria todas as folhas e a capa piscaria
  const bookRef = useRef(book)

  bookRef.current = book

  // Assinatura do conteúdo: o livro volta como um objeto novo sempre que é relido (ao salvar o Personalizar, por
  // exemplo), mesmo sem nada ter mudado. Comparar o conteúdo evita repaginar à toa. Cada resposta entra pela data
  // da última edição, que muda junto com o texto, as fotos, as legendas e a voz
  const layoutKey = useMemo(
    () =>
      JSON.stringify([
        book.dedication ?? '',
        book.chapters.map(chapter => [
          chapter.id,
          chapter.number,
          chapter.title,
          chapter.entries.map(entry => [
            entry.question.id,
            entry.question.text,
            entry.answer?.updatedAt ?? '',
            entry.answer?.text.length ?? 0,
            entry.answer?.photos.length ?? 0,
            entry.contributions.map(contribution => [contribution.name, contribution.relation ?? '', contribution.text])
          ])
        ])
      ]),
    [book.dedication, book.chapters]
  )

  useEffect(() => {
    if (!formatName) return

    let active = true

    carregarFontesDoLivro().then(() => {
      if (active && measureRef.current) {
        setLayout(paginate(bookRef.current, measureRef.current, PAGE_FORMATS[formatName]))
      }
    })

    return () => {
      active = false
    }
  }, [layoutKey, formatName])

  useLayoutEffect(() => {
    const element = frameRef.current

    if (!element) return

    const measure = () => {
      setFrame({ width: element.clientWidth, height: element.clientHeight })
      setNarrow(element.clientWidth < 640)
      setSmallScreen(window.innerWidth < 640)
      setHasOverflow(element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1)
    }
    const observer = new ResizeObserver(measure)

    // Mede já na montagem: o observador pode demorar a responder com a aba em segundo plano
    measure()
    observer.observe(element)
    if (stageRef.current) observer.observe(stageRef.current)

    return () => observer.disconnect()
  }, [])

  // Arrastar só começa depois de alguns pixels, para cliques no sumário e nas fotos continuarem valendo
  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const element = frameRef.current

    if (!canPan || !element || event.pointerType !== 'mouse' || event.button !== 0) return

    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      left: element.scrollLeft,
      top: element.scrollTop,
      moved: false
    }
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    const element = frameRef.current

    if (!drag || !element) return

    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y

    if (!drag.moved && Math.hypot(dx, dy) < 4) return

    if (!drag.moved) {
      drag.moved = true
      element.setPointerCapture(event.pointerId)
      setDragging(true)
    }

    element.scrollLeft = drag.left - dx
    element.scrollTop = drag.top - dy
  }

  const handlePointerUp = () => {
    const element = frameRef.current

    // Depois de arrastar, o clique que o navegador dispara ao soltar não deve abrir nada
    if (dragRef.current?.moved && element) {
      element.addEventListener('click', event => event.stopPropagation(), { capture: true, once: true })
    }

    dragRef.current = null
    setDragging(false)
  }

  const pages = layout?.pages ?? []
  // Pré-visualização (página do livro e link de convidado fechado): só a capa, sem barra nem zoom.
  // Folhear acontece no modo de leitura, aberto com um clique no próprio livro
  const preview = !immersive && Boolean(onOpenImmersive)

  // Na pré-visualização só aparece a capa: uma página por vez, para ela ocupar todo o espaço
  const isSpread = frame.width >= 820 && !preview && !singlePage

  // Livro aberto: capa sozinha, depois páginas aos pares (esquerda ímpar, direita par)
  const lastIndex = pages.length - 1
  const spreads: number[][] = isSpread
    ? [
        [0],
        ...Array.from({ length: Math.max(0, (lastIndex - 1) / 2) }, (_, index) => [1 + index * 2, 2 + index * 2]),
        [lastIndex]
      ]
    : pages.map((_, index) => [index])

  const spreadIndex = Math.max(
    0,
    spreads.findIndex(spread => spread.includes(current))
  )
  const visible = spreads[spreadIndex] ?? []
  const isCover = visible.length === 1 && visible[0] === 0
  const isBack = visible.length === 1 && visible[0] === lastIndex && lastIndex > 0

  const pagesWide = isSpread ? 2 : 1
  const scale =
    Math.max(
      0,
      Math.min(
        immersive ? IMMERSIVE_MAX_SCALE : MAX_SCALE,
        (frame.width - padX - padRight) / (format.width * pagesWide),
        (frame.height - padTop - padBottom) / format.height
      )
    ) * zoom

  const zoomIndex = ZOOM_STEPS.indexOf(zoom)
  // Só dá para arrastar com zoom: sem zoom o livro cabe inteiro e a folha virando nunca cria rolagem
  const canPan = zoom > 1 && hasOverflow
  const zoomIn = () => setZoom(ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, zoomIndex + 1)])
  const zoomOut = () => setZoom(ZOOM_STEPS[Math.max(0, zoomIndex - 1)])

  currentRef.current = current
  animateRef.current = animate

  // A virada começa pelo canto de baixo: direito ao avançar, esquerdo ao voltar
  const goTo = useCallback((index: number) => {
    const flip = flipRef.current

    if (!flip) return
    setCurrent(index)
    if (animateRef.current) flip.flip(index, 'bottom')
    else flip.turnToPage(index)
  }, [])
  const previous = () => {
    if (!flipRef.current || spreadIndex === 0) return
    const target = spreads[spreadIndex - 1][0]

    setCurrent(target)
    if (animate) flipRef.current.flipPrev('bottom')
    else flipRef.current.turnToPage(target)
  }
  const next = () => {
    if (!flipRef.current || spreadIndex >= spreads.length - 1) return
    const target = spreads[spreadIndex + 1][0]

    setCurrent(target)
    if (animate) flipRef.current.flipNext('bottom')
    else flipRef.current.turnToPage(target)
  }

  // Uma div por página, criada fora do React: a biblioteca de virada move essas divs pelo DOM,
  // e o conteúdo de cada página entra nelas por portal
  const pageElements = useMemo(() => (layout ? layout.pages.map(() => document.createElement('div')) : []), [layout])

  useEffect(() => {
    const host = hostRef.current

    if (!host || pageElements.length === 0) return

    const root = document.createElement('div')

    host.appendChild(root)
    // Capa e contracapa são duras; o miolo é papel e curva ao virar
    pageElements.forEach((element, index) => {
      element.dataset.density = index === 0 || index === pageElements.length - 1 ? 'hard' : 'soft'
    })

    const flip = new PageFlip(root, {
      width: format.width,
      height: format.height,
      size: 'fixed',
      autoSize: true,
      showCover: true,
      usePortrait: !isSpread,
      // No modo de leitura dá para pegar o canto da folha e arrastar, ou deslizar o dedo; links e botões
      // dentro das páginas continuam recebendo o clique
      // Sem animação, não há folha para arrastar: as setas e o teclado trocam a página
      useMouseEvents: immersive && animate,
      clickEventForward: true,
      mobileScrollSupport: false,
      swipeDistance: 30,
      drawShadow: true,
      maxShadowOpacity: 0.35,
      flippingTime: FLIP_MS,
      startPage: currentRef.current
    })

    flip.loadFromHTML(pageElements)
    applyMattePageShadow(flip)
    applyHeavierPaper(flip)
    flip.on('flip', event => setCurrent(Number(event.data)))
    flip.on('changeState', event => {
      setFlipping(event.data !== 'read')
      if (event.data === 'flipping') flipStartRef.current?.()
    })
    flipRef.current = flip

    return () => {
      flipRef.current = null
      flip.destroy()
    }
  }, [pageElements, format, isSpread, immersive, animate])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea')) return
      if (event.key === 'ArrowRight') document.getElementById('livro-proxima')?.click()
      if (event.key === 'ArrowLeft') document.getElementById('livro-anterior')?.click()
      if (event.key === '+' || event.key === '=') document.getElementById('livro-zoom-mais')?.click()
      if (event.key === '-') document.getElementById('livro-zoom-menos')?.click()
    }

    window.addEventListener('keydown', handleKey)

    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  // Pular para uma página (índice, busca, régua): sempre sem animação. Ver a folha virar e o livro
  // aparecer 40 páginas depois parece defeito. Com um termo, ele fica marcado na página por uns segundos
  const highlightTimer = useRef<number | undefined>(undefined)
  const jumpTo = (index: number, term?: string) => {
    const flip = flipRef.current

    if (!flip) return
    setCurrent(index)
    flip.turnToPage(index)

    if (!term || typeof CSS === 'undefined' || !('highlights' in CSS)) return

    window.clearTimeout(highlightTimer.current)
    // Espera a página aparecer e marca todas as ocorrências nas páginas à vista
    window.setTimeout(() => {
      const wanted = fold(term)
      const ranges: Range[] = []
      const targets = spreads.find(spread => spread.includes(index)) ?? [index]

      targets.forEach(page => {
        const element = pageElements[page]
        const walker = element && document.createTreeWalker(element, NodeFilter.SHOW_TEXT)

        while (walker?.nextNode()) {
          const node = walker.currentNode as Text
          const text = fold(node.data)
          let at = text.indexOf(wanted)

          while (at >= 0) {
            const range = document.createRange()

            range.setStart(node, at)
            range.setEnd(node, at + wanted.length)
            ranges.push(range)
            at = text.indexOf(wanted, at + wanted.length)
          }
        }
      })

      CSS.highlights.set('lvh-busca', new Highlight(...ranges))
      highlightTimer.current = window.setTimeout(() => CSS.highlights.delete('lvh-busca'), 5000)
    }, 60)
  }

  // Capítulo da página aberta, para a régua dizer onde a pessoa está
  const visiblePage = pages[visible[visible.length - 1] ?? 0]
  const chapterLabel =
    visiblePage?.type === 'content'
      ? visiblePage.chapterTitle
      : visiblePage?.type === 'chapter'
        ? visiblePage.title
        : ''
  const [scrub, setScrub] = useState<number | null>(null)

  const pageLabel = `${
    isCover
      ? 'Capa'
      : isBack
        ? 'Contracapa'
        : visible.length > 1
          ? `Páginas ${visible[0] + 1}–${visible[1] + 1}`
          : `Página ${(visible[0] ?? 0) + 1}`
  } de ${pages.length}`

  const bookWidth = format.width * pagesWide
  // Fechado, o livro aparece centralizado; ao abrir, desliza junto com a capa até o centro
  const closedShift = isSpread && isCover ? -format.width / 2 : isSpread && isBack ? format.width / 2 : 0
  // Com a folha para fora, o livro anda um pouco para a esquerda, para o par (capa e folha) caber ao lado do painel
  const peeking = peekPaper && isCover && !isSpread
  const peekShift = peeking ? -format.width * 0.22 : 0

  return (
    // Sem fundo próprio: o livro fica aberto sobre o creme da página, como numa mesa
    <div className={cn('flex min-h-0 flex-1 flex-col', immersive || preview ? 'relative' : 'px-2 pb-24 sm:px-8')}>
      {/* Área invisível onde os blocos são medidos, com a mesma tinta das páginas */}
      <div
        ref={measureRef}
        aria-hidden='true'
        className='book-type pointer-events-none invisible absolute top-0 left-0 flow-root'
        style={{ width: content.width, color: INK }}
      />

      {/* Altura fixa e rolagem própria: com zoom, o livro passa do quadro e dá para arrastar a vista */}
      <div
        ref={frameRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDragStart={event => canPan && event.preventDefault()}
        className={cn(
          'min-h-0 flex-1',
          // Sem zoom, nada é cortado: a sombra do livro se espalha livre pela página
          zoom > 1 ? 'overflow-auto' : 'overflow-visible',
          canPan && (dragging ? 'cursor-grabbing select-none' : 'cursor-grab')
        )}
      >
        <div
          ref={stageRef}
          className='flex min-h-full w-max min-w-full items-center justify-center'
          style={{ padding: `${padTop}px ${padRight}px ${padBottom}px ${padX}px` }}
        >
          {layout && scale > 0 && (
            <div
              className='relative'
              style={{
                width: bookWidth * scale,
                height: format.height * scale,
                // Três sombras, como na foto de um livro sobre a mesa: a de contato, fina e escura, onde o livro
                // encosta; uma curta, da grossura do livro; e a larga da cena. Todas para a esquerda e para baixo
                filter: `drop-shadow(-0.5px 1px 1px rgb(20 12 4 / 0.5)) drop-shadow(-4px 4px 4px rgb(20 12 4 / 0.28)) ${shadow}`,
                transform: `translateX(${(closedShift + peekShift) * scale}px)`,
                transition: `transform ${peekPaper || peeking ? PEEK_MS : FLIP_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
              }}
            >
              {(isSpread || isCover || (immersive && !narrow)) && (
                <div
                  className='absolute top-0 left-0 origin-top-left'
                  style={{ width: bookWidth, height: format.height, transform: `scale(${scale})` }}
                >
                  <BookBody
                    mode={isCover ? 'cover' : isBack ? 'back' : 'open'}
                    cloth={coverColors[book.coverColor].cloth}
                    paper={PAPER_COLORS[book.paper.color].hex}
                    width={format.width}
                    height={format.height}
                    before={Math.max(0, visible[0] ?? 0)}
                    after={Math.max(0, lastIndex - (visible[visible.length - 1] ?? 0))}
                    coverLeft={isSpread ? format.width : 0}
                    pagesWide={isSpread ? 2 : 1}
                  />
                  {isCover && !isSpread && <PaperPeek book={book} format={format} out={peeking} />}
                </div>
              )}
              <div
                ref={hostRef}
                className='relative origin-top-left'
                style={{ width: bookWidth, height: format.height, transform: `scale(${scale})` }}
              />
              {preview && (
                <button
                  type='button'
                  onClick={onOpenImmersive}
                  aria-label='Abrir o livro em tela cheia'
                  className='absolute inset-0 z-10 cursor-pointer rounded-[3px] outline-none focus-visible:ring-3 focus-visible:ring-ring/50'
                />
              )}
            </div>
          )}
        </div>
      </div>

      {preview && layout && (
        <p className='text-muted-foreground pt-2 pb-6 text-center text-sm'>
          Toque ou clique no livro para abrir em tela cheia.
        </p>
      )}

      {pageElements.map((element, index) =>
        createPortal(
          <div
            className='relative size-full'
            style={
              isSpread && index > 0 && index < lastIndex ? gutterCurve(index % 2 === 1 ? 'right' : 'left') : undefined
            }
          >
            <PageView
              page={pages[index]}
              index={index}
              book={book}
              chapterPages={layout?.chapterPages ?? {}}
              format={format}
              onGoTo={goTo}
              single={!isSpread}
            />
            {/* Dobra do miolo: a folha não é plana, ela faz uma curva até a costura. Com a luz vindo da direita, a
                página da esquerda clareia um pouco ao subir para a dobra e a da direita fica numa sombra mais larga */}
            {isSpread && index > 0 && index < lastIndex && (
              <span
                aria-hidden='true'
                className='pointer-events-none absolute inset-y-0 w-[32%]'
                style={
                  index % 2 === 1
                    ? {
                        right: 0,
                        background:
                          'linear-gradient(to left, rgb(45 32 18 / 0.2) 0%, rgb(60 45 30 / 0.07) 3%, rgb(255 255 255 / 0.07) 12%, transparent 40%)'
                      }
                    : {
                        left: 0,
                        background:
                          'linear-gradient(to right, rgb(45 32 18 / 0.28) 0%, rgb(60 45 30 / 0.14) 7%, rgb(60 45 30 / 0.06) 26%, transparent 62%)'
                      }
                }
              />
            )}
            {/* Bordas da folha um pouco mais escuras, como o papel manuseado que pega luz e poeira nas pontas */}
            {isSpread && index > 0 && index < lastIndex && (
              <span
                aria-hidden='true'
                className='pointer-events-none absolute inset-0'
                style={{ boxShadow: PAGE_EDGE_WEAR }}
              />
            )}
          </div>,
          element,
          `pagina-${index}`
        )
      )}

      {lighting}

      {immersive && (
        // Setas grandes dos lados e o número da página embaixo, em vidro escuro para ler sobre qualquer fundo.
        // Somem junto com o resto quando o mouse para
        <div
          className={cn(
            'pointer-events-none absolute inset-0 transition-opacity duration-500',
            controlsVisible ? 'opacity-100' : 'opacity-0'
          )}
        >
          <button
            id='livro-anterior'
            type='button'
            onClick={previous}
            disabled={!layout || flipping || spreadIndex === 0}
            aria-label='Página anterior'
            className={cn(
              glassButtonClassName,
              'absolute bottom-4 left-4 size-12 sm:top-1/2 sm:bottom-auto sm:left-6 sm:size-14 sm:-translate-y-1/2'
            )}
          >
            <ChevronLeftIcon className='size-6' />
          </button>
          <button
            id='livro-proxima'
            type='button'
            onClick={next}
            disabled={!layout || flipping || spreadIndex >= spreads.length - 1}
            aria-label={isCover ? 'Abrir o livro' : 'Próxima página'}
            className={cn(
              glassButtonClassName,
              'absolute right-4 bottom-4 size-12 sm:top-1/2 sm:right-6 sm:bottom-auto sm:size-14 sm:-translate-y-1/2'
            )}
          >
            <ChevronRightIcon className='size-6' />
          </button>
          {/* Régua de páginas: arrastar leva direto para qualquer ponto do livro. Fica abaixo do livro, sem cobrir a
              página: a pílula só com o trilho e, embaixo dela, onde a pessoa está */}
          <div className='absolute bottom-4 left-1/2 flex w-[min(26rem,calc(100vw-9.5rem))] -translate-x-1/2 flex-col items-center gap-2'>
            <div className='pointer-events-auto flex w-full rounded-full bg-black/55 px-4 py-2.5 backdrop-blur-md'>
              <input
                type='range'
                min={0}
                max={Math.max(0, spreads.length - 1)}
                step={1}
                value={scrub ?? spreadIndex}
                disabled={!layout}
                aria-label='Ir para a página'
                aria-valuetext={pageLabel}
                onChange={event => {
                  const target = Number(event.target.value)

                  setScrub(target)
                  jumpTo(spreads[target][0])
                }}
                onPointerUp={() => setScrub(null)}
                onBlur={() => setScrub(null)}
                className='h-4 w-full cursor-pointer accent-white'
              />
            </div>
            <span
              className={cn(
                'max-w-full truncate text-center text-xs tabular-nums',
                darkSurface ? 'text-white/70' : 'text-night/75'
              )}
            >
              {chapterLabel ? `${chapterLabel} · ${pageLabel}` : pageLabel}
            </span>
          </div>
        </div>
      )}

      {immersive && indexOpen && layout && (
        <IndiceLivro
          pages={pages}
          current={visible[0] ?? 0}
          onJump={(page, term) => {
            jumpTo(page, term)
            // No celular o índice cobre o livro: fecha para mostrar a página
            if (narrow) onIndexOpenChange?.(false)
          }}
          onClose={() => onIndexOpenChange?.(false)}
        />
      )}

      {/* Palavra buscada, marcada como caneta marca-texto */}
      {immersive && <style>{'::highlight(lvh-busca){background-color:rgb(245 190 78 / 0.6);color:inherit}'}</style>}

      {/* Barra fixa no rodapé, como na tela de pergunta: navegação e zoom sempre no mesmo lugar */}
      {!immersive && !preview && (
        <nav aria-label='Páginas do livro' className='fixed inset-x-0 bottom-0 z-40'>
          <div className='mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-4 sm:px-6'>
            <Button
              id='livro-anterior'
              variant='outline'
              size='lg'
              onClick={previous}
              disabled={!layout || flipping || spreadIndex === 0}
            >
              <ArrowLeftIcon />
              <span className='max-sm:sr-only'>Anterior</span>
            </Button>

            <div className='flex flex-col items-center gap-1.5'>
              <div className='bg-sand flex items-center rounded-full p-1'>
                <button
                  id='livro-zoom-menos'
                  type='button'
                  onClick={zoomOut}
                  disabled={zoomIndex <= 0}
                  aria-label='Diminuir zoom'
                  className='hover:bg-stone flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent'
                >
                  <ZoomOutIcon className='size-4' />
                </button>
                <button
                  type='button'
                  onClick={() => setZoom(1)}
                  aria-label='Voltar ao tamanho da tela'
                  title='Voltar ao tamanho da tela'
                  className='w-14 cursor-pointer text-center text-xs font-medium tabular-nums'
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  id='livro-zoom-mais'
                  type='button'
                  onClick={zoomIn}
                  disabled={zoomIndex >= ZOOM_STEPS.length - 1}
                  aria-label='Aumentar zoom'
                  className='hover:bg-stone flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent'
                >
                  <ZoomInIcon className='size-4' />
                </button>
                {onOpenImmersive && (
                  <button
                    type='button'
                    onClick={onOpenImmersive}
                    aria-label='Ler em tela cheia'
                    title='Ler em tela cheia'
                    className='hover:bg-stone ml-1 flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors'
                  >
                    <ExpandIcon className='size-4' />
                  </button>
                )}
              </div>
              <span className='text-muted-foreground text-xs tabular-nums'>{pageLabel}</span>
            </div>

            <Button
              id='livro-proxima'
              variant='honey'
              size='lg'
              // Na capa, "Abrir o livro" leva ao modo de leitura quando ele existe
              onClick={isCover && onOpenImmersive ? onOpenImmersive : next}
              disabled={!layout || flipping || spreadIndex >= spreads.length - 1}
            >
              <span className='max-sm:sr-only'>{isCover ? 'Abrir o livro' : 'Próxima'}</span>
              <ArrowRightIcon />
            </Button>
          </div>
        </nav>
      )}
    </div>
  )
}

export default BookReader
