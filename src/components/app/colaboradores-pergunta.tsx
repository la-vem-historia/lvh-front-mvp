'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'

import { LinkIcon, MailIcon, MessageCircleIcon, SendIcon, Share2Icon, UserMinusIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { toast } from '@/components/ui/toast'
import { useUser } from '@/components/app/session'
import { overlayDescriptionClassName, overlayTitleClassName, textLinkClassName } from '@/components/app/page-heading'

import {
  getCollaborators,
  getContributions,
  inviteCollaborator,
  removeCollaboratorFromQuestion
} from '@/lib/lvh/api'
import type { Collaborator, Contribution } from '@/lib/lvh/types'
import { cn } from '@/lib/utils'
import { writesAsWoman } from '@/lib/lvh/perguntas'
import { medir } from '@/lib/medir'

export const collaboratorLink = (collaborator: Collaborator) =>
  `${window.location.origin}/colaborar/${collaborator.token}`

const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())

const defaultMessage = (guest: string, owner: string, question: string) =>
  `Oi, ${guest.trim() || '[nome]'}! Estou escrevendo um livro de histórias da família no Lá Vem História e queria muito a sua resposta para esta pergunta: “${question}”

É só abrir o link e responder do seu jeito, sem pressa. Você não vê a minha resposta.

Um abraço,
${owner}`

// Badge claro com a situação de cada pessoa
const statusClassName = {
  'Sem acesso a esta pergunta': 'bg-stone text-muted-foreground',
  'Aguardando resposta': 'bg-sand text-foreground',
  'Já respondeu': 'bg-olive/20 text-foreground'
} as const

const iconButtonClassName =
  'text-muted-foreground hover:bg-sand hover:text-foreground flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors [&_svg]:size-4'

type ColaboradoresPerguntaProps = {
  questionId: number
  questionText: string
  // O convite abre num modal pelo botão de convidar, na barra de ferramentas da pergunta
  inviting: boolean
  onInvitingChange: (inviting: boolean) => void
  // Quantas pessoas têm algo nesta pergunta, para o botão de convidar mostrar
  onPeopleChange?: (count: number) => void
}

