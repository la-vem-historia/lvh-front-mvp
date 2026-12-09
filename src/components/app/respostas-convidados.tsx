'use client'

import { useCallback, useEffect, useState } from 'react'

import { EllipsisIcon, PencilIcon, RotateCcwIcon, Trash2Icon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toast'
import { eyebrowClassName, overlayDescriptionClassName, overlayTitleClassName } from '@/components/app/page-heading'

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

export const RESPOSTAS_CONVIDADOS_ID = 'outras-lembrancas'

type Item = { contribution: Contribution; collaborator: Collaborator }

// Situação de cada resposta, no mesmo badge claro do modal de convite
const statusOf = ({ contribution }: Item) =>
  contribution.revisionRequest
    ? { label: 'Pediu para refazer', className: 'bg-stone text-muted-foreground' }
    : contribution.approved
      ? { label: 'No livro', className: 'bg-olive/20 text-foreground' }
      : { label: 'Aguardando aprovação', className: 'bg-honey/50 text-foreground' }

// Uma resposta de convidado: o texto, incluir no livro e o menu com editar, pedir para refazer e apagar
const RespostaConvidado = ({
  item,
  onChange,
  onAskRevision,
  onDelete
}: {
  item: Item
  onChange: () => void
  onAskRevision: (item: Item) => void
  onDelete: (item: Item) => void
}) => {
  const { contribution, collaborator } = item
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(contribution.text)
  const [error, setError] = useState<string | null>(null)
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

  return (
    <li className='border-border flex flex-col gap-4 rounded-2xl border p-5 sm:p-6'>
      <div className='flex items-center gap-3'>
        <div className='flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3'>
          <span className='max-w-full truncate font-medium'>{collaborator.name}</span>
          <span className='text-muted-foreground text-xs'>{formatDay(contribution.updatedAt)}</span>
        </div>
        <span
          className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', status.className)}
        >
          {status.label}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Mais ações para a resposta de ${collaborator.name}`}
            className='text-muted-foreground hover:bg-sand hover:text-foreground data-popup-open:bg-sand flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors'
          >
            <EllipsisIcon className='size-4' />
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end' className='w-auto min-w-48'>
            <DropdownMenuItem
              onClick={() => {
                setDraft(contribution.text)
                setEditing(true)
              }}
            >
              <PencilIcon />
              Editar
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onAskRevision(item)}>
              <RotateCcwIcon />
              Pedir para refazer
            </DropdownMenuItem>
            <DropdownMenuItem variant='destructive' onClick={() => onDelete(item)}>
              <Trash2Icon />
              Apagar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {editing ? (
        <div className='flex flex-col gap-3'>
          <Textarea
            value={draft}
            onChange={event => setDraft(event.target.value)}
            aria-label={`Editar a resposta de ${collaborator.name}`}
            autoFocus
            className='font-heading field-sizing-content min-h-32 text-lg leading-relaxed'
          />
          {error && <p className='text-destructive text-sm'>{error}</p>}
          <div className='flex gap-2'>
            <Button type='button' variant='default' size='md' onClick={save}>
              Salvar
            </Button>
            <Button
              type='button'
              variant='ghost'
              size='md'
              className='hover:bg-sand'
              onClick={() => {
                setEditing(false)
                setError(null)
              }}
            >
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <p className='font-heading text-lg leading-relaxed whitespace-pre-line'>{contribution.text}</p>
      )}

      {contribution.revisionRequest && (
        <p className='text-muted-foreground text-sm text-pretty'>
          Você pediu em {formatDay(contribution.revisionRequest.requestedAt)}: “{contribution.revisionRequest.message}”.
          Quando {collaborator.name} mudar a resposta, ela volta para você aprovar.
        </p>
      )}

      {!contribution.approved && !editing && (
        <Button type='button' variant='honey' size='md' className='w-fit' onClick={approve}>
          Incluir no livro
        </Button>
      )}
    </li>
  )
}

// Outras lembranças: as respostas de quem você convidou para esta pergunta, abaixo da sua.
// Nada entra no livro sem você aprovar. O convite em si (quem foi chamado e a situação) fica no modal
const RespostasConvidados = ({
  questionId,
  reloadKey,
  onNamesChange
}: {
  questionId: number
  // Muda quando o modal de convite fecha, para reler as respostas
  reloadKey: unknown
  // Quem respondeu, para o atalho no topo da tela
  onNamesChange?: (names: string[]) => void
}) => {
  const [items, setItems] = useState<Item[]>([])
  const [revising, setRevising] = useState<Item | null>(null)
  const [revisionMessage, setRevisionMessage] = useState('')
  const [deleting, setDeleting] = useState<Item | null>(null)

  const load = useCallback(
    () =>
      Promise.all([getContributions(questionId), getCollaborators()]).then(([contributions, collaborators]) => {
        const next = contributions.flatMap(contribution => {
          const collaborator = collaborators.find(item => item.id === contribution.collaboratorId)

          return collaborator && contribution.text.trim() ? [{ contribution, collaborator }] : []
        })

        setItems(next)
        onNamesChange?.(next.map(item => item.collaborator.name))
      }),
    [questionId, onNamesChange]
  )

  useEffect(() => {
    load()
  }, [load, reloadKey])

  // Vindo do Início (link com #outras-lembrancas): o bloco só existe depois de carregar, então desce até ele aqui
  const hasItems = items.length > 0

  useEffect(() => {
    if (hasItems && window.location.hash === `#${RESPOSTAS_CONVIDADOS_ID}`) {
      document.getElementById(RESPOSTAS_CONVIDADOS_ID)?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [hasItems])

  const askRevision = (item: Item) => {
    setRevisionMessage(item.contribution.revisionRequest?.message ?? '')
    setRevising(item)
  }

  const sendRevision = () => {
    if (!revising || !revisionMessage.trim()) return

    const { contribution, collaborator } = revising

    requestContributionRevision(contribution.id, revisionMessage).then(() => {
      toast({
        title: `Pedido enviado para ${collaborator.name}`,
        description: `${collaborator.name} vê o seu recado ao abrir o link do convite.`
      })
      setRevising(null)
      load()
    })
  }

  const confirmDelete = () => {
    if (!deleting) return

    deleteContribution(deleting.contribution.id).then(() => {
      setDeleting(null)
      load()
    })
  }

  if (!items.length) return null

  return (
    <section id={RESPOSTAS_CONVIDADOS_ID} className='flex scroll-mt-24 flex-col gap-4 pt-4 pb-32'>
      <div className='flex flex-col gap-1'>
        <h2 className={eyebrowClassName}>Outras lembranças</h2>
        <p className='text-muted-foreground text-sm'>
          A versão de quem você convidou. Só entra no livro, logo depois da sua resposta, quando você incluir.
        </p>
      </div>

      <ul className='flex flex-col gap-4'>
        {items.map(item => (
          <RespostaConvidado
            key={`${item.contribution.id}-${item.contribution.updatedAt}`}
            item={item}
            onChange={load}
            onAskRevision={askRevision}
            onDelete={setDeleting}
          />
        ))}
      </ul>

      <Dialog open={Boolean(revising)} onOpenChange={open => !open && setRevising(null)}>
        <DialogContent className='bg-cream flex flex-col gap-6 rounded-2xl p-6 sm:max-w-md sm:p-8'>
          <div className='flex flex-col gap-2 pr-8'>
            <DialogTitle className={overlayTitleClassName}>Pedir para {revising?.collaborator.name} refazer</DialogTitle>
            <DialogDescription className={overlayDescriptionClassName}>
              Diga o que gostaria de saber a mais. O recado aparece para {revising?.collaborator.name} ao abrir o link
              do convite.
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
            <Button type='button' variant='ghost' size='lg' className='hover:bg-sand' onClick={() => setRevising(null)}>
              Cancelar
            </Button>
            <Button type='button' variant='honey' size='lg' disabled={!revisionMessage.trim()} onClick={sendRevision}>
              Enviar pedido
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={open => !open && setDeleting(null)}>
        <DialogContent showCloseButton={false} className='bg-cream flex flex-col gap-6 rounded-2xl p-6 sm:max-w-sm sm:p-8'>
          <div className='flex flex-col gap-2'>
            <DialogTitle className={overlayTitleClassName}>Apagar a resposta de {deleting?.collaborator.name}?</DialogTitle>
            <DialogDescription className={overlayDescriptionClassName}>
              A resposta sai desta pergunta e do livro. Não dá para desfazer. {deleting?.collaborator.name} continua
              podendo responder pelo link.
            </DialogDescription>
          </div>
          <div className='flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
            <Button type='button' variant='ghost' size='lg' className='hover:bg-sand' onClick={() => setDeleting(null)}>
              Cancelar
            </Button>
            <Button type='button' variant='destructive' size='lg' onClick={confirmDelete}>
              Apagar resposta
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}

export default RespostasConvidados
