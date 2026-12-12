'use client'

import { useEffect, useRef, useState } from 'react'

import Image from 'next/image'
import type { StaticImageData } from 'next/image'

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'

import { cn } from '@/lib/utils'
import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'

import capas from '@/assets/landing/livro/capas.webp'
import abertoDia from '@/assets/landing/livro/aberto-dia.webp'
import abertoNoite from '@/assets/landing/livro/aberto-noite.webp'

// O livro de verdade, fotografado do próprio leitor com o livro de exemplo: as capas em cada cor, o livro aberto e
// o mesmo livro no modo noite. As imagens saem da página /vitrine-livro (só no ambiente de desenvolvimento)
// inteira: as capas ocupam o quadro todo; no quadro mais baixo do celular ela aparece inteira em vez de cortada (o fundo
// dela é o mesmo creme do card, então as sobras não aparecem)
const FOTOS: { src: StaticImageData; nome: string; alt: string; inteira?: boolean }[] = [
  {
    src: capas,
    nome: 'As capas',
    inteira: true,
    alt: 'Quatro livros de capa de tecido, cada um de um jeito: areia, “Para o Tom”, do Pai; azul-marinho, “Do jeito que eu lembro”, do Antônio; terracota, “Lembranças de família”, da Vó Lena; e verde, “A minha história”, da Maria, com fotos antigas na capa'
  },
  {
    src: abertoDia,
    nome: 'O livro aberto',
    alt: 'O livro da Maria aberto em duas páginas: as lembranças da casa da infância e das brincadeiras, com a foto dela no triciclo vermelho presa por cantoneiras'
  },
  {
    src: abertoNoite,
    nome: 'À noite',
    alt: 'O mesmo livro aberto no modo noite: as luzes apagadas e só uma luz quente de leitura sobre as páginas'
  }
]

const INTERVALO = 5000

// Quanto o dedo (ou o mouse) precisa andar de lado para trocar de foto
const ARRASTE = 40

// As fotos se alternam sozinhas, num fade, até a pessoa mexer: aí quem escolhe é ela (arrastando para o lado, nas
// setas ou nos nomes embaixo) e a troca automática para. Quem pediu menos movimento só troca quando escolher
const LivroFotos = ({ className }: { className?: string }) => {
  const [active, setActive] = useState(0)
  const [auto, setAuto] = useState(true)
  const images = useRef<(HTMLImageElement | null)[]>([])
  const inicio = useRef<{ x: number; y: number } | null>(null)

  const reduced = useReducedMotion()
  const playing = auto && !reduced

  // Só troca sozinha para uma foto que já terminou de baixar; senão apareceria o borrão do placeholder. Enquanto a
  // próxima não chega, confere de novo daqui a pouco
  useEffect(() => {
    if (!playing) return

    let timer = 0

    const avancar = () => {
      const next = (active + 1) % FOTOS.length
      const image = images.current[next]

      if (image?.complete && image.naturalWidth) setActive(next)
      else timer = window.setTimeout(avancar, 500)
    }

    timer = window.setTimeout(avancar, INTERVALO)

    return () => window.clearTimeout(timer)
  }, [active, playing])

  const escolher = (index: number) => {
    setAuto(false)
    setActive((index + FOTOS.length) % FOTOS.length)
  }

  return (
    <div className='flex w-full flex-col gap-5'>
      <div
        role='group'
        aria-roledescription='carrossel'
        aria-label='Fotos do livro'
        className={cn('group relative touch-pan-y overflow-hidden select-none', className)}
        onPointerDown={event => {
          inicio.current = { x: event.clientX, y: event.clientY }
        }}
        onPointerUp={event => {
          if (!inicio.current) return

          const dx = event.clientX - inicio.current.x
          const dy = event.clientY - inicio.current.y

          inicio.current = null

          if (Math.abs(dx) > ARRASTE && Math.abs(dx) > Math.abs(dy)) escolher(active + (dx < 0 ? 1 : -1))
        }}
        onPointerCancel={() => {
          inicio.current = null
        }}
      >
        {FOTOS.map((foto, index) => (
          <Image
            key={foto.nome}
            src={foto.src}
            alt={index === active ? foto.alt : ''}
            aria-hidden={index !== active}
            draggable={false}
            ref={element => {
              images.current[index] = element
            }}
            placeholder='blur'
            sizes='(min-width: 1024px) 45vw, 100vw'
            className={cn(
              'absolute inset-0 size-full object-cover transition-opacity duration-[1500ms] ease-in-out',
              foto.inteira && 'max-md:object-contain',
              index === active ? 'opacity-100' : 'opacity-0'
            )}
          />
        ))}

        {/* Setas só para quem tem mouse: aparecem ao passar por cima da foto. No toque, arrasta-se para o lado */}
        {[
          { label: 'Foto anterior', passo: -1, Icon: ChevronLeftIcon, lado: 'left-4' },
          { label: 'Próxima foto', passo: 1, Icon: ChevronRightIcon, lado: 'right-4' }
        ].map(({ label, passo, Icon, lado }) => (
          <button
            key={label}
            type='button'
            aria-label={label}
            onClick={() => escolher(active + passo)}
            className={cn(
              'bg-background/85 text-foreground absolute top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full shadow-sm backdrop-blur transition-opacity duration-300',
              'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:hidden',
              lado
            )}
          >
            <Icon className='size-5' />
          </button>
        ))}
      </div>

      {/* O nome de cada foto, com uma linha que enche enquanto ela está à vista: mostra qual é e quando vem a próxima */}
      <div className='grid grid-cols-3 gap-4'>
        {FOTOS.map((foto, index) => (
          <button
            key={foto.nome}
            type='button'
            aria-pressed={index === active}
            onClick={() => escolher(index)}
            className={cn(
              'flex flex-col gap-2.5 text-left text-sm transition-colors',
              alvoDeToqueClassName,
              index === active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <span className='bg-foreground/15 relative h-0.5 w-full overflow-hidden rounded-full'>
              {index === active && (
                <motion.span
                  key={`${active}-${playing}`}
                  className='bg-foreground absolute inset-0 origin-left'
                  initial={{ scaleX: playing ? 0 : 1 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: playing ? INTERVALO / 1000 : 0, ease: 'linear' }}
                />
              )}
            </span>
            {foto.nome}
          </button>
        ))}
      </div>
    </div>
  )
}

export default LivroFotos
