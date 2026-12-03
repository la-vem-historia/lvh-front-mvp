'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { createPortal } from 'react-dom'

import { Popover } from '@base-ui/react/popover'
import { ExpandIcon, ListIcon, MoonIcon, ShrinkIcon, SlidersHorizontalIcon, SunIcon, XIcon } from 'lucide-react'

import BookReader from '@/components/livro/book-reader'

import type { Book } from '@/lib/lvh/types'
import { cn } from '@/lib/utils'

// Preferências de quem lê, guardadas só neste navegador
const NOITE_KEY = 'lvh:leitura-noite'
const PAGINAS_KEY = 'lvh:leitura-paginas'
const VIRADA_KEY = 'lvh:leitura-virada'
// Tempo parado até os controles sumirem e ficar só o livro
const IDLE_MS = 2200

// Modo noite: as luzes do quarto apagadas e uma luz de leitura acesa um pouco acima de quem lê (acima da câmera).
// Por isso o centro da luz fica um pouco acima do meio do livro, e tudo o que ela alcança se ilumina junto:
// - a superfície: o mesmo creme do site, só que na penumbra, com uma poça de luz quente embaixo e em volta do
//   livro que vai se apagando até o escuro nas bordas da tela
// - o livro: claro no meio e escurecendo aos poucos para as pontas e as bordas (a vinheta de uma luz só)
// A sombra do livro cai para baixo e um pouco para a frente, porque a luz vem de cima e da frente
const LIGHT_AT = '50% 40%'
const NIGHT_ROOM = '#120f0c'
const NIGHT_SURFACE = `radial-gradient(ellipse 70% 78% at ${LIGHT_AT}, rgb(156 142 118) 0%, rgb(118 105 86) 32%, rgb(66 57 46) 62%, rgb(30 25 20) 85%, rgb(18 15 12) 100%)`
// Vinheta da luz, em multiplicação sobre tudo: branca no centro, caindo para as pontas do livro e para fora
const NIGHT_LAMP = `radial-gradient(ellipse 60% 70% at ${LIGHT_AT}, rgb(255 252 246) 0%, rgb(252 245 232) 40%, rgb(236 222 200) 62%, rgb(200 182 158) 80%, rgb(140 122 100) 100%)`
const NIGHT_SHADOW = 'drop-shadow(0 8px 10px rgb(0 0 0 / 0.5)) drop-shadow(0 26px 40px rgb(0 0 0 / 0.42))'
// Quanto tempo as luzes levam para apagar e acender
const LIGHTS_MS = 900

const readPreference = <T extends string>(key: string, fallback: T): T => {
  try {
    return (window.localStorage.getItem(key) as T | null) ?? fallback
  } catch {
    return fallback
  }
}

const savePreference = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Sem storage, a escolha vale só até fechar a página
  }
}

const glassClassName =
  'flex items-center rounded-full bg-black/55 text-white backdrop-blur-md shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)]'
const sectionTitleClassName = 'text-[0.6875rem] font-medium tracking-[0.12em] text-white/60 uppercase'
const iconButtonClassName =
  'flex size-10 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/15 [&_svg]:size-[1.125rem]'

type LeituraImersivaProps = {
  book: Book
  // Texto discreto acima do livro: de quem é o livro e, no link de convidado, quem está lendo
  caption?: string
  // Sem onClose (o convidado), o livro não tem como ser fechado: para ele, o livro é a página toda
  onClose?: () => void
}

