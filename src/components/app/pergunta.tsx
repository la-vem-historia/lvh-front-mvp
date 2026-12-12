'use client'

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ALargeSmallIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  BookmarkIcon,
  ExpandIcon,
  ImageIcon,
  MicIcon,
  PauseIcon,
  PlayIcon,
  ShrinkIcon,
  SquareIcon,
  XIcon
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import ColaboradoresPergunta from '@/components/app/colaboradores-pergunta'
import RespostaConvidado, {
  AbasDoCartao,
  isPending,
  type GuestAnswer,
  RESPOSTAS_CONVIDADOS_ID,
  useGuestAnswers
} from '@/components/app/respostas-convidados'
import Lightbox from '@/components/app/lightbox'
import TourPergunta, { type TourStep } from '@/components/app/tour-pergunta'
import { eyebrowClassName, overlayDescriptionClassName, overlayTitleClassName, pageTitleClassName } from '@/components/app/page-heading'
import { useUpdateUser, useUser } from '@/components/app/session'
import { recipientOf } from '@/lib/lvh/livros'
import { paperStyle } from '@/lib/lvh/paper'
import { useDictation } from '@/components/app/use-dictation'
import { useRecorder } from '@/components/app/use-recorder'

import {
  addAudio as addAudioToAnswer,
  addPhoto as addPhotoToAnswer,
  getAnswer,
  getBookmarks,
  getQuestionContext,
  removeAudio as removeAudioFromAnswer,
  removePhoto as removePhotoFromAnswer,
  saveAnswer,
  setBookmark,
  setPhotoCaption
} from '@/lib/lvh/api'
import { PhotoError, formatSeconds, preparePhoto } from '@/lib/lvh/media'
import type { Answer, AnswerChanges, AudioRecording, QuestionContext } from '@/lib/lvh/types'
import { cn } from '@/lib/utils'
import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'

// Uma foto por resposta: para trocar, a pessoa remove a atual
const MAX_PHOTOS = 1
// Pausa na digitação antes de salvar. Sair da tela salva na hora, sem esperar
const SAVE_DELAY = 2000

type Status = 'idle' | 'saving' | 'saved' | 'error'

const statusLabel: Record<Status, string> = {
  idle: '',
  saving: 'Salvando…',
  saved: 'Salvo',
  error: 'Não foi possível salvar'
}

// Chave da preferência de letra maior no localStorage
const LETRA_MAIOR = 'lvh:letra-maior'

// Botão redondo só com ícone, com o nome num balão. Ligado (ditando, gravando, convidando) fica escuro
const ToolButton = ({
  label,
  pressed,
  disabled,
  onClick,
  tour,
  className,
  children
}: {
  label: string
  pressed?: boolean
  // Nome da parte no tour da tela
  tour?: string
  disabled?: boolean
  onClick: () => void
  className?: string
  children: ReactNode
}) => (
  <Tooltip>
    <TooltipTrigger
      render={
        <button
          type='button'
          data-tour={tour}
          aria-label={label}
          aria-pressed={pressed}
          aria-disabled={disabled}
          onClick={() => !disabled && onClick()}
          className={cn(
            'flex size-10 cursor-pointer items-center justify-center rounded-full transition-colors [&_svg]:size-5',
            alvoDeToqueClassName,
            pressed ? 'bg-foreground text-cream' : 'hover:bg-sand',
            disabled && 'cursor-not-allowed opacity-40 hover:bg-transparent',
            className
          )}
        />
      }
    >
      {children}
    </TooltipTrigger>
    <TooltipContent side='bottom' sideOffset={8} className='max-w-60 rounded-lg px-3 py-2 text-center text-sm'>
      {label}
    </TooltipContent>
  </Tooltip>
)

const RemoveButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button
    type='button'
    onClick={onClick}
    aria-label={label}
    className='text-muted-foreground hover:bg-sand hover:text-foreground flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors'
  >
    <XIcon className='size-4' />
  </button>
)

// Recado de voz compacto, no lugar do player do navegador: tocar, ver o avanço e remover
const VoiceNote = ({ audio, onRemove }: { audio: AudioRecording; onRemove: () => void }) => {
  const player = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const progress = audio.seconds ? Math.min(current / audio.seconds, 1) : 0

  const toggle = () => {
    const element = player.current

    if (!element) return
    if (element.paused) element.play().catch(() => setPlaying(false))
    else element.pause()
  }

  return (
    <div className='bg-background flex h-14 min-w-0 flex-1 basis-64 items-center gap-3 rounded-full p-1.5 pr-2'>
      <audio
        ref={player}
        src={audio.url}
        preload='metadata'
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false)
          setCurrent(0)
        }}
        onTimeUpdate={event => setCurrent(event.currentTarget.currentTime)}
      />
      <button
        type='button'
        onClick={toggle}
        aria-label={playing ? 'Pausar a sua voz' : 'Ouvir a sua voz'}
        className={cn(
          'bg-honey text-foreground hover:bg-honey-strong flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors',
          alvoDeToqueClassName
        )}
      >
        {playing ? <PauseIcon className='size-4 fill-current' /> : <PlayIcon className='ml-0.5 size-4 fill-current' />}
      </button>
      <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
        <span className='text-sm font-medium'>Sua voz</span>
        <div className='bg-sand h-1 overflow-hidden rounded-full'>
          <div className='bg-foreground h-full rounded-full' style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
      <span className='text-muted-foreground shrink-0 text-xs tabular-nums'>
        {playing || current ? `${formatSeconds(Math.floor(current))} / ` : ''}
        {formatSeconds(audio.seconds)}
      </span>
      <RemoveButton label='Remover a gravação' onClick={onRemove} />
    </div>
  )
}

