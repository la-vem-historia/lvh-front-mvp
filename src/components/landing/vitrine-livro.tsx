'use client'

import { useEffect, useMemo } from 'react'

import BookCover from '@/components/livro/book-cover'
import BookReader from '@/components/livro/book-reader'
import { FOTOS_EXEMPLO, LIVRO_EXEMPLO, type FotoExemplo } from '@/components/landing/livro-exemplo'
import { NIGHT_LAMP, NIGHT_ROOM, NIGHT_SHADOW, NIGHT_SURFACE } from '@/components/livro/noite'

import type { Book, CoverColor, PaperColor, PaperType, PhotoCorners } from '@/lib/lvh/types'

export type CenaParams = Record<string, string | undefined>

// Cena montada pela URL, por exemplo /vitrine-livro?cor=marinho&pagina=10&noite=1
// - cor: verde, terracota, marinho ou areia
// - foto: triciclo, irmaos, amigos ou nenhuma (a foto da capa)
// - pagina: a página a abrir, contando a capa como 1 (sem ela, o livro fica fechado)
// - papel e tipo: a cor e a textura do papel; cantoneiras: couro ou kraft
// - noite: 1 apaga as luzes; nome: quem assina o livro; legenda: texto discreto acima do livro
// - controles=1: mostra a régua de páginas e as setas, como na tela de quem lê
// - cena=capas: em vez do leitor, as quatro capas espalhadas na mesa, cada uma de um jeito
// Quando o livro chega na página pedida, o body ganha data-pronto
const ler = (params: CenaParams) => ({
  capas: params.cena === 'capas',
  controles: params.controles === '1',
  color: (params.cor ?? LIVRO_EXEMPLO.coverColor) as CoverColor,
  coverPhoto: params.foto === 'nenhuma' ? undefined : FOTOS_EXEMPLO[(params.foto ?? 'triciclo') as FotoExemplo]?.image.src,
  page: Number(params.pagina ?? 0),
  paperColor: (params.papel ?? LIVRO_EXEMPLO.paper.color) as PaperColor,
  paperType: (params.tipo ?? LIVRO_EXEMPLO.paper.type) as PaperType,
  corners: (params.cantoneiras ?? LIVRO_EXEMPLO.photoCorners) as PhotoCorners,
  noite: params.noite === '1',
  author: params.nome ?? LIVRO_EXEMPLO.author,
  legenda: params.legenda ?? ''
})

const BOOK_SHADOW =
  'drop-shadow(-0.5px 1px 1px rgb(20 12 4 / 0.5)) drop-shadow(-4px 4px 4px rgb(20 12 4 / 0.28)) drop-shadow(-8px 6px 9px rgb(50 38 24 / 0.32)) drop-shadow(-28px 18px 38px rgb(50 38 24 / 0.26))'

// As quatro cores, cada capa com um título, um nome e uma foto diferentes: o livro é de cada um.
// Duas a duas sobre a mesa, um pouco tortas, sem uma cobrir o título da outra
const CAPAS: {
  color: CoverColor
  title: string
  author: string
  foto?: FotoExemplo
  style: { left: string; top: string; rotate: string }
}[] = [
  {
    color: 'areia',
    title: 'Para o Tom',
    author: 'Pai',
    foto: 'amigos',
    style: { left: '15%', top: '5%', rotate: '-3deg' }
  },
  {
    color: 'marinho',
    title: 'Do jeito que eu lembro',
    author: 'Antônio',
    style: { left: '54%', top: '6.5%', rotate: '2.5deg' }
  },
  {
    color: 'terracota',
    title: 'Lembranças de família',
    author: 'Vó Lena',
    foto: 'irmaos',
    style: { left: '14%', top: '51%', rotate: '2deg' }
  },
  {
    color: 'verde',
    title: 'A minha história',
    author: 'Maria',
    foto: 'triciclo',
    style: { left: '55%', top: '50%', rotate: '-2deg' }
  }
]

const Capas = () => (
  <div className='relative size-full'>
    {CAPAS.map(capa => (
      <div key={capa.color} className='absolute w-[31%]' style={{ ...capa.style, filter: BOOK_SHADOW }}>
        <BookCover
          title={capa.title}
          author={capa.author}
          color={capa.color}
          photo={capa.foto ? FOTOS_EXEMPLO[capa.foto].image.src : undefined}
          year={2026}
          className='rounded-r-[3px]'
        />
      </div>
    ))}
  </div>
)

// Estúdio de fotos do livro de exemplo: cada URL é uma cena, fotografada pelo Chrome sem janela para a landing
const Vitrine = ({ params }: { params: CenaParams }) => {
  const cena = useMemo(() => ler(params), [params])

  const book = useMemo<Book>(
    () => ({
      ...LIVRO_EXEMPLO,
      author: cena.author,
      coverColor: cena.color,
      coverPhoto: cena.coverPhoto,
      paper: { color: cena.paperColor, type: cena.paperType },
      photoCorners: cena.corners
    }),
    [cena]
  )

  // Vira até a página pedida, sem animação: cada clique troca a página na hora. A régua diz onde o livro está
  // ("Capa de 20", "Páginas 10–11 de 20"): enquanto a última página à vista for antes da pedida, avança.
  // As capas não têm o que virar: ficam prontas logo
  useEffect(() => {
    if (cena.capas) {
      document.body.dataset.pronto = '1'

      return
    }

    const timer = window.setInterval(() => {
      const next = document.getElementById('livro-proxima') as HTMLButtonElement | null
      const label = document.querySelector('input[aria-label="Ir para a página"]')?.getAttribute('aria-valuetext')

      if (!next || next.disabled || !label) return

      const visible = label.startsWith('Capa') ? [1] : (label.match(/\d+(?=[–\s])/g) ?? []).map(Number)

      if (Math.max(...visible) < cena.page) {
        next.click()

        return
      }

      window.clearInterval(timer)
      document.body.dataset.pronto = '1'
    }, 150)

    return () => window.clearInterval(timer)
  }, [cena])

  return (
    <div
      className='fixed inset-0 flex flex-col'
      style={cena.noite ? { backgroundColor: NIGHT_ROOM, backgroundImage: NIGHT_SURFACE } : undefined}
    >
      {/* Sem o selo do Next e sem a faixa reservada da barra de rolagem: a foto vai de ponta a ponta */}
      <style>{'nextjs-portal{display:none}html{scrollbar-gutter:auto!important;overflow:hidden}'}</style>
      {cena.legenda && (
        <p
          className='pointer-events-none absolute inset-x-0 top-0 pt-7 text-center text-sm'
          style={{ color: cena.noite ? 'rgb(255 255 255 / 0.6)' : 'rgb(42 35 28 / 0.75)' }}
        >
          {cena.legenda}
        </p>
      )}
      {cena.capas ? (
        <Capas />
      ) : (
        <BookReader
          book={book}
          immersive
          controlsVisible={cena.controles}
          animate={false}
          shadow={cena.noite ? NIGHT_SHADOW : undefined}
          darkSurface={cena.noite}
          lighting={
            cena.noite ? (
              <div
                aria-hidden='true'
                className='pointer-events-none absolute inset-0 mix-blend-multiply'
                style={{ background: NIGHT_LAMP }}
              />
            ) : undefined
          }
        />
      )}
    </div>
  )
}

export default Vitrine