// Modo de leitura: o livro aberto em tela cheia, sobre o mesmo creme do site, sem nada em volta. À noite, as luzes
// apagam e fica só a luz de leitura sobre o livro. Os controles aparecem ao mexer o mouse ou tocar, e somem sozinhos
const LeituraImersiva = ({ book, caption, onClose }: LeituraImersivaProps) => {
  const [noite, setNoite] = useState(() => readPreference<'ligado' | 'desligado'>(NOITE_KEY, 'desligado') === 'ligado')
  const [paginas, setPaginas] = useState(() => readPreference<'duas' | 'uma'>(PAGINAS_KEY, 'uma'))
  const [virada, setVirada] = useState(() => readPreference(VIRADA_KEY, 'ligada') === 'ligada')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsOpenRef = useRef(false)
  const [indexOpen, setIndexOpen] = useState(false)
  const indexOpenRef = useRef(false)
  const [visible, setVisible] = useState(true)
  const [fullscreen, setFullscreen] = useState(false)
  const idleTimer = useRef<number | undefined>(undefined)
  const hovering = useRef(false)

  // Qualquer movimento mostra os controles; parado, eles somem (menos com o mouse em cima deles)
  const wake = useCallback(() => {
    setVisible(true)
    window.clearTimeout(idleTimer.current)
    idleTimer.current = window.setTimeout(() => {
      if (!hovering.current && !settingsOpenRef.current && !indexOpenRef.current) setVisible(false)
    }, IDLE_MS)
  }, [])

  // Índice com capítulos e busca: enquanto aberto, os controles não somem
  const openIndex = useCallback(
    (open: boolean) => {
      indexOpenRef.current = open
      setIndexOpen(open)
      wake()
    },
    [wake]
  )

  useEffect(() => {
    // Os controles já começam à vista; só o relógio para escondê-los é que liga aqui
    idleTimer.current = window.setTimeout(() => {
      if (!hovering.current && !settingsOpenRef.current && !indexOpenRef.current) setVisible(false)
    }, IDLE_MS)

    // A página de trás não rola enquanto o livro está aberto
    // e o espaço reservado da barra de rolagem some, para a superfície ir de ponta a ponta
    const root = document.documentElement
    const overflow = root.style.overflow
    const gutter = root.style.scrollbarGutter

    root.style.overflow = 'hidden'
    root.style.scrollbarGutter = 'auto'

    const handleKey = (event: KeyboardEvent) => {
      wake()
      // Com os ajustes abertos, o Esc fecha só o painel
      if (event.key === 'Escape' && !document.fullscreenElement && !settingsOpenRef.current) {
        if (indexOpenRef.current) openIndex(false)
        else onClose?.()
      }
    }
    const handleFullscreen = () => setFullscreen(Boolean(document.fullscreenElement))

    window.addEventListener('keydown', handleKey)
    document.addEventListener('fullscreenchange', handleFullscreen)

    return () => {
      window.clearTimeout(idleTimer.current)
      root.style.overflow = overflow
      root.style.scrollbarGutter = gutter
      window.removeEventListener('keydown', handleKey)
      document.removeEventListener('fullscreenchange', handleFullscreen)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    }
  }, [wake, onClose, openIndex])

  const toggleNoite = () => {
    const next = !noite

    setNoite(next)
    savePreference(NOITE_KEY, next ? 'ligado' : 'desligado')
  }

  const choosePaginas = (value: 'duas' | 'uma') => {
    setPaginas(value)
    savePreference(PAGINAS_KEY, value)
  }

  const toggleVirada = () => {
    const next = !virada

    setVirada(next)
    savePreference(VIRADA_KEY, next ? 'ligada' : 'desligada')
  }

  const openSettings = (open: boolean) => {
    settingsOpenRef.current = open
    setSettingsOpen(open)
    wake()
  }

  // Com uma página só, a folha não tem como virar como num livro aberto: a página apenas troca
  const singlePage = paginas === 'uma'
  const animate = virada && !singlePage

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    else document.documentElement.requestFullscreen().catch(() => {})
  }

  return createPortal(
    <div
      role='dialog'
      aria-modal='true'
      aria-label={`Lendo ${caption ?? 'o livro'}`}
      onPointerMove={wake}
      onPointerDown={wake}
      className={cn('bg-background fixed inset-0 z-[70] flex flex-col', !visible && 'cursor-none')}
    >
      {/* A superfície na penumbra, iluminada só pela luz de leitura: clara em volta do livro, escura nas bordas */}
      <div
        aria-hidden='true'
        className='pointer-events-none absolute inset-0 transition-opacity ease-in-out'
        style={{
          backgroundColor: NIGHT_ROOM,
          backgroundImage: NIGHT_SURFACE,
          opacity: noite ? 1 : 0,
          transitionDuration: `${LIGHTS_MS}ms`
        }}
      />

      <BookReader
        book={book}
        immersive
        controlsVisible={visible}
        shadow={noite ? NIGHT_SHADOW : undefined}
        singlePage={singlePage}
        animate={animate}
        indexOpen={indexOpen}
        onIndexOpenChange={openIndex}
        darkSurface={noite}
        lighting={
          // A luz de leitura sobre o livro: em multiplicação, esquenta o meio das páginas e deixa as bordas do livro
          // e o quarto na penumbra. Fica por baixo das setas e da régua, que continuam legíveis
          <div
            aria-hidden='true'
            className='pointer-events-none absolute inset-0 mix-blend-multiply transition-opacity ease-in-out'
            style={{ background: NIGHT_LAMP, opacity: noite ? 1 : 0, transitionDuration: `${LIGHTS_MS}ms` }}
          />
        }
      />

      {/* De quem é o livro: só texto, centralizado acima do livro, para não parecer mais um botão. Com uma página
          por vez o livro sobe até quase o topo da tela, e o texto ficaria em cima dele */}
      {caption && !singlePage && (
        <p
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 truncate px-48 pt-7 text-center text-sm transition-opacity duration-500 max-md:hidden',
            noite ? 'text-white/60' : 'text-night/75',
            visible ? 'opacity-100' : 'opacity-0'
          )}
        >
          {caption}
        </p>
      )}

      {/* Controles no canto de cima à direita: modo noite, ajustes, tela cheia e sair; o índice logo abaixo */}
      <div
        onPointerEnter={() => (hovering.current = true)}
        onPointerLeave={() => (hovering.current = false)}
        className={cn(
          'absolute top-0 right-0 flex flex-col items-end gap-3.5 p-3 transition-opacity duration-500 sm:p-5',
          visible ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
      >
        <div className='flex flex-col items-end gap-3.5'>
          <div className={cn(glassClassName, 'gap-0.5 p-1', noite && 'bg-white/10')}>
            <button
              type='button'
              onClick={toggleNoite}
              aria-pressed={noite}
              aria-label={noite ? 'Acender as luzes' : 'Modo noite'}
              title={noite ? 'Acender as luzes' : 'Modo noite'}
              className={iconButtonClassName}
            >
              {noite ? <SunIcon /> : <MoonIcon />}
            </button>
            {/* Ajustes da leitura: uma ou duas páginas e a animação da folha */}
            <Popover.Root open={settingsOpen} onOpenChange={openSettings}>
              <Popover.Trigger
                aria-label='Ajustes da leitura'
                title='Ajustes da leitura'
                className={cn(iconButtonClassName, settingsOpen && 'bg-white/15')}
              >
                <SlidersHorizontalIcon />
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner side='bottom' align='end' sideOffset={10} className='z-[80]'>
                  <Popover.Popup
                    onPointerEnter={() => (hovering.current = true)}
                    onPointerLeave={() => (hovering.current = false)}
                    className='flex w-[19rem] flex-col gap-5 rounded-3xl bg-night/90 p-5 text-white shadow-[0_24px_60px_-20px_rgb(0_0_0/0.7)] backdrop-blur-xl outline-none'
                  >
                    {/* Em telas estreitas só cabe uma página, então a escolha nem aparece */}
                    <section className='flex flex-col gap-3 max-[819px]:hidden'>
                      <p className={sectionTitleClassName}>Páginas</p>
                      <div role='radiogroup' aria-label='Páginas' className='flex rounded-full bg-white/10 p-1'>
                        {(
                          [
                            ['duas', 'Duas páginas'],
                            ['uma', 'Uma página']
                          ] as const
                        ).map(([value, label]) => (
                          <button
                            key={value}
                            type='button'
                            role='radio'
                            aria-checked={paginas === value}
                            onClick={() => choosePaginas(value)}
                            className={cn(
                              'flex-1 cursor-pointer rounded-full px-3 py-2 text-sm transition-colors',
                              paginas === value ? 'bg-white text-night' : 'text-white/80 hover:text-white'
                            )}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </section>

                    <section className='flex flex-col gap-2'>
                      <div className='flex items-center justify-between gap-4'>
                        <span id='virada-label' className='text-sm'>
                          Animação de virar a página
                        </span>
                        <button
                          type='button'
                          role='switch'
                          aria-checked={animate}
                          aria-labelledby='virada-label'
                          disabled={singlePage}
                          onClick={toggleVirada}
                          className={cn(
                            'relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors disabled:cursor-default disabled:opacity-40',
                            animate ? 'bg-honey' : 'bg-white/20'
                          )}
                        >
                          <span
                            className={cn(
                              'absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform',
                              animate && 'translate-x-5'
                            )}
                          />
                        </button>
                      </div>
                      {singlePage && (
                        <p className='text-xs text-pretty text-white/60'>
                          Com uma página por vez, a página troca sem animação.
                        </p>
                      )}
                    </section>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
            <button
              type='button'
              onClick={toggleFullscreen}
              aria-label={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              title={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              className={cn(iconButtonClassName, 'max-sm:hidden')}
            >
              {fullscreen ? <ShrinkIcon /> : <ExpandIcon />}
            </button>
            {onClose && (
              <button
                type='button'
                onClick={onClose}
                aria-label='Fechar o livro'
                title='Fechar o livro (Esc)'
                className={iconButtonClassName}
              >
                <XIcon />
              </button>
            )}
          </div>
          <button
            type='button'
            onClick={() => openIndex(!indexOpen)}
            aria-expanded={indexOpen}
            className={cn(
              glassClassName,
              'cursor-pointer gap-2 px-4 py-2.5 text-sm transition-colors',
              noite ? 'bg-white/10 hover:bg-white/20' : 'hover:bg-black/65',
              indexOpen && (noite ? 'bg-white/20' : 'bg-black/70')
            )}
          >
            <ListIcon className='size-4' />
            Índice
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default LeituraImersiva