// Modal de outras respostas: quem foi convidado para esta pergunta, as respostas para aprovar e o convite.
// Fica tudo no modal para a tela de escrever não precisar rolar
const ColaboradoresPergunta = ({
  questionId,
  questionText,
  inviting,
  onInvitingChange: setInviting,
  onPeopleChange
}: ColaboradoresPerguntaProps) => {
  const user = useUser()
  // Exemplo do "quem é" com o nome de quem escreve: "mãe do Moreno"
  const authorOf = `${writesAsWoman(user.profile) ? 'da' : 'do'} ${(user.bookName?.trim() || user.name).split(' ')[0]}`
  const [collaborators, setCollaborators] = useState<Collaborator[]>([])
  const [contributions, setContributions] = useState<Contribution[]>([])
  const [loaded, setLoaded] = useState(false)
  const [visibleLink, setVisibleLink] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guestName, setGuestName] = useState('')
  const [guestEmail, setGuestEmail] = useState('')
  const [guestRelation, setGuestRelation] = useState('')
  // null: segue a mensagem padrão, que acompanha o nome digitado
  const [customMessage, setCustomMessage] = useState<string | null>(null)
  const message = customMessage ?? defaultMessage(guestName, user.name, questionText)
  // Os erros dos campos só aparecem depois da primeira tentativa de enviar
  const [showErrors, setShowErrors] = useState(false)

  const fieldErrors = {
    nome: guestName.trim() ? null : 'Escreva o nome da pessoa.',
    email: !guestEmail.trim()
      ? 'Escreva o e-mail da pessoa.'
      : isValidEmail(guestEmail)
        ? null
        : 'Confira o e-mail: parece que falta alguma parte.',
    mensagem: message.trim() ? null : 'Escreva a mensagem do convite.'
  }

  const load = useCallback(
    () =>
      Promise.all([getCollaborators(), getContributions(questionId)]).then(([nextCollaborators, nextContributions]) => {
        setCollaborators(nextCollaborators)
        setContributions(nextContributions)
        setLoaded(true)
      }),
    [questionId]
  )

  useEffect(() => {
    load()
  }, [load])

  const invited = collaborators.filter(collaborator => collaborator.questionIds.includes(questionId))
  const others = collaborators.filter(collaborator => !collaborator.questionIds.includes(questionId))
  // Quem perdeu o acesso mas deixou resposta continua aparecendo, até você apagar
  const formerIds = contributions
    .map(item => item.collaboratorId)
    .filter(id => !invited.some(collaborator => collaborator.id === id))
  const people = [...invited, ...collaborators.filter(collaborator => formerIds.includes(collaborator.id))]

  useEffect(() => {
    if (loaded) onPeopleChange?.(people.length)
  }, [loaded, people.length, onPeopleChange])

  const copy = async (collaborator: Collaborator) => {
    try {
      await navigator.clipboard.writeText(collaboratorLink(collaborator))

      return true
    } catch {
      setVisibleLink(collaborator.id)

      return false
    }
  }

  // O mesmo texto do convite, com o link no fim, para mandar por outro caminho
  const inviteText = (collaborator: Collaborator) =>
    `${collaborator.message ?? defaultMessage(collaborator.name, user.name, questionText)}\n\n${collaboratorLink(collaborator)}`

  const copyFromMenu = async (collaborator: Collaborator) => {
    if (await copy(collaborator)) {
      toast({ title: 'Link copiado', description: `Agora é só mandar para ${collaborator.name}.` })
    }
  }

  const sendByEmail = (collaborator: Collaborator) => {
    const subject = encodeURIComponent(`${user.name} quer a sua resposta para uma pergunta`)
    const body = encodeURIComponent(inviteText(collaborator))

    window.location.href = `mailto:${collaborator.email}?subject=${subject}&body=${body}`
  }

  const sendByWhatsApp = (collaborator: Collaborator) =>
    window.open(`https://wa.me/?text=${encodeURIComponent(inviteText(collaborator))}`, '_blank', 'noopener')

  // Folha de compartilhar do sistema (celular e alguns navegadores): outros apps de mensagem
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const shareNative = (collaborator: Collaborator) =>
    navigator.share({ text: inviteText(collaborator) }).catch(() => {
      // Fechou a folha sem escolher: nada a fazer
    })

  const closeInvite = () => {
    setInviting(false)
    setGuestName('')
    setGuestEmail('')
    setGuestRelation('')
    setCustomMessage(null)
    setError(null)
    setShowErrors(false)
  }

  const invite = async () => {
    try {
      const collaborator = await inviteCollaborator({
        name: guestName,
        email: guestEmail,
        relation: guestRelation,
        questionId,
        message
      })

      medir('convidar_colaborador', { canal: 'email' })

      // O modal continua aberto: a pessoa aparece na lista e o formulário fica pronto para mais um convite
      await load()
      setGuestName('')
      setGuestEmail('')
      setGuestRelation('')
      setCustomMessage(null)
      setError(null)
      setShowErrors(false)
      // A mudança no modal é discreta: o toast confirma que o convite saiu.
      // Se o link não foi copiado, ele aparece no card da pessoa para copiar à mão
      const copied = await copy(collaborator)
      const copiedNote = copied ? ' O link também foi copiado.' : ''

      toast({
        title: `Convite enviado para ${collaborator.name}`,
        description: `${collaborator.name} vai receber um e-mail com o link para responder.${copiedNote}`
      })
    } catch (reason) {
      setError((reason as Error).message)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    // Falta algo: marca os campos e leva o cursor ao primeiro que precisa de atenção
    const firstInvalid = (Object.keys(fieldErrors) as (keyof typeof fieldErrors)[]).find(field => fieldErrors[field])

    if (firstInvalid) {
      setShowErrors(true)
      document.getElementById(`colaborador-${firstInvalid}-${questionId}`)?.focus()

      return
    }

    invite()
  }

  // Ações que apagam pedem um segundo clique para confirmar
  const confirmThen = (key: string, action: () => Promise<void>) => {
    if (confirming !== key) return setConfirming(key)
    setConfirming(null)
    action().then(load)
  }

  if (!loaded) return null

  return (
    <>
      <Dialog open={inviting} onOpenChange={open => !open && closeInvite()}>
        {/* Título e botões ficam parados; só o meio rola, com uma barra fina que não encosta nos cantos */}
        <DialogContent className='bg-cream flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-xl'>
          <div className='flex flex-col gap-2 px-6 pt-6 pr-14 pb-2 sm:px-8 sm:pt-8 sm:pr-14'>
            <DialogTitle className={overlayTitleClassName}>
              {people.length > 0 ? 'Outras respostas' : 'Convidar para responder'}
            </DialogTitle>
            <DialogDescription className={overlayDescriptionClassName}>
              Convide alguém para responder essa pergunta. A pessoa responde pelo próprio link e nunca vê a sua
              resposta.
            </DialogDescription>
          </div>

          <div className='flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-4 [scrollbar-color:var(--color-stone)_transparent] [scrollbar-width:thin] sm:px-8'>
            {people.length > 0 && (
              <ul className='flex flex-col gap-4'>
                {people.map(collaborator => {
                  const contribution = contributions.find(item => item.collaboratorId === collaborator.id)
                  const hasAccess = collaborator.questionIds.includes(questionId)
                  const hasText = Boolean(contribution?.text.trim())
                  // Só a situação: a resposta em si se lê e se aprova na tela da pergunta, abaixo da sua
                  const status = !hasAccess
                    ? 'Sem acesso a esta pergunta'
                    : hasText && !contribution?.revisionRequest
                      ? 'Já respondeu'
                      : 'Aguardando resposta'
                  // Quem já respondeu fica só com a tag: reenviar e remover não fazem mais sentido aqui,
                  // e a resposta se lê, aprova ou apaga na aba da pessoa, no cartão da pergunta
                  const answered = status === 'Já respondeu'

                  return (
                    <li
                      key={collaborator.id}
                      className={cn(
                        'border-border flex flex-col gap-3 rounded-2xl border py-2 pl-5 [&>*:not(:first-child)]:mr-3 [&>*:not(:first-child):last-child]:mb-3',
                        answered ? 'pr-4' : 'pr-2'
                      )}
                    >
                      {/* Uma linha: nome, situação e as ações em ícones. No celular, a situação desce para baixo do nome */}
                      <div className='flex min-h-9 items-center gap-2'>
                        <div className='flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2'>
                          <span className='max-w-full truncate sm:flex-1'>
                            <span className='font-medium'>{collaborator.name}</span>
                            {collaborator.relation && (
                              <span className='text-muted-foreground'> · {collaborator.relation}</span>
                            )}
                          </span>
                          <span
                            className={cn(
                              'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
                              statusClassName[status]
                            )}
                          >
                            {status}
                          </span>
                        </div>

                        {hasAccess && !answered && (
                          <DropdownMenu>
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <DropdownMenuTrigger
                                    aria-label={`Enviar o convite para ${collaborator.name}`}
                                    className={cn(iconButtonClassName, 'data-popup-open:bg-sand')}
                                  />
                                }
                              >
                                <SendIcon strokeWidth={1.75} />
                              </TooltipTrigger>
                              <TooltipContent>Enviar convite</TooltipContent>
                            </Tooltip>
                            <DropdownMenuContent align='end' className='w-auto min-w-48'>
                              <DropdownMenuItem onClick={() => copyFromMenu(collaborator)}>
                                <LinkIcon />
                                Copiar link
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => sendByEmail(collaborator)}>
                                <MailIcon />
                                Enviar por e-mail
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => sendByWhatsApp(collaborator)}>
                                <MessageCircleIcon />
                                Enviar pelo WhatsApp
                              </DropdownMenuItem>
                              {canShare && (
                                <DropdownMenuItem onClick={() => shareNative(collaborator)}>
                                  <Share2Icon />
                                  Mais opções
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}

                        {/* Remover pede um segundo clique: o ícone vira um botão escrito */}
                        {hasAccess &&
                          !answered &&
                          (confirming === `remover-${collaborator.id}` ? (
                            <button
                              type='button'
                              onClick={() =>
                                confirmThen(`remover-${collaborator.id}`, () =>
                                  removeCollaboratorFromQuestion(collaborator.id, questionId)
                                )
                              }
                              className='bg-destructive/10 text-destructive h-9 shrink-0 cursor-pointer rounded-full px-3 text-xs font-medium'
                            >
                              Remover
                            </button>
                          ) : (
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <button
                                    type='button'
                                    aria-label={`Remover ${collaborator.name} desta pergunta`}
                                    onClick={() =>
                                      confirmThen(`remover-${collaborator.id}`, () =>
                                        removeCollaboratorFromQuestion(collaborator.id, questionId)
                                      )
                                    }
                                    className={cn(iconButtonClassName, 'hover:text-destructive')}
                                  />
                                }
                              >
                                <UserMinusIcon strokeWidth={1.75} />
                              </TooltipTrigger>
                              <TooltipContent>Remover desta pergunta</TooltipContent>
                            </Tooltip>
                          ))}
                      </div>

                      {visibleLink === collaborator.id && (
                        <input
                          readOnly
                          value={collaboratorLink(collaborator)}
                          aria-label={`Link de ${collaborator.name}`}
                          onFocus={event => event.currentTarget.select()}
                          className='border-border bg-sand h-9 w-full rounded-full border px-4 text-xs'
                        />
                      )}
                    </li>
                  )
                })}
              </ul>
            )}

            {people.length > 0 && (
              <h3 className='border-border border-t pt-6 text-base font-medium'>Convidar mais alguém</h3>
            )}
            {others.length > 0 && (
              <div className='flex flex-col gap-2'>
                <span className='text-sm font-medium'>Quem já colabora com você</span>
                <div className='flex flex-wrap gap-2'>
                  {others.map(collaborator => (
                    <button
                      key={collaborator.id}
                      type='button'
                      onClick={() => {
                        setGuestName(collaborator.name)
                        setGuestEmail(collaborator.email)
                        setGuestRelation(collaborator.relation ?? '')
                      }}
                      className='border-border hover:border-foreground/40 cursor-pointer rounded-full border px-4 py-2 text-sm transition-colors'
                    >
                      + {collaborator.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form id={`convite-${questionId}`} onSubmit={handleSubmit} noValidate className='flex flex-col gap-4'>
              {others.length > 0 && <span className='text-sm font-medium'>Ou convide uma pessoa nova</span>}
              <div className='grid gap-4 sm:grid-cols-2'>
                <div className='flex flex-col gap-2'>
                  <Label htmlFor={`colaborador-nome-${questionId}`}>Nome</Label>
                  <Input
                    id={`colaborador-nome-${questionId}`}
                    value={guestName}
                    onChange={event => setGuestName(event.target.value)}
                    required
                    aria-invalid={showErrors && !!fieldErrors.nome}
                    aria-describedby={showErrors && fieldErrors.nome ? `colaborador-nome-erro-${questionId}` : undefined}
                  />
                  {showErrors && fieldErrors.nome && (
                    <p id={`colaborador-nome-erro-${questionId}`} className='text-destructive text-sm'>
                      {fieldErrors.nome}
                    </p>
                  )}
                </div>
                {/* Quem é: opcional, mas recomendado. No livro, a resposta aparece como "Resposta de Bia, mãe do Moreno" */}
                <div className='flex flex-col gap-2'>
                  <Label htmlFor={`colaborador-quem-${questionId}`}>
                    Quem é <span className='text-muted-foreground font-normal'>(recomendado)</span>
                  </Label>
                  <Input
                    id={`colaborador-quem-${questionId}`}
                    value={guestRelation}
                    onChange={event => setGuestRelation(event.target.value)}
                    placeholder={`Ex.: mãe ${authorOf}`}
                    maxLength={60}
                    aria-describedby={`colaborador-quem-dica-${questionId}`}
                  />
                  <p id={`colaborador-quem-dica-${questionId}`} className='text-muted-foreground text-sm'>
                    Aparece no livro junto com o nome, como “Maria, mãe {authorOf}”.
                  </p>
                </div>
                <div className='flex flex-col gap-2 sm:col-span-2'>
                  <Label htmlFor={`colaborador-email-${questionId}`}>E-mail</Label>
                  <Input
                    id={`colaborador-email-${questionId}`}
                    type='email'
                    value={guestEmail}
                    onChange={event => setGuestEmail(event.target.value)}
                    required
                    aria-invalid={showErrors && !!fieldErrors.email}
                    aria-describedby={showErrors && fieldErrors.email ? `colaborador-email-erro-${questionId}` : undefined}
                  />
                  {showErrors && fieldErrors.email && (
                    <p id={`colaborador-email-erro-${questionId}`} className='text-destructive text-sm'>
                      {fieldErrors.email}
                    </p>
                  )}
                </div>
              </div>
              <div className='flex flex-col gap-2'>
                <div className='flex items-baseline justify-between gap-4'>
                  <Label htmlFor={`colaborador-mensagem-${questionId}`}>Mensagem</Label>
                  {customMessage !== null && (
                    <button
                      type='button'
                      onClick={() => setCustomMessage(null)}
                      className={textLinkClassName}
                    >
                      Voltar à mensagem padrão
                    </button>
                  )}
                </div>
                <Textarea
                  id={`colaborador-mensagem-${questionId}`}
                  value={message}
                  onChange={event => setCustomMessage(event.target.value)}
                  required
                  aria-invalid={showErrors && !!fieldErrors.mensagem}
                  aria-describedby={showErrors && fieldErrors.mensagem ? `colaborador-mensagem-erro-${questionId}` : undefined}
                  className='field-sizing-content min-h-40'
                />
                {showErrors && fieldErrors.mensagem && (
                  <p id={`colaborador-mensagem-erro-${questionId}`} className='text-destructive text-sm'>
                    {fieldErrors.mensagem}
                  </p>
                )}
              </div>
              {error && <p className='text-destructive text-sm'>{error}</p>}
            </form>
            {/* Convite simulado: o e-mail não é enviado e o link só abre neste navegador */}
            <p className='text-muted-foreground text-xs'>
              Protótipo: nenhum e-mail é enviado, e o link só abre neste navegador.
            </p>
          </div>

          <div className='border-border/60 flex items-center gap-4 border-t px-6 py-4 sm:px-8'>
            <Button
              type='submit'
              form={`convite-${questionId}`}
              variant='honey'
              size='md'
            >
              Enviar convite
            </Button>
            <button
              type='button'
              onClick={closeInvite}
              className={textLinkClassName}
            >
              {people.length > 0 ? 'Fechar' : 'Cancelar'}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

export default ColaboradoresPergunta
