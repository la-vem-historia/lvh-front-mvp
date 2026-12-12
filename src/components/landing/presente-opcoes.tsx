'use client'

import Link from 'next/link'

import { Button } from '@/components/ui/button'
import SeloRecomendado from '@/components/presente/selo-recomendado'

import { formatPrice } from '@/lib/lvh/livros'
import {
  FEATURED_MONTHS,
  GIFT_OPTIONS,
  monthsLabel,
  pricePerMonth,
  savingsOf,
  type GiftMonths
} from '@/lib/lvh/presente'
import { cn } from '@/lib/utils'
import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'

// As três opções já escolhíveis na landing: o botão leva para a compra com a opção marcada
const PresenteOpcoes = ({ months, onChange }: { months: GiftMonths; onChange: (months: GiftMonths) => void }) => {
  return (
    <div className='flex flex-col gap-10'>
      <div
        role='radiogroup'
        aria-label='Quantos meses de presente'
        className='grid grid-cols-2 gap-3 pt-3 xl:grid-cols-4'
      >
        {GIFT_OPTIONS.map(option => {
          const selected = months === option.months

          return (
            <button
              key={option.months}
              type='button'
              role='radio'
              aria-checked={selected}
              onClick={() => onChange(option.months)}
              className={cn(
                'relative flex cursor-pointer flex-col gap-1 rounded-2xl border p-5 text-left transition-colors max-md:items-center max-md:text-center',
                selected
                  ? 'border-moss bg-moss/5 ring-moss ring-1'
                  : 'bg-sand hover:border-foreground/30 border-transparent'
              )}
            >
              {option.months === FEATURED_MONTHS && <SeloRecomendado />}
              <span className='font-heading text-2xl max-md:text-xl'>{monthsLabel(option.months)}</span>
              <span className='text-base font-medium tabular-nums'>{formatPrice(option.price)}</span>
              <span className='text-muted-foreground text-xs tabular-nums'>
                {formatPrice(pricePerMonth(option))} por mês
                {savingsOf(option) > 0 && ` · ${savingsOf(option)}% a menos`}
              </span>
            </button>
          )
        })}
      </div>

      <div className='flex flex-col items-start gap-4 max-md:items-center sm:flex-row sm:items-center'>
        <Button
          render={<Link href={`/presente?meses=${months}`} />}
          nativeButton={false}
          variant='honey'
          size='cta'
          className='max-md:w-full'
        >
          Dar {monthsLabel(months)} de presente
        </Button>
        <Link
          href='/presente/resgatar'
          className={cn(
            'text-muted-foreground hover:text-foreground text-sm underline underline-offset-4 transition-colors',
            alvoDeToqueClassName
          )}
        >
          Ganhou um presente? Resgate o seu código
        </Link>
      </div>
    </div>
  )
}

export default PresenteOpcoes
