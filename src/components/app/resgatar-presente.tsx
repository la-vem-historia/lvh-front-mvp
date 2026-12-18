'use client'

import { useState, type FormEvent } from 'react'

import { GiftIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useRefreshUser } from '@/components/app/session'

import { formatGiftDate, monthsLabel, redeemGiftCard } from '@/lib/lvh/presente'
import { medir } from '@/lib/medir'
import { cn } from '@/lib/utils'

// Presente na conta: mostra até quando a assinatura está paga e deixa digitar um código novo.
// Um segundo código soma os meses ao fim do primeiro. hideLabel: quando quem abre o campo já pergunta pelo código,
// o rótulo fica só para leitores de tela
const ResgatarPresente = ({
  giftUntil,
  onChange,
  hideLabel = false
}: {
  giftUntil?: string
  onChange: () => void
  hideLabel?: boolean
}) => {
  const refreshUser = useRefreshUser()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const redeem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setSuccess(null)
    setPending(true)

    try {
      const { gift, until } = await redeemGiftCard(code)

      medir('resgatar_presente', { meses: gift.months })
      await refreshUser()
      onChange()
      setCode('')
      setSuccess(
        until
          ? `Presente de ${monthsLabel(gift.months)} resgatado. A sua conta está paga até ${formatGiftDate(until)}.`
          : `Presente de ${monthsLabel(gift.months)} resgatado.`
      )
    } catch (reason) {
      setError((reason as Error).message)
    }

    setPending(false)
  }

  return (
    // O título "Presente" vem da seção da página Assinatura
    <div className='flex flex-col gap-3'>

      {giftUntil && (
        <div className='bg-sand flex items-start gap-3 rounded-2xl p-4'>
          <GiftIcon aria-hidden='true' className='text-earth mt-0.5 size-5 shrink-0' />
          <p className='text-sm text-pretty'>
            Você ganhou meses de presente. A assinatura está paga até{' '}
            <strong className='font-medium'>{formatGiftDate(giftUntil)}</strong>, e a cobrança só começa depois.
          </p>
        </div>
      )}

      <form onSubmit={redeem} className='flex flex-col gap-2'>
        <Label
          htmlFor='codigo-presente'
          className={cn('text-muted-foreground text-sm font-normal', hideLabel && 'sr-only')}
        >
          Tem um código de presente?
        </Label>
        <div className='flex flex-col gap-2 sm:flex-row'>
          <Input
            id='codigo-presente'
            value={code}
            onChange={event => setCode(event.target.value)}
            placeholder='LVH-XXXX-XXXX'
            autoComplete='off'
            spellCheck={false}
            className='uppercase sm:max-w-xs'
          />
          <Button type='submit' variant='outline' size='lg' disabled={pending || !code.trim()}>
            {pending ? 'Resgatando…' : 'Resgatar'}
          </Button>
        </div>
        {error && (
          <p role='alert' className='text-destructive text-sm'>
            {error}
          </p>
        )}
        {success && (
          <p role='status' className='text-sm text-pretty'>
            {success}
          </p>
        )}
      </form>
    </div>
  )
}

export default ResgatarPresente
