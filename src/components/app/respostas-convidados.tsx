'use client'

import { useCallback, useEffect, useState } from 'react'

import { PencilIcon, RotateCcwIcon, Trash2Icon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { toast } from '@/components/ui/toast'
import { overlayDescriptionClassName, overlayTitleClassName } from '@/components/app/page-heading'

import {
  deleteContribution,
  getCollaborators,
  getContributions,
  requestContributionRevision,
  setContributionApproval,
  updateContributionText
} from '@/lib/lvh/api'
import { formatDay } from '@/lib/lvh/assinatura'
import type { Collaborator, Contribution } from '@/lib/lvh/types'
import { cn } from '@/lib/utils'
import { medir } from '@/lib/medir'

// Link do Início para abrir a pergunta já na aba de quem respondeu
export const RESPOSTAS_CONVIDADOS_ID = 'outras-lembrancas'

export type GuestAnswer = { contribution: Contribution; collaborator: Collaborator }

// Ainda espera você ler e decidir: é a que ganha o selo "nova" na aba
export const isPending = ({ contribution }: GuestAnswer) => !contribution.approved && !contribution.revisionRequest

// Situação de cada resposta, no mesmo badge claro do modal de convite
const statusOf = ({ contribution }: GuestAnswer) =>
  contribution.revisionRequest
    ? { label: 'Pediu para refazer', className: 'bg-stone text-muted-foreground' }
    : contribution.approved
      ? { label: 'No livro', className: 'bg-olive/20 text-foreground' }
      : { label: 'Aguardando aprovação', className: 'bg-honey/50 text-foreground' }

// As respostas de quem você convidou para esta pergunta, com o nome de cada pessoa
export const useGuestAnswers = (
  questionId: number,
  reloadKey: unknown,
  // Chamado a cada carga, com as respostas já prontas
  onLoad?: (items: GuestAnswer[]) => void
) => {
  const [items, setItems] = useState<GuestAnswer[]>([])

  const reload = useCallback(
    () =>
      Promise.all([getContributions(questionId), getCollaborators()]).then(([contributions, collaborators]) => {
        const next = contributions.flatMap(contribution => {
          const collaborator = collaborators.find(item => item.id === contribution.collaboratorId)

          return collaborator && contribution.text.trim() ? [{ contribution, collaborator }] : []
        })

        setItems(next)
        onLoad?.(next)
      }),
    [questionId, onLoad]
  )

  useEffect(() => {
    reload()
  }, [reload, reloadKey])

  return { items, reload }
}

// Abas no topo do cartão: a sua resposta e a de cada pessoa que respondeu
export const AbasDoCartao = ({
  items,
  active,
  onSelect
}: {
  items: GuestAnswer[]
  active: string | null
  onSelect: (id: string | null) => void
}) => {
  const tabClassName = (selected: boolean) =>
    cn(
      '-mb-px flex shrink-0 cursor-pointer items-center gap-2 border-b-2 pb-3 text-sm transition-colors',
      selected
        ? 'border-moss text-foreground font-medium'
        : 'text-muted-foreground hover:text-foreground border-transparent'
    )

  return (
    <div
      role='tablist'
      aria-label='Respostas desta pergunta'
      className='border-foreground/10 scrollbar-none mx-6 flex gap-6 overflow-x-auto border-b pt-5 sm:mx-8 sm:pt-6'
    >
      <button
        type='button'
        role='tab'
        aria-selected={active === null}
        onClick={() => onSelect(null)}
        className={tabClassName(active === null)}
      >
        Sua resposta
      </button>
      {items.map(item => (
        <button
          key={item.contribution.id}
          type='button'
          role='tab'
          aria-selected={active === item.contribution.id}
          onClick={() => onSelect(item.contribution.id)}
          className={tabClassName(active === item.contribution.id)}
        >
          {item.collaborator.name}
          {isPending(item) && (
            <span className='bg-honey/60 text-foreground rounded-full px-1.5 py-px text-[0.6875rem] font-medium'>
              nova
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

const iconButtonClassName =
  'text-muted-foreground hover:bg-sand hover:text-foreground flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors'

// A resposta de um convidado no lugar da sua, dentro do cartão: o texto, a situação e as ações.
// Nada entra no livro sem você incluir
const RespostaConvidado = ({ item, onChange }: { item: GuestAnswer; onChange: () => void }) => {
  const { contribution, collaborator } = item
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(contribution.text)
  const [error, setError] = useState<string | null>(null)
  const [revising, setRevising] = useState(false)
  const [revisionMessage, setRevisionMessage] = useState('')
  const [deleting, setDeleting] = useState(false)
  const status = statusOf(item)

  const approve = () =>
    setContributionApproval(contribution.id, true).then(() => {
      medir('aprovar_contribuicao', { aprovada: 'sim' })
      toast({ title: 'Incluída no livro', description: `A lembrança de ${collaborator.name} entra logo depois da sua.` })
      onChange()
    })

  const save = () => {
    if (!draft.trim()) return setError('Escreva alguma coisa ou apague a resposta.')

    updateContributionText(contribution.id, draft)
      .then(() => {
        setEditing(false)
        setError(null)
        onChange()
      })
      .catch((reason: Error) => setError(reason.message))
  }

  const sendRevision = () => {
    if (!revisionMessage.trim()) return

    requestContributionRevision(contribution.id, revisionMessage).then(() => {
      toast({
        title: `Pedido enviado para ${collaborator.name}`,
        description: `${collaborator.name} vê o seu recado ao abrir o link do convite.`
      })
      setRevising(false)
      onChange()
    })
  }

  const confirmDelete = () =>
    deleteContribution(contribution.id).then(() => {
      setDeleting(false)
      onChange()
    })

  return (
    <>
      <div className='flex flex-wrap items-center gap-x-3 gap-y-1 px-6 pt-4 text-xs sm:px-8'>
        <span className='text-muted-foreground'>Respondeu em {formatDay(contribution.updatedAt)}</span>
        <span className={cn('rounded-full px-2.5 py-0.5 font-medium whitespace-nowrap', status.className)}>
          {status.label}
        </span>
      </div>

      {editing ? (
        <textarea
          value={draft}
          onChange={event => setDraft(event.target.value)}
          aria-label={`Editar a resposta de ${collaborator.name}`}
          autoFocus
          className='bg-background/50 mx-4 mt-3 min-h-0 flex-1 scrollbar-musgo resize-none overflow-y-auto rounded-2xl px-4 py-3 font-(family-name:--font-fell) text-xl leading-relaxed outline-none sm:mx-6 sm:text-2xl'
        />
      ) : (
        <p className='min-h-0 flex-1 scrollbar-musgo overflow-y-auto px-6 pt-4 font-(family-name:--font-fell) text-xl leading-relaxed whitespace-pre-line sm:px-8 sm:text-2xl'>
          {contribution.text}
        </p>
      )}

      {error && <p className='text-destructive px-6 pt-3 text-sm sm:px-8'>{error}</p>}

      {contribution.revisionRequest && !editing && (
        <p className='text-muted-foreground px-6 pt-3 text-sm text-pretty sm:px-8'>
          Você pediu em {formatDay(contribution.revisionRequest.requestedAt)}: “{contribution.revisionRequest.message}”.
          Quando {collaborator.name} mudar a resposta, ela volta para você aprovar.
        </p>
      )}

      {/* Rodapé no lugar das ferramentas: a ação principal à esquerda, como o Ditar na sua resposta */}
      <div className='flex flex-wrap items-center gap-2 p-4 sm:p-5'>
        {editing ? (
          <>
            <Button type='button' variant='default' size='lg' onClick={save}>
              Salvar
            </Button>
            <Button
              type='button'
              variant='ghost'
              size='lg'
              className='hover:bg-sand'
              onClick={() => {
                setDraft(contribution.text)
                setEditing(false)
                setError(null)
              }}
            >
              Cancelar
            </Button>
          </>
        ) : (
          <>
            {!contribution.approved && (
              <Button type='button' variant='honey' size='lg' onClick={approve}>
                Incluir no livro
              </Button>
            )}
            <Button
              type='button'
              variant='ghost'
              size='lg'
              className='hover:bg-sand'
              onClick={() => {
                setDraft(contribution.text)
                setEditing(true)
              }}
            >
              <PencilIcon />
              Editar
            </Button>
            <Button
              type='button'
              variant='ghost'
              size='lg'
              className='hover:bg-sand'
              onClick={() => {
                setRevisionMessage(contribution.revisionRequest?.message ?? '')
                setRevising(true)
              }}
            >
              <RotateCcwIcon />
              Pedir para refazer
            </Button>
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type='button'
                    aria-label={`Apagar a resposta de ${collaborator.name}`}
                    onClick={() => setDeleting(true)}
                    className={cn(iconButtonClassName, 'hover:text-destructive ml-auto')}
                  />
                }
              >
                <Trash2Icon className='size-4' />
              </TooltipTrigger>
              <TooltipContent side='top' sideOffset={6} className='rounded-lg px-3 py-2 text-sm'>
                Apagar resposta
              </TooltipContent>
            </Tooltip>
          </>
        )}
      </div>

      <Dialog open={revising} onOpenChange={setRevising}>
        <DialogContent className='bg-cream flex flex-col gap-6 rounded-2xl p-6 sm:max-w-md sm:p-8'>
          <div className='flex flex-col gap-2 pr-8'>
            <DialogTitle className={overlayTitleClassName}>Pedir para {collaborator.name} refazer</DialogTitle>
            <DialogDescription className={overlayDescriptionClassName}>
              Diga o que gostaria de saber a mais. O recado aparece para {collaborator.name} ao abrir o link do
              convite.
            </DialogDescription>
          </div>
          <Textarea
            value={revisionMessage}
            onChange={event => setRevisionMessage(event.target.value)}
            aria-label='Recado'
            placeholder='Ex.: Conta mais sobre o dia em que isso aconteceu?'
            autoFocus
            className='field-sizing-content min-h-28'
          />
          <div className='flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
            <Button type='button' variant='ghost' size='lg' className='hover:bg-sand' onClick={() => setRevising(false)}>
              Cancelar
            </Button>
            <Button type='button' variant='honey' size='lg' disabled={!revisionMessage.trim()} onClick={sendRevision}>
              Enviar pedido
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting} onOpenChange={setDeleting}>
        <DialogContent showCloseButton={false} className='bg-cream flex flex-col gap-6 rounded-2xl p-6 sm:max-w-sm sm:p-8'>
          <div className='flex flex-col gap-2'>
            <DialogTitle className={overlayTitleClassName}>Apagar a resposta de {collaborator.name}?</DialogTitle>
            <DialogDescription className={overlayDescriptionClassName}>
              A resposta sai desta pergunta e do livro. Não dá para desfazer. {collaborator.name} continua podendo
              responder pelo link.
            </DialogDescription>
          </div>
          <div className='flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
            <Button type='button' variant='ghost' size='lg' className='hover:bg-sand' onClick={() => setDeleting(false)}>
              Cancelar
            </Button>
            <Button type='button' variant='destructive' size='lg' onClick={confirmDelete}>
              Apagar resposta
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

export default RespostaConvidado
