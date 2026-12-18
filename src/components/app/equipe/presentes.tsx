'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'

import { useRouter } from 'next/navigation'
import { CheckIcon, CopyIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import Section from '@/components/app/section'
import { pageTitleClassName } from '@/components/app/page-heading'

import {
  createGiftCodes,
  isAdmin,
  listGiftCodes,
  type AdminGiftCode,
  type GiftCodeStatus
} from '@/lib/lvh/equipe'
import { GIFT_OPTIONS, formatGiftDate, monthsLabel, type GiftMonths } from '@/lib/lvh/presente'
import { cn } from '@/lib/utils'

const filters: { value: GiftCodeStatus; label: string }[] = [
  { value: 'em-uso', label: 'Em uso' },
  { value: 'disponivel', label: 'Disponíveis' },
  { value: 'todos', label: 'Todos' }
]

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

// Há quanto tempo o presente está em uso, do jeito que se fala: hoje, 1 dia, 12 dias
const inUseFor = (days: number) => (days === 0 ? 'Resgatado hoje' : `Em uso há ${plural(days, 'dia', 'dias')}`)

// Copia um código (ou vários, um por linha) e avisa por 2 segundos
const CopyButton = ({ text, label }: { text: string; label: string }) => {
  const [copied, setCopied] = useState(false)

  return (
    <Button
      type='button'
      variant='ghost'
      size='sm'
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
      }}
    >
      {copied ? <CheckIcon aria-hidden='true' /> : <CopyIcon aria-hidden='true' />}
      {copied ? 'Copiado' : label}
    </Button>
  )
}

