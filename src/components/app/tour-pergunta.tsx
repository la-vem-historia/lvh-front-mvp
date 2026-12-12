'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { CoffeeIcon, XIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { overlayDescriptionClassName, overlayTitleClassName } from '@/components/app/page-heading'
import { cn } from '@/lib/utils'

// Tour da tela da pergunta: aparece uma vez, na primeira pergunta que a pessoa abre.
// Começa com um convite para escrever com calma e depois escurece a tela e acende uma parte por vez.
// Cada parte é marcada na tela com data-tour; a que não existe neste aparelho (ditar no Firefox, por exemplo)
// ou que está escondida nesta largura (tela cheia no celular) fica de fora

export type TourStep = {
  // Parte acesa na tela. Sem alvo, o cartão aparece no meio, como a abertura
  target?: string
  title: string
  text: ReactNode
}

type Rect = { top: number; left: number; width: number; height: number; radius: string }

// Folga em volta da parte acesa e distância até o cartão
const PADDING = 8
const GAP = 14
// Margem mínima do cartão até a borda da janela
const EDGE = 16

const targetOf = (step?: TourStep) =>
  step?.target ? document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`) : null

const TourPergunta = ({ steps, onClose }: { steps: TourStep[]; onClose: () => void }) => {
  // Só as partes que existem e aparecem nesta tela agora
  const [available] = useState(() => steps.filter(step => !step.target || targetOf(step)?.getClientRects().length))
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const [cardPosition, setCardPosition] = useState<{ top: number; left: number } | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const primary = useRef<HTMLButtonElement>(null)
  const step = available[index]
  const last = index === available.length - 1
  // A abertura não conta como passo: "1 de 7" começa na primeira parte da tela
  const total = available.filter(item => item.target).length
  const position = available.slice(0, index + 1).filter(item => item.target).length

  // Mede a parte acesa e acha um lugar para o cartão: embaixo, em cima ou, se ela for grande demais, por cima dela
  const measure = useCallback(() => {
    const element = targetOf(step)
    const box = card.current?.getBoundingClientRect()
    const width = window.innerWidth
    const height = window.innerHeight

    if (!element) {
      setRect(null)
      if (box) setCardPosition({ top: (height - box.height) / 2, left: (width - box.width) / 2 })

      return
    }

    const target = element.getBoundingClientRect()
    const radius = parseFloat(getComputedStyle(element).borderRadius) || 0
    const lit = {
      top: target.top - PADDING,
      left: target.left - PADDING,
      width: target.width + PADDING * 2,
      height: target.height + PADDING * 2,
      radius: `${radius + PADDING}px`
    }

    setRect(lit)
    if (!box) return

    const left = Math.min(Math.max(lit.left + lit.width / 2 - box.width / 2, EDGE), width - box.width - EDGE)
    const below = lit.top + lit.height + GAP
    const above = lit.top - GAP - box.height

    if (below + box.height <= height - EDGE) setCardPosition({ top: below, left })
    else if (above >= EDGE) setCardPosition({ top: above, left })
    else setCardPosition({ top: Math.max(EDGE, height - box.height - EDGE * 2), left })
  }, [step])

  // A cada passo, traz a parte para dentro da tela e mede no quadro seguinte, já com o cartão novo desenhado
  useLayoutEffect(() => {
    targetOf(step)?.scrollIntoView({ block: 'nearest' })

    const frame = window.requestAnimationFrame(measure)

    return () => window.cancelAnimationFrame(frame)
  }, [measure, step])

  useEffect(() => {
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)

    const observer = new ResizeObserver(measure)

    if (card.current) observer.observe(card.current)

    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
      observer.disconnect()
    }
  }, [measure])

  // O foco vai para o botão principal: dá para seguir só com Enter. O cartão fica transparente (e não
  // escondido) até ser medido, justamente para já poder receber o foco
  useEffect(() => {
    primary.current?.focus({ preventScroll: true })
  }, [index])

  const next = useCallback(() => (last ? onClose() : setIndex(current => current + 1)), [last, onClose])
  const back = useCallback(() => setIndex(current => Math.max(0, current - 1)), [])

  // Enquanto o tour está aberto, o teclado é dele: Esc fecha, as setas andam, e o Tab não sai do cartão.
  // Fica na fase de captura para nada chegar à tela por baixo: nem os atalhos (⌘ + Enter troca de pergunta)
  // nem letras no campo da resposta, se o foco tiver ficado nele
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const inside = event.target instanceof Node && card.current?.contains(event.target)

      if (!inside && event.key !== 'Escape' && event.key !== 'Tab') {
        event.preventDefault()
        event.stopPropagation()
        if (event.key === 'Enter') next()
        primary.current?.focus({ preventScroll: true })

        return
      }

      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        next()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        back()
      } else if (event.key === 'Tab') {
        const buttons = Array.from(card.current?.querySelectorAll<HTMLElement>('button') ?? [])

        if (!buttons.length) return

        const current = buttons.indexOf(document.activeElement as HTMLElement)
        const target = event.shiftKey
          ? buttons[(current - 1 + buttons.length) % buttons.length]
          : buttons[(current + 1) % buttons.length]

        event.preventDefault()
        target.focus()
      } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
      } else {
        return
      }

      event.stopPropagation()
    }

    window.addEventListener('keydown', handleKey, true)

    return () => window.removeEventListener('keydown', handleKey, true)
  }, [back, next, onClose])

  if (!step) return null

  return createPortal(
    <div className='fixed inset-0 z-[60]'>
      {/* Escurece a tela inteira e não deixa clicar no que está por baixo. Na abertura, escurece tudo;
          nos passos, a sombra enorme da parte acesa faz o escuro, e ela fica clara no meio */}
      <div className={cn('absolute inset-0', !rect && 'bg-foreground/60')} aria-hidden='true' />
      {rect && (
        <div
          aria-hidden='true'
          className='pointer-events-none absolute shadow-[0_0_0_200vmax_rgb(31_27_22/0.6)] transition-all duration-300 ease-out motion-reduce:transition-none'
          style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height, borderRadius: rect.radius }}
        />
      )}

      <div
        ref={card}
        role='dialog'
        aria-modal='true'
        aria-labelledby='tour-titulo'
        aria-describedby='tour-texto'
        className={cn(
          'bg-cream absolute flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-5 rounded-2xl p-6 shadow-[0_28px_60px_-24px_rgb(31_27_22/0.55)] transition-[top,left] duration-300 ease-out motion-reduce:transition-none sm:p-7',
          !rect && 'w-[min(28rem,calc(100vw-2rem))]',
          // Até medir, fica transparente: não aparece num canto e pula para o lugar
          !cardPosition && 'opacity-0'
        )}
        style={cardPosition ?? undefined}
      >
        <div className='flex items-start justify-between gap-4'>
          {rect ? (
            <span className='text-muted-foreground pt-1 text-xs font-medium tabular-nums'>
              {position} de {total}
            </span>
          ) : (
            <span className='bg-honey text-foreground flex size-11 items-center justify-center rounded-full'>
              <CoffeeIcon className='size-5' aria-hidden='true' />
            </span>
          )}
          <button
            type='button'
            onClick={onClose}
            aria-label='Fechar o tour'
            className='text-muted-foreground hover:bg-sand hover:text-foreground -mt-1 -mr-2 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors'
          >
            <XIcon className='size-4' />
          </button>
        </div>

        <div className='flex flex-col gap-2'>
          <h2 id='tour-titulo' className={overlayTitleClassName}>
            {step.title}
          </h2>
          <div id='tour-texto' className={cn(overlayDescriptionClassName, 'flex flex-col gap-3')}>
            {step.text}
          </div>
        </div>

        <div className='flex items-center justify-between gap-3'>
          {index > 0 ? (
            <Button type='button' variant='ghost' size='md' className='hover:bg-sand -ml-3' onClick={back}>
              Voltar
            </Button>
          ) : (
            <Button type='button' variant='ghost' size='md' className='hover:bg-sand -ml-3' onClick={onClose}>
              Agora não
            </Button>
          )}
          <Button ref={primary} type='button' variant='honey' size='md' onClick={next}>
            {last ? 'Começar a escrever' : index === 0 ? 'Mostrar como funciona' : 'Próximo'}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default TourPergunta