// Ondas de som dentro de um quadrado: gravar a própria voz
const VoiceIcon = () => (
  <svg
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth={1.75}
    strokeLinecap='round'
    aria-hidden='true'
  >
    <rect x='3' y='3' width='18' height='18' rx='4' />
    <path d='M8 10.5v3M10.67 8.5v7M13.33 9.5v5M16 11v2' />
  </svg>
)

// Pessoa com um coração: chamar alguém da família para responder junto
const InviteIcon = () => (
  <svg
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth={1.75}
    strokeLinecap='round'
    strokeLinejoin='round'
    aria-hidden='true'
  >
    <circle cx='10' cy='8' r='4.5' />
    <path d='M3 21a7 7 0 0 1 10.5-6.06' />
    <path d='M18.5 21s-3.5-2.06-3.5-4.35a1.9 1.9 0 0 1 3.5-1.03 1.9 1.9 0 0 1 3.5 1.03c0 2.29-3.5 4.35-3.5 4.35z' />
  </svg>
)

// Coluna da tela de escrever: 858px de conteúdo, a mesma largura para a pergunta e para a barra de baixo
const columnClassName = 'mx-auto w-full max-w-[56.625rem] px-4 sm:px-6'

// Tecla do atalho no sistema de quem usa: ⌘ no Mac, Ctrl no resto
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

const Kbd = ({ children }: { children: string }) => (
  <kbd className='border-current/25 min-w-5 rounded-[5px] border px-1 font-sans text-[11px] leading-[18px] font-medium opacity-70'>
    {children}
  </kbd>
)