// Criar: meses, quantidade e uma nota para a equipe lembrar de onde veio. Os criados aparecem logo abaixo
const CriarCodigos = ({ onCreated }: { onCreated: () => void }) => {
  const [months, setMonths] = useState<GiftMonths>(3)
  const [quantity, setQuantity] = useState(1)
  const [note, setNote] = useState('')
  const [created, setCreated] = useState<AdminGiftCode[]>([])
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setPending(true)

    try {
      setCreated(await createGiftCodes({ months, quantity, note }))
      onCreated()
    } catch (reason) {
      setError((reason as Error).message)
    }

    setPending(false)
  }

  return (
    <div className='flex flex-col gap-6'>
      <form onSubmit={submit} className='flex flex-col gap-5'>
        <div className='flex flex-col gap-2'>
          <span className='text-sm font-medium'>Meses de presente</span>
          <div role='radiogroup' aria-label='Meses de presente' className='flex flex-wrap gap-2'>
            {GIFT_OPTIONS.map(option => (
              <button
                key={option.months}
                type='button'
                role='radio'
                aria-checked={months === option.months}
                onClick={() => setMonths(option.months)}
                className={cn(
                  'h-11 cursor-pointer rounded-full border px-5 text-sm font-medium transition-colors',
                  months === option.months ? 'border-moss bg-moss text-cream' : 'border-border hover:border-foreground/40'
                )}
              >
                {monthsLabel(option.months)}
              </button>
            ))}
          </div>
        </div>

        <div className='grid gap-4 sm:grid-cols-[8rem_1fr]'>
          <div className='flex flex-col gap-2'>
            <Label htmlFor='quantidade'>Quantidade</Label>
            <Input
              id='quantidade'
              type='number'
              min={1}
              max={50}
              value={quantity}
              onChange={event => setQuantity(Math.min(50, Math.max(1, Number(event.target.value) || 1)))}
            />
          </div>
          <div className='flex flex-col gap-2'>
            <Label htmlFor='nota'>Nota (opcional)</Label>
            <Input
              id='nota'
              maxLength={120}
              placeholder='Ex.: parceria escola X'
              value={note}
              onChange={event => setNote(event.target.value)}
            />
          </div>
        </div>

        {error && (
          <p role='alert' className='text-destructive text-sm'>
            {error}
          </p>
        )}

        <Button type='submit' variant='honey' size='cta' disabled={pending} className='w-full sm:w-fit'>
          {pending ? 'Criando…' : `Criar ${plural(quantity, 'código', 'códigos')} de ${monthsLabel(months)}`}
        </Button>
      </form>

      {created.length > 0 && (
        <div className='bg-sand flex flex-col gap-3 rounded-2xl p-5'>
          <div className='flex items-center justify-between gap-3'>
            <p className='text-sm font-medium'>{plural(created.length, 'código criado', 'códigos criados')}</p>
            {created.length > 1 && <CopyButton text={created.map(item => item.code).join('\n')} label='Copiar todos' />}
          </div>
          <ul className='flex flex-col gap-1'>
            {created.map(item => (
              <li key={item.code} className='flex items-center justify-between gap-3'>
                <code className='font-mono text-base tracking-wide'>{item.code}</code>
                <CopyButton text={item.code} label='Copiar' />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

// Lista: em uso (com nome, e-mail e tempo de uso), disponíveis (para copiar) ou todos
const ListaCodigos = ({ version }: { version: number }) => {
  const [status, setStatus] = useState<GiftCodeStatus>('em-uso')
  // O resultado guarda de qual filtro (e de qual versão) ele é: trocou o filtro, a lista some até chegar a nova
  const [result, setResult] = useState<{ key: string; codes: AdminGiftCode[] | null; error: string | null } | null>(
    null
  )
  const key = `${status}:${version}`
  const current = result?.key === key ? result : null
  const codes = current?.codes ?? null
  const error = current?.error ?? null

  useEffect(() => {
    let active = true

    listGiftCodes(status)
      .then(next => {
        if (active) setResult({ key, codes: next, error: null })
      })
      .catch((reason: Error) => {
        if (active) setResult({ key, codes: null, error: reason.message })
      })

    return () => {
      active = false
    }
  }, [key, status])

  return (
    <div className='flex flex-col gap-4'>
      <div role='radiogroup' aria-label='Quais códigos' className='bg-sand flex w-fit rounded-full p-1'>
        {filters.map(filter => (
          <button
            key={filter.value}
            type='button'
            role='radio'
            aria-checked={status === filter.value}
            onClick={() => setStatus(filter.value)}
            className={cn(
              'flex h-10 cursor-pointer items-center rounded-full px-4 text-sm font-medium transition-colors',
              status === filter.value ? 'bg-moss text-cream' : 'hover:bg-stone/60'
            )}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {error && (
        <p role='alert' className='text-destructive text-sm'>
          {error}
        </p>
      )}

      {!codes && !error && <p className='text-muted-foreground text-sm'>Carregando…</p>}

      {codes && codes.length === 0 && (
        <p className='text-muted-foreground text-sm'>
          {status === 'em-uso' ? 'Nenhum código resgatado ainda.' : 'Nenhum código aqui.'}
        </p>
      )}

      {codes && codes.length > 0 && (
        <ul className='border-border flex flex-col rounded-2xl border'>
          {codes.map(item => (
            <li
              key={item.code}
              className='border-border flex flex-col gap-2 border-t px-5 py-4 first:border-t-0 max-md:px-4'
            >
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='flex flex-wrap items-baseline gap-x-3 gap-y-1'>
                  <code className='font-mono text-base tracking-wide'>{item.code}</code>
                  <span className='text-muted-foreground text-sm'>{monthsLabel(item.months)}</span>
                </div>
                {!item.redeemed && <CopyButton text={item.code} label='Copiar' />}
              </div>

              {item.redeemed ? (
                <div className='flex flex-col gap-0.5 text-sm'>
                  <span className='font-medium'>
                    {item.redeemed.email ? item.redeemed.name || 'Sem nome' : 'Conta excluída'}
                  </span>
                  {item.redeemed.email && <span className='text-muted-foreground'>{item.redeemed.email}</span>}
                  <span className='text-muted-foreground'>
                    {inUseFor(item.redeemed.daysInUse)} · desde {formatGiftDate(item.redeemed.redeemedAt)}
                    {item.redeemed.until && ` · vale até ${formatGiftDate(item.redeemed.until)}`}
                  </span>
                </div>
              ) : (
                <span className='text-muted-foreground text-sm'>Disponível</span>
              )}

              {(item.note || item.createdBy) && (
                <span className='text-muted-foreground text-xs'>
                  {[item.note, item.createdBy && `criado por ${item.createdBy}`, `em ${formatGiftDate(item.createdAt)}`]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// /app/equipe/presentes: só para a equipe. Quem não é volta para o início (a API também recusa)
const PresentesEquipe = () => {
  const router = useRouter()
  const [allowed, setAllowed] = useState<boolean | null>(null)
  // Sobe a cada criação: a lista relê
  const [version, setVersion] = useState(0)
  const refresh = useCallback(() => setVersion(value => value + 1), [])

  useEffect(() => {
    isAdmin().then(admin => {
      if (admin) setAllowed(true)
      else router.replace('/app')
    })
  }, [router])

  if (!allowed) return null

  return (
    <div className='mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 py-10 max-md:gap-8 max-md:py-8 sm:px-6 lg:px-16 lg:py-16'>
      <h1 className={pageTitleClassName}>Códigos de presente</h1>

      <Section
        id='criar'
        title='Criar códigos'
        description='Cada código dá os meses escolhidos para uma conta só. Quem já assina tem a próxima cobrança adiada.'
      >
        <CriarCodigos onCreated={refresh} />
      </Section>

      <Section
        id='codigos'
        title='Códigos'
        description='Quem resgatou aparece só com o nome, o e-mail e há quanto tempo usa. Os 200 mais novos.'
      >
        <ListaCodigos version={version} />
      </Section>
    </div>
  )
}

export default PresentesEquipe
