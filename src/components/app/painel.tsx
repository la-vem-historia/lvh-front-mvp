'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import Link from 'next/link'
import { BookmarkIcon, ChevronDownIcon, CircleCheckIcon, ImageIcon, MicIcon, UserPlusIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { toast } from '@/components/ui/toast'
import PageHeading from '@/components/app/page-heading'
import Dicas from '@/components/app/dicas'
import RespostasNovas from '@/components/app/respostas-novas'
import { useUser } from '@/components/app/session'
import { LivroAbertoIcon } from '@/components/app/livro-aberto-icon'

import { getAnswers, getBookmarks, getChapters, getCollaborators, isAnswered, setBookmark } from '@/lib/lvh/api'
import { getSaudacao, type Saudacao } from '@/lib/lvh/saudacao'
import type { Answer, Chapter, Question } from '@/lib/lvh/types'
import { cn } from '@/lib/utils'
import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'

const Painel = () => {
  const user = useUser()
  const [chapters, setChapters] = useState<Chapter[] | null>(null)
  const [answers, setAnswers] = useState<Record<number, Answer>>({})
  const [hideAnswered, setHideAnswered] = useState(false)
  // No celular, a lista abre com todos os capítulos fechados: o primeiro toque escolhe o capítulo
  const [celular, setCelular] = useState(false)
  // Aba da lista: todos os capítulos ou só as perguntas marcadas (bookmarks), agrupadas por capítulo
  const [tab, setTab] = useState<'capitulos' | 'bookmarks'>('capitulos')
  // Traço da aba ativa: um só, que desliza de uma aba para a outra. Começa sem transição, para não entrar
  // deslizando quando a página abre
  const tabRefs = useRef<Partial<Record<'capitulos' | 'bookmarks', HTMLElement | null>>>({})
  const [indicator, setIndicator] = useState({ left: 0, width: 0, animate: false })
  // Perguntas com convidado, para o ícone de convite na lista
  const [invitedQuestions, setInvitedQuestions] = useState<Set<number>>(new Set())
  const [bookmarks, setBookmarks] = useState<number[]>([])
  const [saudacao, setSaudacao] = useState<Saudacao | null>(null)

  useEffect(() => {
    Promise.all([getChapters(user), getAnswers(), getCollaborators(), getBookmarks()]).then(
      ([nextChapters, nextAnswers, collaborators, nextBookmarks]) => {
        // Lido junto com os dados: os capítulos só montam depois, já com o estado inicial certo
        setCelular(window.matchMedia('(width < 48rem)').matches)
        setChapters(nextChapters)
        setAnswers(nextAnswers)
        setBookmarks(nextBookmarks)
        setInvitedQuestions(new Set(collaborators.flatMap(collaborator => collaborator.questionIds)))
        // Sorteada uma vez, quando os dados chegam, para não trocar a cada nova renderização
        const answeredCount = nextChapters
          .flatMap(chapter => chapter.questions)
          .filter(question => isAnswered(nextAnswers[question.id])).length

        setSaudacao(getSaudacao(user.name, answeredCount))
      }
    )
  }, [user])

  // Mede a aba ativa (na cópia invisível, já no tamanho final) a cada troca, quando a contagem de marcadas muda
  // e quando a janela muda de tamanho. Na primeira medida o traço só aparece; nas seguintes, desliza
  useLayoutEffect(() => {
    const measure = () => {
      const button = tabRefs.current[tab]

      if (!button) return
      setIndicator(current => ({
        left: button.offsetLeft,
        width: button.offsetWidth,
        animate: current.width > 0
      }))
    }

    measure()
    window.addEventListener('resize', measure)

    return () => window.removeEventListener('resize', measure)
  }, [tab, chapters, saudacao, bookmarks.length])

  if (!chapters || !saudacao) return null

  const questions = chapters.flatMap(chapter => chapter.questions)
  const answered = questions.filter(question => isAnswered(answers[question.id])).length
  const progress = Math.round((answered / questions.length) * 100)
  const next = questions.find(question => !isAnswered(answers[question.id]))
  // Marcadas para depois, com o capítulo de cada uma; some quem saiu do roteiro ao trocar de perfil
  const marked = bookmarks.flatMap(id => {
    const chapter = chapters.find(item => item.questions.some(question => question.id === id))
    const question = chapter?.questions.find(item => item.id === id)

    return chapter && question ? [{ chapter, question }] : []
  })
  // Quem ainda não respondeu nada vê todos os capítulos fechados; depois, abre o capítulo em andamento
  const openChapter = answered
    ? chapters.find(chapter => chapter.questions.some(question => !isAnswered(answers[question.id])))?.id
    : undefined

  // Marca ou desmarca direto da lista. Desmarcar avisa com "Desfazer", porque na aba Bookmarks a pergunta some
  const toggleBookmark = (question: Question) => {
    const isMarked = bookmarks.includes(question.id)

    setBookmark(question.id, !isMarked).then(setBookmarks)

    if (isMarked) {
      toast({
        title: 'Pergunta removida dos bookmarks',
        action: { label: 'Desfazer', onClick: () => setBookmark(question.id, true).then(setBookmarks) }
      })
    } else {
      toast({ title: 'Pergunta adicionada aos bookmarks' })
    }
  }

  // Linha de pergunta, igual nas duas abas. A linha inteira leva à pergunta; o marcador é um botão à parte,
  // por cima dela: sempre à vista quando a pergunta está marcada, e só no hover (ou no foco) quando não está
  const renderQuestion = (question: Question) => {
    const answer = answers[question.id]
    const isDone = isAnswered(answer)
    const isMarked = bookmarks.includes(question.id)
    // O que já foi usado nesta pergunta: foto, voz ou convite
    const extras = [
      answer?.photos.length ? { label: 'Com foto', Icon: ImageIcon } : null,
      answer?.audio ? { label: 'Com gravação de voz', Icon: MicIcon } : null,
      invitedQuestions.has(question.id) ? { label: 'Com convidado', Icon: UserPlusIcon } : null
    ].filter(item => item !== null) as { label: string; Icon: typeof ImageIcon }[]

    return (
      <li key={question.id} className='border-border border-t first:border-t-0'>
        <div className='group hover:bg-sand relative flex items-baseline justify-between gap-6 rounded-xl py-3 transition-colors max-md:gap-5 max-md:px-3 sm:px-3'>
          <Link
            href={`/app/pergunta/${question.id}`}
            className={cn(
              'text-base outline-none after:absolute after:inset-0 after:rounded-xl',
              'focus-visible:after:ring-foreground/30 focus-visible:after:ring-2',
              isDone && 'text-muted-foreground'
            )}
          >
            {question.text}
          </Link>
          <span className='text-muted-foreground flex shrink-0 items-center gap-2 text-xs'>
            <span className='mr-1 flex items-center gap-1.5'>
              <button
                type='button'
                onClick={() => toggleBookmark(question)}
                aria-label={isMarked ? 'Tirar dos bookmarks' : 'Adicionar aos bookmarks'}
                aria-pressed={isMarked}
                className={cn(
                  'relative z-10 -m-1 flex cursor-pointer rounded-md p-1 transition-opacity',
                  alvoDeToqueClassName,
                  'focus-visible:ring-foreground/30 outline-none focus-visible:ring-2',
                  isMarked
                    ? 'text-poppy'
                    : 'hover:text-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-md:opacity-60'
                )}
              >
                <BookmarkIcon className={cn('size-3.5', isMarked && 'fill-poppy')} strokeWidth={1.75} />
              </button>
              {extras.map(({ label, Icon }) => (
                <span key={label} title={label} className='flex'>
                  <Icon aria-label={label} className='size-3.5' strokeWidth={1.75} />
                </span>
              ))}
            </span>
            <span className='max-md:sr-only'>{isDone ? 'Respondida' : 'Responder'}</span>
            {/* Check sólido: círculo preenchido com o traço na cor do fundo */}
            <CircleCheckIcon
              aria-hidden='true'
              className={cn('fill-foreground text-background size-4', !isDone && 'invisible max-md:hidden')}
            />
          </span>
        </div>
      </li>
    )
  }

  // As duas abas da lista. A ativa fica maior (texto, ícone e contagem) e a outra recua, para se distinguirem bem
  const tabItems = [
    { id: 'capitulos', label: 'Capítulos', count: 0 },
    { id: 'bookmarks', label: 'Bookmarks', count: marked.length }
  ] as const

  // Altura fixa, a da aba ativa: as duas mudam de tamanho na troca, e sem isso a lista abaixo sobe e desce junto.
  // O conteúdo se apoia no pé da aba, para a menor ficar na mesma linha de base da maior
  const tabClassName = (selected: boolean) =>
    cn(
      'font-heading flex h-10 items-end pb-3 max-md:flex-1 max-md:justify-center max-md:pb-1.5 sm:h-11',
      selected ? 'text-foreground text-xl font-semibold sm:text-2xl' : 'text-muted-foreground text-lg sm:text-xl'
    )

  // Ícone, nome e contagem de uma aba. Na aba de verdade (animate) os tamanhos deslizam de um para o outro
  const renderTabContent = (item: (typeof tabItems)[number], selected: boolean, animate: boolean) => {
    const motion = animate && 'transition-all duration-300 ease-out motion-reduce:transition-none'
    const iconSize = selected ? 'size-5 sm:size-6' : 'size-4 sm:size-5'

    return (
      <span className={cn('flex items-center', selected ? 'gap-2' : 'gap-1.5', motion)}>
        {/* Ícone: preenchido quando a aba está ativa, só o contorno quando não está */}
        {item.id === 'capitulos' ? (
          <LivroAbertoIcon solid={selected} className={cn('shrink-0', iconSize, motion)} />
        ) : (
          <BookmarkIcon
            aria-hidden='true'
            strokeWidth={1.5}
            className={cn('shrink-0', iconSize, selected && 'fill-poppy text-poppy', motion)}
          />
        )}
        {/* Uma cópia invisível em negrito reserva a largura: o peso da letra muda de uma vez, sem empurrar nada */}
        <span className='grid'>
          <span className='col-start-1 row-start-1'>{item.label}</span>
          <span aria-hidden='true' className='invisible col-start-1 row-start-1 font-semibold'>
            {item.label}
          </span>
        </span>
        {item.count > 0 && (
          <span
            className={cn(
              'bg-moss text-background flex items-center justify-center rounded-full font-sans font-medium tabular-nums',
              selected ? 'h-5 min-w-5 px-1.5 text-xs' : 'h-4 min-w-4 px-1 text-[0.625rem]',
              motion
            )}
          >
            {item.count}
          </span>
        )}
      </span>
    )
  }

  return (
    <div className='mx-auto flex w-full max-w-7xl flex-col gap-16 px-4 pt-16 pb-16 max-md:gap-12 max-md:pt-8 max-md:pb-8 sm:px-6 lg:px-16 lg:pb-24'>
      <div className='grid gap-10 max-md:gap-6 lg:grid-cols-12 lg:gap-8'>
        <PageHeading
          title={saudacao.title}
          className='max-md:gap-1 max-md:[&>h1]:text-[1.75rem] max-md:[&>h1]:leading-[2.2rem] lg:col-span-6'
        >
          {saudacao.line}
        </PageHeading>

        {/* No computador, tudo encostado à direita, alinhado com o resto da página */}
        <div className='flex flex-col justify-end gap-6 lg:col-span-5 lg:col-start-8 lg:items-end'>
          <div className='flex w-full max-w-sm flex-col gap-3'>
            <div className='flex items-baseline justify-between text-sm'>
              <span>
                <strong className='font-bold'>{answered}</strong> de {questions.length} perguntas respondidas
              </span>
              <span className='text-muted-foreground'>{progress}%</span>
            </div>
            <div
              role='progressbar'
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label='Progresso da sua história'
              // Trilho em oliva bem claro, com contorno; o que já foi feito vai no oliva da etiqueta do perfil
              className='border-olive/35 bg-olive/15 h-2.5 w-full overflow-hidden rounded-full border'
            >
              <div className='bg-olive h-full rounded-full transition-all' style={{ width: `${progress}%` }} />
            </div>
          </div>
          {next && (
            <Button
              render={<Link href={`/app/pergunta/${next.id}`} />}
              nativeButton={false}
              variant='honey'
              size='cta'
              className='w-fit max-md:self-center'
            >
              {answered ? 'Continuar de onde parei' : 'Responder a primeira pergunta'}
            </Button>
          )}
        </div>
      </div>

      {/* Respostas de convidados esperando você: vêm antes das dicas, porque pedem uma decisão */}
      <RespostasNovas questions={questions} />

      <Dicas answers={answers} nextQuestionId={next?.id} />

      {/* Lista em duas abas: Capítulos (todos) e Bookmarks (só as marcadas, agrupadas pelo capítulo de origem).
          O filtro de respondidas vale para as duas */}
      <section className='flex flex-col'>
        {/* Barra das abas: uma linha escura abre a lista, e a aba ativa se apoia nela com um traço mais grosso.
            Entre os capítulos, a linha é clara, igual à das perguntas */}
        <div className='border-foreground flex flex-wrap items-end justify-between gap-x-8 gap-y-2 border-b max-md:gap-y-0 max-md:border-b-0 max-md:pt-3.5'>
          <div role='tablist' aria-label='Lista de perguntas' className='relative flex items-end gap-8 max-md:w-full max-md:gap-0'>
            {tabItems.map(item => {
              const selected = tab === item.id

              return (
                <button
                  key={item.id}
                  type='button'
                  role='tab'
                  aria-selected={selected}
                  onClick={() => setTab(item.id)}
                  className={cn(
                    tabClassName(selected),
                    'cursor-pointer transition-[color,font-size] duration-300 ease-out motion-reduce:transition-none',
                    alvoDeToqueClassName,
                    !selected && 'hover:text-foreground'
                  )}
                >
                  {renderTabContent(item, selected, true)}
                </button>
              )
            })}
            {/* Cópia invisível das abas já no tamanho final, sem animação: a barrinha mede o destino aqui e
                desliza até ele junto com a aba, em vez de seguir o tamanho que a aba tem no meio da animação */}
            <div
              aria-hidden='true'
              className='pointer-events-none invisible absolute bottom-0 left-0 flex items-end gap-8 max-md:right-0 max-md:gap-0'
            >
              {tabItems.map(item => (
                <span
                  key={item.id}
                  ref={element => {
                    tabRefs.current[item.id] = element
                  }}
                  className={tabClassName(tab === item.id)}
                >
                  {renderTabContent(item, tab === item.id, false)}
                </span>
              ))}
            </div>
            {/* No celular, um trilho claro sob as duas abas, e o traço escuro marca a metade ativa */}
            <span aria-hidden='true' className='bg-stone pointer-events-none absolute inset-x-0 -bottom-px h-0.5 md:hidden' />
            <span
              aria-hidden='true'
              className={cn(
                'bg-foreground pointer-events-none absolute -bottom-px h-0.5',
                indicator.animate && 'transition-[left,width] duration-300 ease-out motion-reduce:transition-none'
              )}
              style={{ left: indicator.left, width: indicator.width }}
            />
          </div>
          {/* No celular o filtro não aparece: a lista fica só com as abas */}
          <label className={cn('text-muted-foreground flex cursor-pointer items-center gap-2 pb-4 text-sm max-md:hidden', alvoDeToqueClassName)}>
            <input
              type='checkbox'
              checked={hideAnswered}
              onChange={event => setHideAnswered(event.target.checked)}
              className='accent-foreground size-4'
            />
            Ocultar respondidas
          </label>
        </div>

        {/* Os capítulos ficam num bloco próprio, para o primeiro não ganhar a linha de cima logo abaixo das abas */}
        <div className='flex flex-col'>
          {tab === 'capitulos' &&
            chapters.map((chapter, index) => {
              const done = chapter.questions.filter(question => isAnswered(answers[question.id])).length
              const visible = chapter.questions.filter(question => !hideAnswered || !isAnswered(answers[question.id]))

              return (
                <Collapsible
                  key={chapter.id}
                  defaultOpen={!celular && chapter.id === openChapter}
                  className='border-border border-t first:border-t-0'
                >
                  <CollapsibleTrigger className='group hover:bg-sand grid w-full cursor-pointer rounded-xl grid-cols-[2.5rem_1fr_auto_1rem] items-center gap-4 px-3 py-5 max-md:px-0 text-left transition-colors sm:grid-cols-[4rem_1fr_auto_1rem]'>
                    <span className='text-clay text-sm font-bold'>{String(index + 1).padStart(2, '0')}</span>
                    <span className='font-heading text-xl sm:text-2xl'>{chapter.title}</span>
                    <span className='text-muted-foreground text-sm tabular-nums'>
                      <strong className='text-foreground font-bold'>{done}</strong>/{chapter.questions.length}
                    </span>
                    <ChevronDownIcon className='size-4 transition-transform group-data-[panel-open]:rotate-180' />
                  </CollapsibleTrigger>

                  <CollapsibleContent>
                    <ol className='flex flex-col pb-6 sm:pl-20'>
                      {visible.map(question => renderQuestion(question))}
                      {visible.length === 0 && (
                        <li className='text-muted-foreground py-3 text-sm sm:px-3'>Todas as perguntas respondidas.</li>
                      )}
                    </ol>
                  </CollapsibleContent>
                </Collapsible>
              )
            })}

          {/* Bookmarks: os mesmos capítulos, só com as perguntas marcadas, todos abertos e sem a contagem */}
          {tab === 'bookmarks' &&
            chapters.map((chapter, index) => {
              const visible = marked
                .filter(item => item.chapter.id === chapter.id)
                .map(item => item.question)
                .filter(question => !hideAnswered || !isAnswered(answers[question.id]))

              if (visible.length === 0) return null

              return (
                <Collapsible key={chapter.id} defaultOpen className='border-border border-t first:border-t-0'>
                  <CollapsibleTrigger className='group hover:bg-sand grid w-full cursor-pointer rounded-xl grid-cols-[2.5rem_1fr_1rem] items-center gap-4 px-3 py-5 max-md:px-0 text-left transition-colors sm:grid-cols-[4rem_1fr_1rem]'>
                    <span className='text-clay text-sm font-bold'>{String(index + 1).padStart(2, '0')}</span>
                    <span className='font-heading text-xl sm:text-2xl'>{chapter.title}</span>
                    <ChevronDownIcon className='size-4 transition-transform group-data-[panel-open]:rotate-180' />
                  </CollapsibleTrigger>

                  <CollapsibleContent>
                    <ol className='flex flex-col pb-6 sm:pl-20'>{visible.map(question => renderQuestion(question))}</ol>
                  </CollapsibleContent>
                </Collapsible>
              )
            })}
        </div>

        {/* Sem nenhuma marcada: o estado vazio explica de onde elas vêm */}
        {tab === 'bookmarks' && marked.length === 0 && (
          <div className='flex flex-col items-center gap-3 py-16 text-center'>
            <span className='bg-sand flex size-12 items-center justify-center rounded-full'>
              <BookmarkIcon aria-hidden='true' className='text-muted-foreground size-5' strokeWidth={1.75} />
            </span>
            <p className='font-heading text-xl'>Nenhuma pergunta marcada</p>
            <p className='text-muted-foreground max-w-sm text-sm text-pretty'>
              As perguntas que você marcar no painel de perguntas aparecem aqui.
            </p>
          </div>
        )}

        {/* Tem marcadas, mas o filtro escondeu todas */}
        {tab === 'bookmarks' &&
          marked.length > 0 &&
          hideAnswered &&
          marked.every(item => isAnswered(answers[item.question.id])) && (
            <p className='text-muted-foreground py-6 text-sm'>Todas as perguntas marcadas já foram respondidas.</p>
          )}
      </section>
    </div>
  )
}

export default Painel