const Pergunta = ({ questionId }: { questionId: number }) => {
  const user = useUser()
  const updateUser = useUpdateUser()
  // Tour da tela: abre sozinho na primeira pergunta
  const [touring, setTouring] = useState(false)
  // Tela cheia para escrever: some o cabeçalho e o aviso da assinatura, fica só a pergunta.
  // A marca data-escrita diz que a tela cheia é desta tela (a leitura do livro tem a sua)
  const [fullscreen, setFullscreen] = useState(false)
  // Letra maior na resposta: a escolha fica guardada no aparelho, para quem tem dificuldade de ler não precisar
  // ligar de novo a cada pergunta
  const [letraMaior, setLetraMaior] = useState(
    () => typeof window !== 'undefined' && window.localStorage.getItem(LETRA_MAIOR) === '1'
  )
  const [context, setContext] = useState<QuestionContext | null | undefined>(undefined)
  const [text, setText] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [captions, setCaptions] = useState<string[]>([])
  const captionTimer = useRef<number | undefined>(undefined)
  const [audio, setAudio] = useState<AudioRecording | undefined>()
  // #convidar (vindo dos primeiros passos) já abre o convite
  const [inviting, setInviting] = useState(() => typeof window !== 'undefined' && window.location.hash === '#convidar')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string | null>(null)
  const [openPhoto, setOpenPhoto] = useState<string | null>(null)
  const [bookmarked, setBookmarked] = useState(false)
  const [peopleCount, setPeopleCount] = useState(0)
  // Respostas de convidados: viram abas no cartão. null é a aba da sua resposta. Ao trocar de pergunta,
  // o id guardado não existe nas respostas da nova, e o cartão volta sozinho para a sua resposta
  const [guestTab, setGuestTab] = useState<string | null>(null)
  // Vindo do aviso do Início (#outras-respostas): abre direto na aba da primeira resposta nova
  const openFromHome = useCallback((items: GuestAnswer[]) => {
    if (window.location.hash !== `#${RESPOSTAS_CONVIDADOS_ID}` || !items.length) return

    setGuestTab((items.find(isPending) ?? items[0]).contribution.id)
    window.history.replaceState(null, '', window.location.pathname)
  }, [])
  const { items: guestAnswers, reload: reloadGuests } = useGuestAnswers(questionId, inviting, openFromHome)
  const activeGuest = guestAnswers.find(item => item.contribution.id === guestTab)
  // Remover voz ou foto pede confirmação num modal: não dá para desfazer
  const [confirmRemove, setConfirmRemove] = useState<{ kind: 'audio' } | { kind: 'photo'; index: number } | null>(null)
  // Aberto à parte: o texto do modal não troca enquanto ele fecha
  const [removeOpen, setRemoveOpen] = useState(false)
  const askRemove = (target: NonNullable<typeof confirmRemove>) => {
    setConfirmRemove(target)
    setRemoveOpen(true)
  }
  const closePhoto = useCallback(() => setOpenPhoto(null), [])
  const textRef = useRef('')
  const saveTimer = useRef<number | undefined>(undefined)
  const fileInput = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const router = useRouter()

  useEffect(() => {
    Promise.all([getQuestionContext(user, questionId), getAnswer(questionId), getBookmarks()]).then(
      ([nextContext, answer, bookmarks]) => {
        setContext(nextContext)
        setBookmarked(bookmarks.includes(questionId))
        textRef.current = answer?.text ?? ''
        setText(textRef.current)
        setPhotos(answer?.photos ?? [])
        setCaptions(answer?.photoCaptions ?? [])
        setAudio(answer?.audio)
      }
    )
  }, [user, questionId])

  const toggleBookmark = () => {
    setBookmarked(!bookmarked)
    setBookmark(questionId, !bookmarked)
  }

  // Links dos primeiros passos apontam para #ferramentas, que só existe depois de carregar.
  // #convidar não rola: ele já abre o modal de convite
  useEffect(() => {
    if (!context || !window.location.hash || window.location.hash === '#convidar') return

    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [context])

  // Ao abrir a pergunta, o cursor já espera no fim da resposta: dá para escrever sem tocar no mouse.
  // No celular não, para o teclado não cobrir a pergunta assim que a tela abre
  useEffect(() => {
    const textarea = textareaRef.current

    if (!context || !textarea || window.location.hash || !window.matchMedia('(pointer: fine)').matches) return

    textarea.focus()
    textarea.setSelectionRange(textarea.value.length, textarea.value.length)
  }, [context])

  // ⌘/Ctrl + Enter vai para a próxima pergunta; com Shift, volta para a anterior.
  // Tab fica livre para o que sempre fez: andar pelos botões de ditar, gravar e adicionar foto
  useEffect(() => {
    if (!context) return

    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey) || event.altKey) return
      // Legenda da foto e formulário de convite têm o próprio Enter
      if (event.target instanceof HTMLElement && event.target.closest('input, select, form')) return

      const target = event.shiftKey
        ? context.previous && `/app/pergunta/${context.previous.id}`
        : context.next
          ? `/app/pergunta/${context.next.id}`
          : '/app'

      if (!target) return
      event.preventDefault()
      router.push(target)
    }

    window.addEventListener('keydown', handleKey)

    return () => window.removeEventListener('keydown', handleKey)
  }, [context, router])

  // Primeira pergunta aberta: o tour começa depois que a tela assenta. Quem chega por um link com destino
  // (#convidar, #ferramentas, #outras-respostas) já veio fazer algo; o tour espera a próxima visita
  useEffect(() => {
    if (!context || user.questionTourSeen || window.location.hash) return

    const timer = window.setTimeout(() => setTouring(true), 600)

    return () => window.clearTimeout(timer)
  }, [context, user.questionTourSeen])

  useEffect(() => {
    const handleChange = () => {
      const active = Boolean(document.fullscreenElement) && document.documentElement.dataset.escrita !== undefined

      // Saiu pelo Esc ou pelo navegador: a marca vai embora junto
      if (!document.fullscreenElement) delete document.documentElement.dataset.escrita
      setFullscreen(active)
    }

    handleChange()
    document.addEventListener('fullscreenchange', handleChange)

    return () => document.removeEventListener('fullscreenchange', handleChange)
  }, [])

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {})

      return
    }

    document.documentElement.dataset.escrita = ''
    document.documentElement.requestFullscreen().catch(() => {
      delete document.documentElement.dataset.escrita
    })
  }

  const closeTour = () => {
    setTouring(false)
    if (!user.questionTourSeen) updateUser({ questionTourSeen: true })
    // Volta para onde se escreve, como quando a tela abre
    if (window.matchMedia('(pointer: fine)').matches) textareaRef.current?.focus({ preventScroll: true })
  }

  // O mesmo botão abre e fecha o convite
  const toggleInvite = () => {
    if (inviting) return setInviting(false)

    // O próprio formulário rola até o botão de enviar quando termina de abrir
    setInviting(true)
  }

  const persist = (changes: AnswerChanges) => {
    setStatus('saving')
    setError(null)
    saveAnswer(questionId, changes)
      .then(() => setStatus('saved'))
      .catch((reason: Error) => {
        setStatus('error')
        setError(reason.message)
      })
  }

  // Texto salva sozinho depois de uma pausa na digitação
  const scheduleTextSave = (value: string) => {
    window.clearTimeout(saveTimer.current)
    setStatus('saving')
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = undefined
      persist({ text: value })
    }, SAVE_DELAY)
  }

  // Ao sair da tela com digitação pendente, salva na hora
  useEffect(
    () => () => {
      if (saveTimer.current === undefined) return
      window.clearTimeout(saveTimer.current)
      saveAnswer(questionId, { text: textRef.current }).catch(() => {})
    },
    [questionId]
  )

  const updateText = (value: string) => {
    textRef.current = value
    setText(value)
    scheduleTextSave(value)
  }

  const dictation = useDictation(spoken => {
    const current = textRef.current

    updateText(current ? `${current.replace(/\s*$/, '')} ${spoken}` : spoken)
  })

  // Fotos e voz: a tela mostra na hora e a mídia sobe para o storage em seguida. Quando a API responde,
  // a tela passa a mostrar o que ficou guardado (ou volta atrás, se não deu certo)
  const currentQuestion = useRef(questionId)

  useEffect(() => {
    currentQuestion.current = questionId
  }, [questionId])

  const showMedia = useCallback(
    (answer: Answer | undefined, forQuestion: number) => {
      if (currentQuestion.current !== forQuestion) return

      setPhotos(answer?.photos ?? [])
      setCaptions(answer?.photoCaptions ?? [])
      setAudio(answer?.audio)
    },
    []
  )

  const runMedia = (task: () => Promise<Answer | undefined | void>) => {
    const forQuestion = questionId

    setStatus('saving')
    setError(null)
    task()
      .then(answer => {
        if (answer) showMedia(answer, forQuestion)
        if (currentQuestion.current === forQuestion) setStatus('saved')
      })
      .catch((reason: Error) => {
        if (currentQuestion.current !== forQuestion) return
        setStatus('error')
        setError(reason.message)
        // Mostra o que de fato ficou: a mídia que não pôde ser removida volta, a que foi recusada sai
        getAnswer(forQuestion).then(answer => showMedia(answer, forQuestion))
      })
  }

  const recorder = useRecorder(recording => {
    setAudio(recording)
    runMedia(() => addAudioToAnswer(questionId, recording))
  })

  const removeAudio = () => {
    setAudio(undefined)
    runMedia(() => removeAudioFromAnswer(questionId))
  }

  const addPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]

    event.target.value = ''
    if (!file || photos.length >= MAX_PHOTOS) return

    let photo: Awaited<ReturnType<typeof preparePhoto>>

    // Formato que o navegador não abre, arquivo grande demais ou corrompido: avisa em vez de não fazer nada
    try {
      photo = await preparePhoto(file)
    } catch (reason) {
      setError(reason instanceof PhotoError ? reason.message : 'Não foi possível abrir esta foto. Tente uma em JPG ou PNG.')

      return
    }

    setPhotos([...photos, photo.dataUrl])
    setCaptions([...captions.slice(0, photos.length), ''])
    runMedia(() => addPhotoToAnswer(questionId, photo))
  }

  const removePhoto = (index: number) => {
    setPhotos(photos.filter((_, photoIndex) => photoIndex !== index))
    setCaptions(captions.filter((_, photoIndex) => photoIndex !== index))
    runMedia(() => removePhotoFromAnswer(questionId, index))
  }

  const saveCaption = (index: number, value: string) => runMedia(() => setPhotoCaption(questionId, index, value))

  // Legenda opcional: salva sozinha depois de uma pausa, como o texto da resposta
  const updateCaption = (index: number, value: string) => {
    const next = photos.map((_, photoIndex) => (photoIndex === index ? value : (captions[photoIndex] ?? '')))

    setCaptions(next)
    window.clearTimeout(captionTimer.current)
    setStatus('saving')
    captionTimer.current = window.setTimeout(() => {
      captionTimer.current = undefined
      saveCaption(index, value)
    }, SAVE_DELAY)
  }

  const photoFull = photos.length >= MAX_PHOTOS

  if (context === undefined) return null

  if (context === null) {
    return (
      <div className='mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-24 max-md:py-8 sm:px-6'>
        <h1 className={pageTitleClassName}>Pergunta não encontrada.</h1>
        <Button render={<Link href='/app' />} nativeButton={false} variant='honey' size='cta' className='w-fit'>
          Voltar aos capítulos
        </Button>
      </div>
    )
  }

  // Livro concluído não recebe mudanças: para editar, a pessoa reabre em Meus livros
  if (user.activeBook?.status === 'concluido') {
    return (
      <div className='mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-24 sm:px-6'>
        <h1 className={pageTitleClassName}>Este livro está concluído.</h1>
        <p className='text-muted-foreground text-base text-pretty'>
          Ele está pronto e continua online para quem lê. Para mudar uma resposta, reabra o livro em Meus livros.
        </p>
        <div className='flex flex-wrap items-center gap-3'>
          <Button
            render={<Link href='/app/livros' />}
            nativeButton={false}
            variant='honey'
            size='cta'
            className='w-fit'
          >
            Ir para Meus livros
          </Button>
          <Button
            render={<Link href='/app/livro' />}
            nativeButton={false}
            variant='outline'
            size='cta'
            className='w-fit'
          >
            Ler o livro
          </Button>
        </div>
      </div>
    )
  }

  const { question, chapter, position, previous, next, nextChapter } = context
  const modifier = isMac() ? '⌘' : 'Ctrl'
  const recipient = user.activeBook ? recipientOf(user.activeBook) : 'a sua família'
  const touch = window.matchMedia('(pointer: coarse)').matches
  const tourSteps: TourStep[] = [
    {
      title: 'Este livro pede calma',
      text: (
        <>
          <p>
            Cada resposta vai ficar para {recipient} e para quem vier depois. Vale escrever com atenção e carinho,
            sem pressa.
          </p>
          <p>Antes de começar, faça um café, vá para um lugar calmo e pause as notificações do celular e do computador.</p>
        </>
      )
    },
    {
      target: 'resposta',
      title: 'Sua folha de respostas',
      text: (
        <p>Sempre escreva como se estivesse falando com {recipient}. Tudo salva sozinho enquanto você escreve.</p>
      )
    },
    {
      target: 'ditar',
      title: 'Prefere falar?',
      text: <p>Toque no microfone e fale. O texto aparece na resposta no fim de cada frase.</p>
    },
    {
      target: 'voz',
      title: 'A sua voz no livro',
      text: (
        <>
          <p>
            Grave áudios curtos, de até 10 segundos, para o que a voz diz melhor do que a escrita: uma palavra
            difícil, uma expressão em outra língua, uma cantiga cantarolada, o seu jeito de chamar alguém.
          </p>
          <p>O áudio entra no livro, e quem lê pode ouvir você.</p>
        </>
      )
    },
    {
      target: 'foto',
      title: 'Uma foto',
      text: <p>Cada resposta pode ter uma foto, com uma legenda curta.</p>
    },
    {
      target: 'convidar',
      title: 'Outras pessoas da família',
      text: (
        <p>
          Convide alguém para responder esta pergunta do ponto de vista dela. A resposta dessa pessoa só entra no
          livro depois que você lê e aprova.
        </p>
      )
    },
    {
      target: 'marcar',
      title: 'Marcar para depois',
      text: (
        <p>
          Marque uma pergunta para achar facilmente depois, seja para adicionar uma foto que você não tem em mãos ou
          simplesmente para respondê-la depois com mais calma.
        </p>
      )
    },
    {
      target: 'navegar',
      title: 'No seu ritmo',
      text: (
        <p>
          Não precisa seguir a ordem: passe para a próxima quando quiser e volte depois.
          {!touch && ` ${modifier} + Enter também leva para a próxima.`}
        </p>
      )
    },
    {
      target: 'tela-cheia',
      title: 'Só você e a pergunta',
      text: (
        <p>
          Para escrever sem distrações, deixe a pergunta ocupar a tela inteira. Para sair, aperte Esc ou clique no
          botão de novo.
        </p>
      )
    }
  ]

  return (
    <div className={cn(columnClassName, 'flex flex-col')}>
      {/* A tela tem a altura da janela, menos o cabeçalho (5rem), e não rola: o cartão de resposta ocupa o que sobra
          e para com uma folga antes da barra Anterior/Próxima (80px). O texto rola dentro dele, e as respostas de
          convidados viram abas no próprio cartão.
          No celular o cabeçalho de foco tem 68px (4.25rem) e as ferramentas descem para a barra de baixo:
          o cartão vai até 16px acima dela */}
      <div className='flex h-[calc(100svh-5rem)] min-h-[30rem] flex-col [:root[data-escrita]:fullscreen_&]:h-svh gap-6 pt-6 pb-[13.75rem] [@media(max-height:820px)]:gap-5 [@media(max-height:820px)]:pt-4 [@media(max-height:820px)]:pb-28 max-sm:h-[calc(100svh-4.25rem)] max-sm:min-h-[26rem] max-sm:pb-24 max-sm:[@media(max-height:820px)]:pb-24'>
        <div className='flex items-center justify-between text-sm'>
          {/* No celular a volta aos capítulos leva o nome do capítulo e a posição: a linha de cima vira a única,
              e a pergunta sobe */}
          <Link
            href='/app'
            className={cn(
              'text-muted-foreground hover:text-foreground flex items-center gap-2 max-sm:-my-2 max-sm:h-10 max-sm:min-w-0',
              alvoDeToqueClassName
            )}
          >
            <ArrowLeftIcon className='size-4 max-sm:shrink-0' />
            <span className='max-sm:hidden'>Capítulos</span>
            <span className={cn(eyebrowClassName, 'text-foreground truncate sm:hidden')}>
              <span className='sr-only'>Capítulos: </span>
              {chapter.title}{' '}
              <span className='text-muted-foreground font-normal'>
                · {position + 1} de {chapter.questions.length}
              </span>
            </span>
          </Link>
          <div className='flex items-center gap-3'>
            <span role='status' className='text-muted-foreground text-xs'>
              {statusLabel[status]}
            </span>
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type='button'
                    onClick={() => {
                      const ligar = !letraMaior
                      setLetraMaior(ligar)
                      try {
                        if (ligar) window.localStorage.setItem(LETRA_MAIOR, '1')
                        else window.localStorage.removeItem(LETRA_MAIOR)
                      } catch {
                        // Sem localStorage (navegação privada), a escolha vale só nesta tela
                      }
                    }}
                    aria-label='Letra maior'
                    aria-pressed={letraMaior}
                    className={cn(
                      'hover:bg-sand hover:text-foreground -my-2 flex size-9 cursor-pointer items-center justify-center rounded-full transition-colors',
                      alvoDeToqueClassName,
                      letraMaior ? 'bg-sand text-foreground' : 'text-muted-foreground'
                    )}
                  />
                }
              >
                <ALargeSmallIcon className='size-5' />
              </TooltipTrigger>
              <TooltipContent side='bottom' sideOffset={6} className='rounded-lg px-3 py-2 text-sm'>
                {letraMaior ? 'Voltar a letra ao normal' : 'Aumentar a letra'}
              </TooltipContent>
            </Tooltip>
            {/* No iPhone o navegador não deixa um site ocupar a tela: lá o botão não aparece.
                Nos outros celulares ele também some: a tela já é toda da escrita */}
            {document.fullscreenEnabled && (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type='button'
                      data-tour='tela-cheia'
                      onClick={toggleFullscreen}
                      aria-label={fullscreen ? 'Sair da tela cheia' : 'Escrever em tela cheia'}
                      className='text-muted-foreground hover:bg-sand hover:text-foreground -my-2 flex size-9 cursor-pointer items-center justify-center rounded-full transition-colors max-sm:hidden'
                    />
                  }
                >
                  {fullscreen ? <ShrinkIcon className='size-4' /> : <ExpandIcon className='size-4' />}
                </TooltipTrigger>
                <TooltipContent side='bottom' sideOffset={6} className='rounded-lg px-3 py-2 text-sm'>
                  {fullscreen ? 'Sair da tela cheia (Esc)' : 'Escrever em tela cheia'}
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>

        <div className='flex flex-col gap-2'>
          <p className={cn(eyebrowClassName, 'max-sm:hidden')}>
            {chapter.title}{' '}
            <span className='text-muted-foreground font-normal'>
              · {position + 1} de {chapter.questions.length}
            </span>
          </p>
          {/* O título vai até perto do marcador e só quebra quando não cabe; o marcador fica no alto, na altura da primeira linha */}
          <div className='flex items-start justify-between gap-2'>
            {/* No celular a pergunta é um degrau menor (24px): as longas não passam de três linhas e sobra papel para escrever */}
            <h1 className={cn(pageTitleClassName, 'text-wrap max-sm:text-2xl')}>{question.text}</h1>
            {/* Marcador de livro: separa a pergunta para voltar depois, com uma foto ou uma lembrança melhor */}
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type='button'
                    data-tour='marcar'
                    aria-pressed={bookmarked}
                    aria-label={bookmarked ? 'Desmarcar a pergunta' : 'Marcar para voltar depois'}
                    onClick={toggleBookmark}
                    className={cn(
                      'hover:bg-sand flex size-10 cursor-pointer items-center justify-center rounded-full transition-colors',
                      alvoDeToqueClassName,
                      bookmarked ? 'text-poppy' : 'text-muted-foreground hover:text-foreground'
                    )}
                  />
                }
              >
                <BookmarkIcon className='size-5' fill={bookmarked ? 'currentColor' : 'none'} />
              </TooltipTrigger>
              <TooltipContent side='bottom' sideOffset={6} className='rounded-lg px-3 py-2 text-sm'>
                {bookmarked ? 'Marcada. Ela fica em Marcadas, no painel.' : 'Marcar para voltar depois'}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* A resposta fica num cartão: o texto ocupa quase tudo e as ferramentas moram no rodapé dele.
          Ditar fica sozinho à esquerda, porque escreve no próprio campo; voz, foto e convite ficam juntos à direita */}
        <div
          data-tour='resposta'
          className='bg-paper flex min-h-0 flex-1 flex-col rounded-[2rem] shadow-[0_28px_50px_-34px_rgb(60_45_30/0.35)]'
          style={paperStyle(user.answerPaper ?? user.paper)}
        >
          {guestAnswers.length > 0 && (
            <AbasDoCartao items={guestAnswers} active={activeGuest ? guestTab : null} onSelect={setGuestTab} />
          )}
          {activeGuest && (
            <RespostaConvidado
              key={`${activeGuest.contribution.id}-${activeGuest.contribution.updatedAt}`}
              item={activeGuest}
              onChange={reloadGuests}
            />
          )}

          {/* A sua resposta só se esconde na aba de um convidado: o texto e o que estava sendo digitado continuam */}
          <div className={cn('flex min-h-0 flex-1 flex-col', activeGuest && 'hidden')}>
          <textarea
            ref={textareaRef}
            value={text}
            onChange={event => updateText(event.target.value)}
            aria-label='Sua resposta'
            maxLength={10000}
            placeholder={`Conte como se estivesse falando com ${user.activeBook ? recipientOf(user.activeBook) : 'a sua família'}…`}
            className={cn(
              'placeholder:text-muted-foreground/70 min-h-0 w-full flex-1 scrollbar-musgo resize-none overflow-y-auto bg-transparent px-6 font-(family-name:--font-fell) leading-relaxed outline-none sm:px-8',
              letraMaior ? 'text-2xl sm:text-[1.875rem]' : 'text-xl sm:text-2xl',
              guestAnswers.length ? 'pt-4 sm:pt-5' : 'pt-6 sm:pt-8'
            )}
          />

          {/* Anexos ficam dentro do cartão, logo acima das ferramentas: quem grava ou adiciona uma foto
              vê o resultado na hora, sem precisar rolar a página */}
          {(audio || photos.length > 0) && (
            <div className='flex flex-wrap gap-2 px-4 sm:px-5'>
              {audio && <VoiceNote audio={audio} onRemove={() => askRemove({ kind: 'audio' })} />}
              {photos.map((photo, index) => (
                <div
                  key={photo.slice(-32)}
                  className='bg-background flex h-14 min-w-0 flex-1 basis-64 items-center gap-3 rounded-full p-1.5 pr-2'
                >
                  <button
                    type='button'
                    onClick={() => setOpenPhoto(photo)}
                    aria-label={`Ampliar a foto ${index + 1}`}
                    className='shrink-0 cursor-zoom-in'
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo}
                      alt={captions[index] || `Foto ${index + 1} da resposta`}
                      className='size-11 rounded-full object-cover'
                    />
                  </button>
                  <input
                    value={captions[index] ?? ''}
                    onChange={event => updateCaption(index, event.target.value)}
                    // Enter confirma: sai do campo, e o onBlur salva na hora
                    onKeyDown={event => {
                      if (event.key !== 'Enter') return
                      event.preventDefault()
                      event.currentTarget.blur()
                    }}
                    onBlur={() => {
                      // Ao sair do campo, salva na hora para não perder a legenda ao trocar de página
                      if (captionTimer.current === undefined) return
                      window.clearTimeout(captionTimer.current)
                      captionTimer.current = undefined
                      saveCaption(index, captions[index] ?? '')
                    }}
                    maxLength={90}
                    aria-label='Legenda da foto (opcional)'
                    placeholder='Legenda da foto (opcional)'
                    className='placeholder:text-muted-foreground/70 min-w-0 flex-1 bg-transparent text-sm outline-none'
                  />
                  <RemoveButton
                    label={`Remover foto ${index + 1}`}
                    onClick={() => askRemove({ kind: 'photo', index })}
                  />
                </div>
              ))}
            </div>
          )}

          {(recorder.error || error) && (
            <p className='text-destructive px-6 pt-3 text-sm sm:px-8'>{recorder.error ?? error}</p>
          )}

          {/* Todas as ferramentas à esquerda: o canto direito fica livre, onde a mão procura o "próxima".
              Creme com sombra, como botões soltos sobre o papel: assim aparecem em qualquer fundo do editor.
              O creme é translúcido para puxar a cor e a textura do papel escolhido.
              No celular elas saem do cartão e ficam presas na barra de baixo, à esquerda do "Próxima":
              assim aparecem sem rolar, em qualquer altura de tela */}
          <div
            id='ferramentas'
            className='flex scroll-mt-40 items-center gap-3 p-4 max-sm:fixed max-sm:bottom-4 max-sm:left-4 max-sm:z-50 max-sm:gap-2 max-sm:p-0 sm:p-5'
          >
            {dictation.supported && (
              <>
                <ToolButton
                  label={dictation.listening ? 'Parar ditado' : 'Ditar: fale e o texto aparece'}
                  pressed={dictation.listening}
                  onClick={dictation.listening ? dictation.stop : dictation.start}
                  tour='ditar'
                  className={cn('shadow-button shrink-0', !dictation.listening && 'bg-cream/55')}
                >
                  <MicIcon />
                </ToolButton>
                <span aria-hidden='true' className='bg-foreground/20 h-6 w-px shrink-0 max-sm:hidden' />
              </>
            )}

            <div className='bg-cream/55 border-sand/60 shadow-button flex shrink-0 items-center gap-1 rounded-full border p-1'>
              {recorder.supported && !audio && (
                <ToolButton
                  label={recorder.recording ? 'Parar gravação' : 'Gravar sua voz'}
                  pressed={recorder.recording}
                  onClick={recorder.recording ? recorder.stop : recorder.start}
                  tour='voz'
                  className={cn(recorder.recording && 'w-auto gap-2 px-4')}
                >
                  {recorder.recording ? (
                    <>
                      <SquareIcon className='fill-current' />
                      <span className='text-sm tabular-nums'>
                        {formatSeconds(recorder.seconds)} / {formatSeconds(recorder.maxSeconds)}
                      </span>
                    </>
                  ) : (
                    <VoiceIcon />
                  )}
                </ToolButton>
              )}
              {/* Com a foto já adicionada, fica desativado e o balão explica como trocar */}
              {/* Gravando no celular, foto e convite saem da barra: o tempo da gravação precisa do espaço */}
              <ToolButton
                label={photoFull ? 'Esta resposta já tem uma foto. Para usar outra, remova a atual.' : 'Adicionar foto'}
                disabled={photoFull}
                onClick={() => fileInput.current?.click()}
                tour='foto'
                className={cn(recorder.recording && 'max-sm:hidden')}
              >
                <ImageIcon />
              </ToolButton>
              {/* Com convidados, o número aparece no botão: as respostas deles ficam no modal */}
              <ToolButton
                label={peopleCount ? `Outras respostas (${peopleCount})` : 'Convidar alguém para responder'}
                pressed={inviting}
                onClick={toggleInvite}
                tour='convidar'
                className={cn('relative', recorder.recording && 'max-sm:hidden')}
              >
                <InviteIcon />
                {peopleCount > 0 && (
                  <span className='bg-moss text-cream absolute -top-0.5 -right-0.5 flex size-4.5 items-center justify-center rounded-full text-[0.625rem] font-semibold tabular-nums'>
                    {peopleCount}
                  </span>
                )}
              </ToolButton>
            </div>
            {dictation.listening && (
              <span role='status' className='text-muted-foreground min-w-0 truncate text-sm max-sm:sr-only'>
                Ouvindo… o texto aparece no fim de cada frase.
              </span>
            )}
            <input
              ref={fileInput}
              type='file'
              accept='image/*'
              onChange={addPhoto}
              className='hidden'
              aria-label='Escolher uma foto'
            />
          </div>
          </div>
        </div>
      </div>

      <Dialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <DialogContent
          showCloseButton={false}
          className='bg-cream flex flex-col gap-6 rounded-2xl p-6 sm:max-w-sm sm:p-8'
        >
          <div className='flex flex-col gap-2'>
            <DialogTitle className={overlayTitleClassName}>
              {confirmRemove?.kind === 'audio' ? 'Remover a gravação?' : 'Remover a foto?'}
            </DialogTitle>
            <DialogDescription className={overlayDescriptionClassName}>
              {confirmRemove?.kind === 'audio'
                ? 'A sua voz sai desta resposta e do livro. Não dá para desfazer.'
                : 'A foto e a legenda saem desta resposta e do livro. Não dá para desfazer.'}
            </DialogDescription>
          </div>
          <div className='flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
            <Button
              type='button'
              variant='ghost'
              size='lg'
              className='hover:bg-sand'
              onClick={() => setRemoveOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type='button'
              variant='destructive'
              size='lg'
              onClick={() => {
                if (confirmRemove?.kind === 'audio') removeAudio()
                if (confirmRemove?.kind === 'photo') removePhoto(confirmRemove.index)
                setRemoveOpen(false)
              }}
            >
              {confirmRemove?.kind === 'audio' ? 'Remover gravação' : 'Remover foto'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {openPhoto && <Lightbox src={openPhoto} alt={question.text} onClose={closePhoto} />}

      <ColaboradoresPergunta
        questionId={questionId}
        questionText={question.text}
        inviting={inviting}
        onInvitingChange={setInviting}
        onPeopleChange={setPeopleCount}
      />

      {/* Barra fixa no rodapé: Anterior e Próxima ficam sempre no mesmo lugar, para passar várias
          perguntas em sequência sem mover o mouse */}
      <nav aria-label='Perguntas' className='bg-background/90 fixed inset-x-0 bottom-0 z-40 backdrop-blur'>
        {/* Os dois botões juntos no centro, a 24px um do outro.
            No celular viram duas setas redondas, sem texto, lado a lado à direita: a esquerda é das ferramentas.
            O texto continua para leitores de tela */}
        <div className={cn(columnClassName, 'flex items-center justify-center py-4 max-sm:justify-end')}>
          <div data-tour='navegar' className='flex items-center justify-center gap-6 rounded-full max-sm:gap-2'>
          {previous && (
            <Button
              render={<Link href={`/app/pergunta/${previous.id}`} />}
              nativeButton={false}
              variant='ghost'
              size='lg'
              className='hover:bg-sand px-4 max-sm:w-12 max-sm:px-0'
            >
              <ArrowLeftIcon />
              <span className='max-sm:sr-only'>Anterior</span>
              <span className='flex gap-1 pointer-coarse:hidden max-sm:hidden'>
                <Kbd>⇧</Kbd>
                <Kbd>{modifier}</Kbd>
                <Kbd>↵</Kbd>
              </span>
            </Button>
          )}
          {next ? (
            <Button
              render={<Link href={`/app/pergunta/${next.id}`} />}
              nativeButton={false}
              variant='honey'
              size='lg'
              className='max-sm:w-12 max-sm:px-0'
            >
              <span className='flex gap-1 pointer-coarse:hidden max-sm:hidden'>
                <Kbd>{modifier}</Kbd>
                <Kbd>↵</Kbd>
              </span>
              <span className='max-sm:sr-only'>
                {nextChapter ? `Próximo capítulo: ${nextChapter.title}` : 'Próxima'}
              </span>
              <ArrowRightIcon />
            </Button>
          ) : (
            <Button
              render={<Link href='/app' />}
              nativeButton={false}
              variant='honey'
              size='lg'
              className='max-sm:w-12 max-sm:px-0'
            >
              <span className='max-sm:sr-only'>Voltar aos capítulos</span>
              <ArrowRightIcon className='sm:hidden' />
            </Button>
          )}
          </div>
        </div>
      </nav>

      {touring && <TourPergunta steps={tourSteps} onClose={closeTour} />}
    </div>
  )
}

export default Pergunta
